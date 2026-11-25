/**
 * Thin wrapper around the G'MIC CLI.
 * Assumes `gmic` is available on PATH.
 *
 * v0.2.0
 *  - Catalogue parser follows the real `gmic parse_gui json` format (gmic_json_1.0):
 *    default/min/max keys, choices as object, button/value/point/color positions.
 *  - Commands are no longer free text: only known filter commands + validated
 *    arguments are passed to gmic (no `exec`, no `$`/`{}` substitution, no extra commands).
 *  - Jobs can be aborted (client disconnect / STOP) and are limited in concurrency.
 */

const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const DEFAULT_TIMEOUT_MS = 300_000;
const CATALOGUE_TIMEOUT_MS = 240_000; // full parse_gui json can take a while
const UPDATE_TIMEOUT_MS = 120_000;
const CACHE_DIR = path.join(os.homedir(), ".cache", "safelight-gmic-bridge");
const CACHE_FILE = path.join(CACHE_DIR, "catalogue-v2.json");
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const FAIL_RETRY_MS = 5 * 60 * 1000; // after a failed live parse, don't retry for 5 min
const MAX_JOBS = Math.max(1, Number(process.env.GMIC_BRIDGE_JOBS) || 2);

const ALLOWED_EXT = new Set(["png", "tif", "tiff", "jpg", "jpeg"]);
const COMMAND_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const NUMERIC_LIST_RE = /^-?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?(,-?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?)*$/i;
// Free text (text/file / math-formula params). Allow ^ and * for conformal/heightfield
// expressions. Deliberately NO: " ' ` $ { } [ ] \ ; | & < > — no substitution/quoting tricks.
const SAFE_TEXT_RE = /^[\p{L}\p{N} _.,:%#()+\-\/@!?^*=~]*$/u;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------
function safeExt(ext, fallback = "png") {
  const e = String(ext || fallback).toLowerCase().replace(/^\./, "");
  if (!ALLOWED_EXT.has(e)) {
    const err = new Error(`Extension not allowed: ${String(ext).slice(0, 20)}`);
    err.status = 400;
    throw err;
  }
  return e;
}

/**
 * Turn a structured argument list into ONE argv token for gmic.
 * Numbers / numeric lists stay as-is; text is double-quoted.
 *
 * Important: spaces inside quoted text break G'MIC's comma-splitting of the
 * single argv (the whole token becomes $1). Math formulas don't need spaces,
 * so we strip whitespace from free-text values.
 */
function buildArgToken(args) {
  if (args == null) return null;
  if (!Array.isArray(args)) {
    const err = new Error("args must be an array");
    err.status = 400;
    throw err;
  }
  if (args.length > 256) {
    const err = new Error("Too many arguments");
    err.status = 400;
    throw err;
  }
  const parts = args.map((a, i) => {
    if (typeof a === "number") {
      if (!Number.isFinite(a)) throw Object.assign(new Error(`Argument ${i} is not finite`), { status: 400 });
      return String(a);
    }
    if (typeof a === "boolean") return a ? "1" : "0";
    let s = String(a ?? "");
    if (NUMERIC_LIST_RE.test(s)) return s;
    // Formulas / custom expressions: drop whitespace so "a + b" → "a+b".
    s = s.replace(/\s+/g, "");
    if (s.length > 512 || !SAFE_TEXT_RE.test(s)) {
      throw Object.assign(new Error(`Argument ${i} contains characters that are not allowed`), { status: 400 });
    }
    return `"${s}"`;
  });
  if (!parts.length) return null;
  const token = parts.join(",");
  if (!/^[-0-9."]/.test(token) || /^-[A-Za-z_]/.test(token)) {
    throw Object.assign(new Error("Invalid argument list"), { status: 400 });
  }
  return token;
}

// ---------------------------------------------------------------------------
// Job runner (concurrency-limited, abortable)
// ---------------------------------------------------------------------------
let running = 0;
const waiting = [];

function acquireSlot(signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    if (running < MAX_JOBS) {
      running++;
      return resolve();
    }
    const entry = { resolve, reject };
    waiting.push(entry);
    signal?.addEventListener("abort", () => {
      const i = waiting.indexOf(entry);
      if (i >= 0) {
        waiting.splice(i, 1);
        reject(abortError());
      }
    }, { once: true });
  });
}

