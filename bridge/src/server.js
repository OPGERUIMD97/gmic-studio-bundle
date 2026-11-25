#!/usr/bin/env node
/**
 * safelight-gmic-bridge  v0.2.0
 *
 * Zero-dependency localhost helper for the Safelight G'MIC Studio extension.
 * Binds exclusively to 127.0.0.1 and runs G'MIC CLI on behalf of the sandboxed renderer.
 *
 * Security (v0.2.0):
 *  - Every request except /health needs the bridge token (header X-Gmic-Token).
 *    The token is created on first start and stored in
 *    ~/.config/safelight-gmic-bridge/token (or set GMIC_BRIDGE_TOKEN).
 *  - Host header must be 127.0.0.1:<port> or localhost:<port> (blocks DNS rebinding).
 *  - Optional origin allow-list: GMIC_BRIDGE_ORIGINS="app://safelight,https://…".
 *  - Only filter commands from the catalogue can run, with validated arguments.
 *
 * Usage:
 *   node src/server.js
 *   GMIC_BRIDGE_PORT=41234 node src/server.js
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { URL } = require("node:url");
const {
  runGmic,
  checkGmic,
  listGuiFilters,
  knownCommands,
  scriptFileForCommand,
  isAllowedScriptFile,
  safeExt,
} = require("./gmic");
const { ensureScriptsDir, scriptsDir, importUserScript } = require("./user-scripts");

const VERSION = "0.3.2";
const PORT = Number(process.env.GMIC_BRIDGE_PORT) || 39217;
const HOST = "127.0.0.1";
const MAX_BODY = 256 * 1024 * 1024; // 256 MB
const TOKEN_FILE = path.join(os.homedir(), ".config", "safelight-gmic-bridge", "token");
const ALLOWED_ORIGINS = (process.env.GMIC_BRIDGE_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

// ---------------------------------------------------------------------------
// Token
// ---------------------------------------------------------------------------
function loadOrCreateToken() {
  if (process.env.GMIC_BRIDGE_TOKEN && process.env.GMIC_BRIDGE_TOKEN.length >= 16) {
    return process.env.GMIC_BRIDGE_TOKEN.trim();
  }
  try {
    const t = fs.readFileSync(TOKEN_FILE, "utf8").trim();
    if (t.length >= 16) return t;
  } catch {
    /* create below */
  }
  const t = crypto.randomBytes(24).toString("base64url");
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  fs.writeFileSync(TOKEN_FILE, t + "\n", { mode: 0o600 });
  return t;
}

const TOKEN = loadOrCreateToken();

function tokenOk(req, url) {
  const given =
    req.headers["x-gmic-token"] ||
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "") ||
    url.searchParams.get("token") ||
    "";
  const a = Buffer.from(String(given));
  const b = Buffer.from(TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// CORS
// ---------------------------------------------------------------------------
function corsHeaders(req) {
  const origin = req.headers.origin;
  const h = {
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Gmic-Token, Authorization",
    "Access-Control-Expose-Headers": "X-Gmic-Duration-Ms, X-Gmic-Stderr",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
  if (origin) {
    // With an allow-list: only those origins. Without: reflect the origin —
    // the token (which a website cannot know) is what protects /process.
    if (!ALLOWED_ORIGINS.length || ALLOWED_ORIGINS.includes(origin)) {
      h["Access-Control-Allow-Origin"] = origin;
    }
  }
  return h;
}

function sendJson(req, res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
    ...corsHeaders(req),
    ...extraHeaders,
  });
  res.end(body);
}

function sendBinary(req, res, status, buffer, contentType, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Content-Length": buffer.length,
    ...corsHeaders(req),
    ...extraHeaders,
  });
  res.end(buffer);
}

function mimeFor(ext) {
  switch ((ext || "png").toLowerCase()) {
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "tif":
    case "tiff":
      return "image/tiff";
    default:
      return "application/octet-stream";
  }
}