function releaseSlot() {
  const next = waiting.shift();
  if (next) {
    next.resolve();
  } else {
    running--;
  }
}

function abortError() {
  const err = new Error("Aborted");
  err.name = "AbortError";
  err.status = 499;
  return err;
}

/** PNG bit depth from IHDR (byte 24), or 8 if not a PNG. */
function pngBitDepthOf(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 25) return 8;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return 8;
  const d = buf[24];
  return d === 16 ? 16 : 8;
}

/**
 * Collect G'MIC output files written as out.ext / out_NNNNNN.ext.
 * @returns {Buffer[]}
 */
async function collectOutputs(tmpDir, outputExt) {
  const names = await fs.readdir(tmpDir);
  const re = new RegExp(`^out(_\\d+)?\\.${outputExt.replace(".", "\\.")}$`, "i");
  const matched = names.filter((n) => re.test(n)).sort();
  const out = [];
  for (const name of matched) {
    out.push(await fs.readFile(path.join(tmpDir, name)));
  }
  return out;
}

/**
 * Run a known G'MIC filter on an input buffer and return output buffer(s).
 * @param {Buffer} inputBuffer
 * @param {string} command   filter command name, e.g. "fx_unsharp" (validated by caller)
 * @param {Array}  args      structured arguments (see buildArgToken)
 * @param {object} opts
 * @param {8|16} [opts.bitDepth=8]  PNG write depth; 16 uses Anthony/GMIC-Qt style
 *   `div 257` → job → `cut 0,255 mul 257` → `-o out.png,16` when input is 16-bit PNG.
 * @param {boolean} [opts.keepAll=false]  Keep every result image (multi-output filters).
 * @returns {{ buffer: Buffer, buffers: Buffer[], stderr: string }}
 */