/** Read the full request body as a Buffer (with size limit). */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error("Body too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/**
 * Small multipart parser: extracts the file field "image" and text fields.
 * Good enough for our controlled client; not a general-purpose parser.
 */
function parseMultipart(buffer, boundary) {
  const result = { fields: {}, file: null };
  const sep = Buffer.from(`--${boundary}`);
  let pos = 0;

  while (pos < buffer.length) {
    const start = buffer.indexOf(sep, pos);
    if (start === -1) break;
    let partStart = start + sep.length;
    if (buffer[partStart] === 0x0d && buffer[partStart + 1] === 0x0a) partStart += 2;
    if (buffer[partStart] === 0x2d && buffer[partStart + 1] === 0x2d) break;

    const headerEnd = buffer.indexOf("\r\n\r\n", partStart);
    if (headerEnd === -1) break;
    const headerText = buffer.slice(partStart, headerEnd).toString("utf8");
    const bodyStart = headerEnd + 4;

    const next = buffer.indexOf(sep, bodyStart);
    let bodyEnd = next === -1 ? buffer.length : next;
    if (bodyEnd >= 2 && buffer[bodyEnd - 2] === 0x0d && buffer[bodyEnd - 1] === 0x0a) bodyEnd -= 2;

    const nameMatch = /name="([^"]+)"/i.exec(headerText);
    const filenameMatch = /filename="([^"]*)"/i.exec(headerText);
    const name = nameMatch ? nameMatch[1] : null;

    if (name === "image" && filenameMatch) {
      result.file = buffer.slice(bodyStart, bodyEnd);
    } else if (name && Object.keys(result.fields).length < 16) {
      result.fields[name] = buffer.slice(bodyStart, bodyEnd).toString("utf8").slice(0, 64 * 1024);
    }

    pos = next === -1 ? buffer.length : next;
  }
  return result;
}

function parseArgsField(value) {
  if (Array.isArray(value)) return value;
  if (value == null || value === "") return [];
  try {
    const v = JSON.parse(value);
    if (Array.isArray(v)) return v;
  } catch {
    /* fallthrough */
  }
  throw Object.assign(new Error("Field 'args' must be a JSON array"), { status: 400 });
}

// ---------------------------------------------------------------------------
// Request handler
// ---------------------------------------------------------------------------
function log(...args) {
  const ts = new Date().toISOString().slice(11, 23);
  console.log(`[gmic-bridge ${ts}]`, ...args);
}

async function handler(req, res) {
  // Block DNS rebinding: only our own host names.
  const host = String(req.headers.host || "").toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    log("REFUSE host", host, req.method, req.url);
    res.writeHead(403, { "Content-Type": "text/plain" });
    return res.end("Forbidden host");
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders(req));
    return res.end();
  }

  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  const t0 = Date.now();
  log("→", req.method, url.pathname, "ct=", req.headers["content-type"] || "-", "origin=", req.headers.origin || "-");

  try {
    // ----- /health (no token needed; reveals nothing sensitive) -----
    if (req.method === "GET" && url.pathname === "/health") {
      const gmic = await checkGmic();
      const authorized = tokenOk(req, url);
      let scripts = { dir: scriptsDir(), count: 0 };
      try {
        const cat = await listGuiFilters();
        scripts = cat.userScripts || scripts;
      } catch {
        /* ignore */
      }
      log("← /health", Date.now() - t0, "ms · authorized=", authorized, "· gmic=", !!gmic.available);
      return sendJson(req, res, 200, {
        ok: true,
        service: "safelight-gmic-bridge",
        version: VERSION,
        authorized,
        gmic: { available: gmic.available, version: gmic.version ? gmic.version.split("\n")[0] : null },
        scripts,
      });
    }

    if (!tokenOk(req, url)) {
      log("← 401 unauthorized", url.pathname);
      return sendJson(req, res, 401, {
        ok: false,
        error: "Missing or wrong bridge token. Copy it from the bridge terminal into the module settings.",
      });
    }

    // ----- /filters -----
    // ?force=1 refreshes the live parse_gui catalogue (slow); &update=1 runs `gmic update` first
    if (req.method === "GET" && url.pathname === "/filters") {
      const force = url.searchParams.get("force") === "1";
      const update = url.searchParams.get("update") === "1";
      log("/filters force=", force, "update=", update, "…");
      const result = await listGuiFilters({ force, update });
      log("← /filters", Date.now() - t0, "ms · source=", result.source, "· count=", result.count || (result.filters || []).length);
      return sendJson(req, res, 200, result);
    }

    // ----- /scripts/import -----
    // Body: { filename: "mine.gmic", content: "…utf8…" } or { filename, contentBase64 }
    if (req.method === "POST" && url.pathname === "/scripts/import") {
      const body = await readBody(req);
      let json;
      try {
        json = JSON.parse(body.toString("utf8"));
      } catch {
        return sendJson(req, res, 400, { ok: false, error: "Invalid JSON" });
      }
      let content = json.content != null ? String(json.content) : "";
      if (!content && json.contentBase64) {
        try {
          content = Buffer.from(String(json.contentBase64), "base64").toString("utf8");
        } catch {
          return sendJson(req, res, 400, { ok: false, error: "Invalid contentBase64" });
        }
      }
      const result = importUserScript(json.filename || json.name, content);
      if (!result.ok) {
        log("← /scripts/import failed", result.error);
        return sendJson(req, res, 400, result);
      }
      // Refresh catalogue so the new #@gui filters appear immediately.
      const cat = await listGuiFilters({ force: true });
      log("← /scripts/import", result.name, "· filters now", cat.count);
      return sendJson(req, res, 200, {
        ok: true,
        name: result.name,
        path: result.path,
        userScripts: cat.userScripts || null,
        count: cat.count,
      });
    }

    // ----- /process -----
    if (req.method === "POST" && url.pathname === "/process") {
      const contentType = req.headers["content-type"] || "";
      let inputBuffer = null;
      let inputBuffer2 = null;
      let command = "";
      let args = [];
      let inputExt = "png";
      let outputExt = "png";
      let outputQuality = 100;
      let bitDepth = 8;
      let keepAll = false;

      if (contentType.includes("multipart/form-data")) {
        const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
        if (!m) return sendJson(req, res, 400, { ok: false, error: "Missing multipart boundary" });
        const boundary = (m[1] || m[2]).trim();
        const body = await readBody(req);
        log("/process multipart body=", body.length, "bytes");
        const parsed = parseMultipart(body, boundary);
        if (!parsed.file) return sendJson(req, res, 400, { ok: false, error: "Missing file field 'image'" });
        inputBuffer = parsed.file;
        command = parsed.fields.command || "";
        args = parseArgsField(parsed.fields.args);
        if (parsed.fields.inputExt) inputExt = parsed.fields.inputExt;
        if (parsed.fields.outputExt) outputExt = parsed.fields.outputExt;
        if (parsed.fields.outputQuality != null) outputQuality = Number(parsed.fields.outputQuality);
        if (parsed.fields.bitDepth != null) bitDepth = Number(parsed.fields.bitDepth);
        if (parsed.fields.keepAll != null) {
          keepAll = /^(1|true|yes)$/i.test(String(parsed.fields.keepAll));
        }
      } else if (contentType.includes("application/json")) {
        const body = await readBody(req);
        log("/process json body=", body.length, "bytes");
        let json;
        try {
          json = JSON.parse(body.toString("utf8"));
        } catch {
          return sendJson(req, res, 400, { ok: false, error: "Invalid JSON" });
        }
        if (!json.imageBase64) return sendJson(req, res, 400, { ok: false, error: "Missing imageBase64" });
        inputBuffer = Buffer.from(json.imageBase64, "base64");
        command = json.command || "";
        args = parseArgsField(json.args);
        if (json.inputExt) inputExt = json.inputExt;
        if (json.outputExt) outputExt = json.outputExt;
        if (json.outputQuality != null) outputQuality = Number(json.outputQuality);
        if (json.bitDepth != null) bitDepth = Number(json.bitDepth);
        if (json.keepAll != null) keepAll = !!json.keepAll;
        if (json.image2Base64) {
          try {
            inputBuffer2 = Buffer.from(json.image2Base64, "base64");
          } catch {
            return sendJson(req, res, 400, { ok: false, error: "Invalid image2Base64" });
          }
        }
        log(
          "/process decoded image=",
          inputBuffer.length,
          "bytes",
          inputBuffer2 ? `+ image2=${inputBuffer2.length}` : "",
          "· command=",
          command,
          "· bitDepth=",
          bitDepth,
          "· keepAll=",
          keepAll,
          "· args=",
          JSON.stringify(args).slice(0, 200)
        );
      } else {
        log("← 415 unsupported Content-Type:", contentType || "(empty)");
        return sendJson(req, res, 415, {
          ok: false,
          error: "Supported Content-Types: multipart/form-data, application/json",
        });
      }

      command = String(command).trim();
      if (!command) return sendJson(req, res, 400, { ok: false, error: "Missing command" });
      if (/\s/.test(command)) {
        return sendJson(req, res, 400, {
          ok: false,
          error: "Since v0.2 'command' is only the filter name; send the parameters in 'args' (JSON array).",
        });
      }
      inputExt = safeExt(inputExt);
      outputExt = safeExt(outputExt);

      const allowed = await knownCommands();
      if (!allowed.has(command)) {
        log("← 400 unknown command", command);
        return sendJson(req, res, 400, { ok: false, error: `Unknown filter command: ${command.slice(0, 60)}` });
      }

      // User scripts + bundled stdlib patches: load via -m (scripts dir or bridge/patches only).
      const scriptFile = scriptFileForCommand(command);
      if (scriptFile) {
        const resolved = path.resolve(scriptFile);
        if (!isAllowedScriptFile(resolved, scriptsDir())) {
          log("← 400 script path rejected", resolved);
          return sendJson(req, res, 400, { ok: false, error: "Custom script path not allowed" });
        }
      }

      // Abort gmic when the client goes away (STOP button / closed module).
      const ac = new AbortController();
      res.on("close", () => {
        if (!res.writableEnded) {
          log("/process client disconnected → abort gmic");
          ac.abort();
        }
      });

      const started = Date.now();
      log("/process running gmic", command, scriptFile ? `(script ${path.basename(scriptFile)})` : "", "…");
      const { buffer, buffers, stderr } = await runGmic(inputBuffer, command, args, {
        inputExt,
        outputExt,
        outputQuality,
        bitDepth: bitDepth === 16 ? 16 : 8,
        keepAll,
        inputBuffer2: inputBuffer2 || undefined,
        scriptFile: scriptFile || undefined,
        signal: ac.signal,
      });
      const ms = Date.now() - started;
      const outs = Array.isArray(buffers) && buffers.length ? buffers : [buffer];
      const pngish = outs[0] && outs[0].length >= 8 && outs[0][0] === 0x89 && outs[0][1] === 0x50;
      log(
        "← /process OK",
        ms,
        "ms · outs=",
        outs.length,
        "· first=",
        outs[0].length,
        "bytes · pngSignature=",
        pngish,
        "· stderr=",
        String(stderr || "").trim().slice(-180).replace(/\s+/g, " ") || "(none)"
      );

      const headers = {
        "X-Gmic-Duration-Ms": String(ms),
        "X-Gmic-Output-Count": String(outs.length),
        "X-Gmic-Stderr": Buffer.from(String(stderr || "").slice(-2000)).toString("base64"),
      };

      // Multiple images → JSON (base64 list). Single → binary (back-compat).
      if (outs.length > 1) {
        return sendJson(req, res, 200, {
          ok: true,
          mime: mimeFor(outputExt),
          images: outs.map((buf) => ({
            base64: Buffer.from(buf).toString("base64"),
            bytes: buf.length,
          })),
        }, headers);
      }

      return sendBinary(req, res, 200, outs[0], mimeFor(outputExt), headers);
    }

    log("← 404", url.pathname);
    sendJson(req, res, 404, { ok: false, error: "Not found" });
  } catch (err) {
    if (err.name === "AbortError") {
      log("← aborted", url.pathname, Date.now() - t0, "ms");
      if (!res.writableEnded && !res.destroyed) sendJson(req, res, 499, { ok: false, error: "Aborted" });
      return;
    }
    console.error("[gmic-bridge] ERROR", err.message);
    if (err.stderr) console.error("[gmic-bridge] stderr:", String(err.stderr).slice(-1000));
    if (res.headersSent || res.destroyed) return;
    sendJson(req, res, err.status || 500, {
      ok: false,
      error: err.message,
      stderr: err.stderr ? String(err.stderr).slice(-4000) : null,
    });
  }
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
async function main() {
  const gmic = await checkGmic();
  if (!gmic.available) {
    console.warn("[gmic-bridge] WARNING: gmic binary not found on PATH. /process will fail until it is installed.");
  } else {
    console.log(`[gmic-bridge] gmic detected → ${gmic.version?.split("\n")[0] || "?"}`);
  }

  const server = http.createServer((req, res) => {
    handler(req, res).catch((err) => {
      console.error(err);
      try {
        sendJson(req, res, 500, { ok: false, error: "Internal error" });
      } catch {
        /* ignore */
      }
    });
  });

  const scripts = ensureScriptsDir();
  server.listen(PORT, HOST, () => {
    console.log(`[gmic-bridge] v${VERSION} listening on http://${HOST}:${PORT}`);
    console.log(`[gmic-bridge] token: ${TOKEN}`);
    console.log(`[gmic-bridge]   (stored in ${TOKEN_FILE} — paste it into the module settings)`);
    console.log(`[gmic-bridge] custom scripts: ${scripts}`);
    console.log("[gmic-bridge]   (drop .gmic files with #@gui filters there, then Reconnect in the module)");
    if (ALLOWED_ORIGINS.length) console.log(`[gmic-bridge] allowed origins: ${ALLOWED_ORIGINS.join(", ")}`);
    console.log("[gmic-bridge] Stop with Ctrl+C.");
  });

  const shutdown = () => {
    console.log("\n[gmic-bridge] stopping…");
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