async function runGmic(inputBuffer, command, args, opts = {}) {
  if (!COMMAND_RE.test(command)) {
    throw Object.assign(new Error("Invalid command name"), { status: 400 });
  }
  const inputExt = safeExt(opts.inputExt);
  const outputExt = safeExt(opts.outputExt);
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const argToken = buildArgToken(args);
  const keepAll = !!opts.keepAll;
  let bitDepth = Number(opts.bitDepth) === 16 ? 16 : 8;
  // 16-bit write only makes sense for PNG (and TIFF); force 8 for JPEG.
  if (outputExt === "jpg" || outputExt === "jpeg") bitDepth = 8;
  const inputBits = inputExt === "png" ? pngBitDepthOf(inputBuffer) : 8;
  let jpegQuality = Number(opts.outputQuality);
  if (!Number.isFinite(jpegQuality)) jpegQuality = 100;
  jpegQuality = Math.max(1, Math.min(100, Math.round(jpegQuality)));

  await acquireSlot(opts.signal);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "gmic-bridge-"));
  const inputPath = path.join(tmpDir, `in.${inputExt}`);
  const outputPath = path.join(tmpDir, `out.${outputExt}`);
  // Optional 2nd input (G'MIC "Other Layer") — same ext as primary.
  const input2Buffer = opts.inputBuffer2 && Buffer.isBuffer(opts.inputBuffer2) ? opts.inputBuffer2 : null;
  const input2Path = input2Buffer ? path.join(tmpDir, `in2.${inputExt}`) : null;

  try {
    await fs.writeFile(inputPath, inputBuffer);
    if (input2Buffer && input2Path) await fs.writeFile(input2Path, input2Buffer);

    // Custom scripts: load definitions first (`gmic -m file.gmic …`).
    // Path must already be validated by the caller (scripts dir only).
    const argv = [];
    if (opts.scriptFile) {
      argv.push("-m", String(opts.scriptFile));
    }
    // Multi-image filters (Page Curl back side, etc.): gmic imgA imgB -command …
    argv.push(inputPath);
    if (input2Path) argv.push(input2Path);

    // 16-bit PNG from Safelight is 0–65535; G'MIC filters expect ~0–255.
    if (bitDepth === 16 && inputBits === 16) {
      argv.push("-div", "257");
    }

    argv.push("-" + command);
    if (argToken) argv.push(argToken);

    // Keep first result unless caller wants every layer (multi-output filters).
    // When there are no args, avoid placing `-keep[0]` next — filters with
    // `skip ${1=…}` would swallow it as $1 (see azimuthal without params).
    if (argToken && !keepAll) {
      argv.push("-keep[0]");
    }

    argv.push("-cut", "0,255");
    if (bitDepth === 16) {
      argv.push("-mul", "257");
    }

    // JPEG: quality via G'MIC syntax file.jpg,N (1–100).
    // PNG 16-bit: file.png,16 (Anthony's official G'MIC extension).
    let outArg = outputPath;
    if (outputExt === "jpg" || outputExt === "jpeg") {
      outArg = `${outputPath},${jpegQuality}`;
    } else if (bitDepth === 16 && (outputExt === "png" || outputExt === "tif" || outputExt === "tiff")) {
      outArg = `${outputPath},16`;
    }
    argv.push("-o", outArg);

    const { stdout, stderr, code } = await spawnGmic(argv, timeoutMs, opts.signal);

    if (code !== 0) {
      const err = new Error(`gmic failed: ${lastLine(stderr) || "exit code " + code}`);
      err.stderr = stderr;
      err.stdout = stdout;
      throw err;
    }

    let buffers = await collectOutputs(tmpDir, outputExt);
    if (!buffers.length) {
      // Fallback: single path if G'MIC used a slightly different name.
      try {
        buffers = [await fs.readFile(outputPath)];
      } catch {
        throw Object.assign(new Error("G'MIC left no image to save"), { status: 500 });
      }
    }
    return { buffer: buffers[0], buffers, stderr };
  } finally {
    releaseSlot();
    try {
      await fs.rm(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

function lastLine(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/\x1b\[[0-9;]*m/g, "").trim())
    .filter(Boolean);
  // Prefer an explicit G'MIC error line
  const errLine = [...lines].reverse().find((l) => /error|invalid|unknown/i.test(l));
  return (errLine || lines[lines.length - 1] || "").slice(0, 300);
}

function spawnGmic(args, timeoutMs, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());

    const child = spawn("gmic", args, {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let settled = false;
    const MAX_LOG = 1024 * 1024;

    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      fn(val);
    };

    const onAbort = () => {
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
      finish(reject, abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    const timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
      finish(reject, new Error(`gmic timed out after ${timeoutMs} ms`));
    }, timeoutMs);

    child.stdout.on("data", (d) => { if (stdout.length < MAX_LOG) stdout += d.toString(); });
    child.stderr.on("data", (d) => { if (stderr.length < MAX_LOG) stderr += d.toString(); });

    child.on("error", (err) => finish(reject, err));
    child.on("close", (code) => finish(resolve, { stdout, stderr, code: code ?? 1 }));
  });
}

/**
 * Quick check whether the gmic binary is available.
 */
async function checkGmic() {
  try {
    // G'MIC 4.x accepts `-version` / `version`, not GNU-style `--version`.
    const { stdout, stderr, code } = await spawnGmic(["-version"], 10_000);
    const text = (stdout + stderr).trim();
    return { available: code === 0, version: text || null };
  } catch (err) {
    return { available: false, version: null, error: err.message };
  }
}

// ---------------------------------------------------------------------------
// Catalogue normalisation (gmic_json_1.0 → UI shape)
// ---------------------------------------------------------------------------
function cleanText(s) {
  return String(s ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\\n/g, "\n")
    .trim();
}

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Expand a G'MIC color() default into 3 (RGB) or 4 (RGBA) channel values.
 * Supports: "255,128,0", "255,128,0,255", "#rgb", "#rrggbb", "#rrggbbaa".
 */
function colorPartsFrom(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return [0, 0, 0];

  const hex = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(s);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) {
      h = h.split("").map((c) => c + c).join("");
    }
    const parts = [];
    for (let i = 0; i < h.length; i += 2) {
      parts.push(parseInt(h.slice(i, i + 2), 16));
    }
    return parts;
  }

  const parts = s.split(",").map((n) => Math.max(0, Math.min(255, Math.round(num(n.trim(), NaN)))));
  if (parts.some((n) => !Number.isFinite(n))) {
    // e.g. single weird token — fall back to opaque black
    return [0, 0, 0, 255];
  }
  if (parts.length <= 2) {
    while (parts.length < 3) parts.push(0);
  } else if (parts.length === 3 || parts.length === 4) {
    return parts;
  } else {
    return parts.slice(0, 4);
  }
  return parts;
}

/**
 * Map one parse_gui json parameter into our UI shape.
 * Every parameter that occupies a position in the filter command keeps it
 * (arity > 0), even when it is not shown (button, value), so arguments never shift.
 */
function normalizeParam(raw, index) {
  const type = String(raw.type || "unknown").toLowerCase();
  const label = cleanText(raw.name || raw.text || "");
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "p";
  const key = `${slug}_${index}`;
  // legacy shape: { args: [...] }
  const a = Array.isArray(raw.args) ? raw.args : null;

  switch (type) {
    case "separator":
      return { key, type: "separator", label: "", arity: 0 };
    case "note":
      return { key, type: "note", label: cleanText(raw.text ?? (a && a[0]) ?? raw.name), arity: 0 };
    case "link":
      return { key, type: "note", label: cleanText(raw.name || raw.url || ""), arity: 0 };
    case "bool": {
      const d = String(raw.default ?? (a && a[0]) ?? "0").toLowerCase();
      return { key, label, type: "bool", default: d === "1" || d === "true", arity: 1 };
    }
    case "choice": {
      let choices = [];
      if (raw.choices && typeof raw.choices === "object") {
        choices = Object.keys(raw.choices)
          .sort((x, y) => Number(x) - Number(y))
          .map((k) => cleanText(raw.choices[k]));
      } else if (a) {
        choices = a.slice(1).map(cleanText);
      }
      const def = num(raw.default ?? (a && a[0]), 0);
      return { key, label, type: "choice", default: def, choices: choices.length ? choices : ["0"], arity: 1 };
    }
    case "int": {
      const def = Math.round(num(raw.default ?? (a && a[0]), 0));
      const min = num(raw.min ?? (a && a[1]), Math.min(0, def));
      const max = num(raw.max ?? (a && a[2]), Math.max(100, def));
      return { key, label, type: "int", default: def, min, max, step: 1, arity: 1 };
    }
    case "float": {
      const def = num(raw.default ?? (a && a[0]), 0);
      const min = num(raw.min ?? (a && a[1]), Math.min(0, def));
      const max = num(raw.max ?? (a && a[2]), Math.max(1, def));
      const span = Math.abs(max - min);
      const step = span <= 1 ? 0.01 : span <= 20 ? 0.05 : span <= 200 ? 0.5 : 1;
      return { key, label, type: "float", default: def, min, max, step, arity: 1 };
    }
    case "color": {
      const parts = colorPartsFrom(raw.default ?? (a ? a.join(",") : "0,0,0"));
      return { key, label, type: "color", default: parts.join(","), arity: parts.length };
    }
    case "point": {
      const p = String(raw.position ?? (a ? a.slice(0, 2).join(",") : "50,50")).split(",");
      return {
        key,
        label,
        type: "point",
        default: `${num(p[0], 50)},${num(p[1], 50)}`,
        arity: 2,
      };
    }
    case "text":
    case "file":
    case "filein":
    case "fileout":
    case "folder":
      return { key, label, type: "text", default: cleanText(raw.default ?? (a && a[0]) ?? ""), arity: 1 };
    case "button":
      return { key, label, type: "hidden", default: 0, arity: 1 };
    case "value": {
      const rawVal = String(raw.value ?? (a ? a.join(",") : "0") ?? "0");
      // value(50,50) → 2 args; value(0:0:0:…) → 1 arg (colons, not commas).
      const arity = rawVal.includes(",")
        ? Math.max(1, rawVal.split(",").filter((x) => x !== "").length)
        : 1;
      return { key, label: "", type: "hidden", default: rawVal, arity };
    }
    default:
      return { key, label, type: "unsupported", arity: 1 };
  }
}

/**
 * Convert raw parse_gui JSON into our flat filter list.
 */
function normalizeCatalogue(raw) {
  const filters = [];
  const categories = Array.isArray(raw.categories) ? raw.categories : [];
  const seen = new Set();

  for (const cat of categories) {
    const catPath = cleanText(cat.name || "Other").replace(/^\/+|\/+$/g, "") || "Other";
    const list = Array.isArray(cat.filters) ? cat.filters : [];

    for (const f of list) {
      const command = String(f.command || "").trim();
      if (!command || command === "_none_" || !COMMAND_RE.test(command)) continue;

      const name = cleanText(f.name || command) || command;
      let id = `${catPath}/${name}`;
      if (seen.has(id)) id = `${id} (${command})`;
      seen.add(id);

      const rawParams = Array.isArray(f.parameters) ? f.parameters : [];
      const params = rawParams.map((p, i) => normalizeParam(p || {}, i));
      const needsDisplay =
        /interactive/i.test(command) ||
        /\[interactive\]/i.test(name) ||
        /^x_/i.test(command);
      // Upstream G'MIC 4.0.7 bug: fx_heightfield_warp assigns ${3-20} into 21 vars.
      const knownBroken = command === "fx_heightfield_warp";
      const unsupported =
        params.some((p) => p.type === "unsupported") || needsDisplay || knownBroken;

      filters.push({
        id,
        name,
        category: catPath.split("/")[0] || catPath,
        path: catPath,
        command,
        params,
        unsupported, // UI shows a warning and disables Apply
        needsDisplay,
        userScript: !!f._scriptFile,
        scriptFile: f._scriptFile || null,
      });
    }
  }

  return filters;
}

// ---------------------------------------------------------------------------
// Live catalogue via `gmic parse_gui json`
// ---------------------------------------------------------------------------
async function readCache() {
  try {
    const st = await fs.stat(CACHE_FILE);
    if (Date.now() - st.mtimeMs > CACHE_MAX_AGE_MS) return null;
    const data = JSON.parse(await fs.readFile(CACHE_FILE, "utf8"));
    if (!Array.isArray(data.filters) || data.filters.length < 10) return null;
    return data;
  } catch {
    return null;
  }
}

async function writeCache(payload) {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(CACHE_FILE, JSON.stringify(payload), "utf8");
  } catch {
    /* ignore cache write errors */
  }
}

/** Optionally download the latest filter definitions (needs internet). */
async function updateGmic() {
  const { stderr, code } = await spawnGmic(["-update"], UPDATE_TIMEOUT_MS);
  if (code !== 0) {
    throw Object.assign(new Error(`gmic update failed: ${lastLine(stderr)}`), { stderr });
  }
}

/**
 * Live catalogue:
 * 1) Prefer parsing ~/.config/gmic/update*.gmic (works on G'MIC 4.x; parse_gui json often fails).
 * 2) Fall back to `gmic -parse_gui json -ot` for older builds.
 */
async function fetchLiveCatalogue() {
  // Path A — update file (fast, reliable on 4.0.7 after `gmic -update`)
  try {
    const { catalogueFromUpdateFile } = require("./catalogue-from-update");
    const raw = catalogueFromUpdateFile();
    if (raw) {
      const filters = normalizeCatalogue(raw);
      if (filters.length >= 5) {
        console.log(
          `[gmic-bridge] catalogue from ${raw._sourceFile || "update file"} → ${filters.length} filters`
        );
        return {
          ok: true,
          source: "update-file",
          gmicVersion: raw.gmic_version || null,
          formatVersion: raw.format_version || null,
          count: filters.length,
          filters,
          fetchedAt: new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.warn("[gmic-bridge] update-file catalogue failed:", err.message);
  }

  // Path B — classic parse_gui json
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "gmic-cat-"));
  const outPath = path.join(tmpDir, "catalogue.json");

  try {
    const args = ["-parse_gui", "json", "-ot", outPath];
    const { stdout, stderr, code } = await spawnGmic(args, CATALOGUE_TIMEOUT_MS);

    if (code !== 0) {
      throw Object.assign(new Error(`parse_gui json failed: ${lastLine(stderr) || "code " + code}`), { stderr });
    }

    let text = "";
    try {
      text = await fs.readFile(outPath, "utf8");
    } catch {
      text = stdout || "";
    }

    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end < start) throw new Error("No JSON object found in parse_gui output");

    const raw = JSON.parse(text.slice(start, end + 1));
    const filters = normalizeCatalogue(raw);
    if (filters.length < 5) throw new Error(`Catalogue too small (${filters.length} filters)`);

    return {
      ok: true,
      source: "live",
      gmicVersion: raw.gmic_version || null,
      formatVersion: raw.format_version || null,
      count: filters.length,
      filters,
      fetchedAt: new Date().toISOString(),
    };
  } finally {
    try {
      await fs.rm(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

function builtinCatalogue(warning) {
  const { BUILTIN_RAW } = require("./filters-builtin");
  const filters = normalizeCatalogue(BUILTIN_RAW);
  return { ok: true, source: "builtin", count: filters.length, filters, warning };
}

let current = null; // last good catalogue (in memory)
let inflight = null; // running live parse (dedupe concurrent requests)
let lastFailure = { at: 0, message: null };
/** @type {Map<string, string>} command → absolute .gmic path (user scripts only) */
let commandScripts = new Map();

function mergeUserScripts(catalogue) {
  const { loadUserScriptsCatalogue } = require("./user-scripts");
  const user = loadUserScriptsCatalogue();
  commandScripts = new Map();
  for (const m of user.filtersMeta) {
    if (m.command && m.scriptFile) commandScripts.set(m.command, m.scriptFile);
  }

  const baseFilters = (catalogue.filters || []).filter((f) => !f.userScript);
  let userFilters = [];
  if (user.raw) {
    userFilters = normalizeCatalogue(user.raw).map((f) => ({
      ...f,
      userScript: true,
      // Prefer path from normalize (_scriptFile → scriptFile already set)
      scriptFile: f.scriptFile || commandScripts.get(f.command) || null,
    }));
    for (const f of userFilters) {
      if (f.command && f.scriptFile) commandScripts.set(f.command, f.scriptFile);
    }
  }

  // User commands override same-named stdlib entries in the UI list.
  const userCmds = new Set(userFilters.map((f) => f.command));
  const filters = [
    ...baseFilters.filter((f) => !userCmds.has(f.command)),
    ...userFilters,
  ];

  if (user.count) {
    console.log(
      `[gmic-bridge] user scripts · ${user.count} filter(s) from ${user.files.length} file(s) in ${user.dir}`
    );
  }

  return {
    ...catalogue,
    filters,
    count: filters.length,
    userScripts: {
      dir: user.dir,
      files: user.files,
      count: user.count,
    },
  };
}

/**
 * Public API: return structured filter catalogue.
 * Prefer live parse_gui json (cached), fall back to builtin starter set.
 * User scripts from the scripts folder are always merged on top.
 * @param {{ force?: boolean, update?: boolean }} [opts]
 */
async function listGuiFilters(opts = {}) {
  const force = !!opts.force;
  let base = null;

  if (!force && current && current._baseCatalogue) {
    base = current._baseCatalogue;
  } else if (!force) {
    const cached = await readCache();
    if (cached) {
      base = { ...cached, source: "cache" };
    } else if (Date.now() - lastFailure.at < FAIL_RETRY_MS) {
      base = builtinCatalogue(
        `Live parse_gui failed recently (${lastFailure.message}); using built-in set`
      );
    }
  }

  if (!base) {
    if (!inflight) {
      inflight = (async () => {
        if (opts.update) {
          try {
            await updateGmic();
          } catch (err) {
            console.error("[gmic-bridge]", err.message);
          }
        }
        const live = await fetchLiveCatalogue();
        await writeCache(live);
        lastFailure = { at: 0, message: null };
        return live;
      })().finally(() => {
        inflight = null;
      });
    }

    try {
      base = await inflight;
    } catch (err) {
      console.error("[gmic-bridge] live catalogue failed:", err.message);
      if (err.stderr) console.error(String(err.stderr).slice(-500));
      lastFailure = { at: Date.now(), message: err.message };
      base = builtinCatalogue(`Live parse_gui unavailable (${err.message}); using built-in set`);
    }
  }

  const merged = mergeUserScripts(base);
  merged._baseCatalogue = base;
  current = merged;
  return merged;
}

/**
 * Bundled stdlib patches (command → absolute .gmic).
 * Used when upstream G'MIC assigns the wrong ${1-N} arity (e.g. stereographic).
 * Files live in bridge/patches/ and must NOT declare #@gui (catalogue stays stdlib).
 */
const STDLIB_PATCH_DIR = path.join(__dirname, "..", "patches");
const STDLIB_PATCHES = Object.freeze({
  fx_project_stereographic: path.join(STDLIB_PATCH_DIR, "fx_project_stereographic.gmic"),
});

/** Absolute .gmic path for a user-script or stdlib-patch command, or null. */
function scriptFileForCommand(command) {
  const user = commandScripts.get(command);
  if (user) return user;
  const patch = STDLIB_PATCHES[command];
  if (!patch) return null;
  try {
    fsSync.accessSync(patch);
    return patch;
  } catch {
    return null;
  }
}

/**
 * True if `resolved` is inside the user scripts dir or the bundled patches dir.
 * Rejects paths with ":" (gmic -m forbids them) and anything outside those roots.
 * @param {string} resolved absolute path
 * @param {string} scriptsRoot absolute user-scripts directory
 */
function isAllowedScriptFile(resolved, scriptsRoot) {
  if (!resolved || resolved.includes(":")) return false;
  const file = path.resolve(resolved);
  const roots = [
    path.resolve(scriptsRoot) + path.sep,
    path.resolve(STDLIB_PATCH_DIR) + path.sep,
  ];
  return roots.some((root) => file.startsWith(root));
}

/** Set of command names the bridge is willing to run. */
async function knownCommands() {
  const cat = await listGuiFilters();
  const set = new Set(cat.filters.map((f) => f.command));
  // Built-in commands are always allowed (they are part of the stdlib).
  for (const f of builtinCatalogue().filters) set.add(f.command);
  return set;
}

module.exports = {
  runGmic,
  checkGmic,
  listGuiFilters,
  knownCommands,
  scriptFileForCommand,
  isAllowedScriptFile,
  // exported for tests
  buildArgToken,
  normalizeParam,
  normalizeCatalogue,
  safeExt,
};
