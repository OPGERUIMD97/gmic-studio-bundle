/**
 * G'MIC Studio — run gmic through Safelight api.programs (3.2.6+).
 * Catalogue and process run through api.programs.
 */

const COMMAND_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const BLOCKED_COMMANDS = { sh: true, exec: true, exec_out: true, shell: true, system: true, xterm: true };

function commandAllowed(command) {
  if (!COMMAND_RE.test(command)) return false;
  if (command.charAt(0) === "_") return false;
  if (BLOCKED_COMMANDS[command]) return false;
  return true;
}
const NUMERIC_LIST_RE = /^-?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?(,-?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?)*$/i;
const SAFE_TEXT_RE = /^[\p{L}\p{N} _.,:%#()+\-\/@!?^*=~]*$/u;
const ALLOWED_EXT = new Set(["png", "tif", "tiff", "jpg", "jpeg"]);
const CATALOGUE_CACHE_KEY = "com.gmic.studio.catalogueCache.v1";
const CATALOGUE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const CATALOGUE_CMD = "_safelight_catalogue";
const CATALOGUE_FILE = [
  CATALOGUE_CMD + " :",
  "  l[] { i cimgz:${_path_rc}update$_version.gmic onfail l[] { it ${_path_rc}update$_version.gmic onfail } }",
  "  if $! o[-1] raw:filters.gmic,uint8 fi",
  "",
].join("\n");

function utf8Bytes(text) {
  return new TextEncoder().encode(String(text));
}

function cleanText(s) {
  return String(s || "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function num(v, fallback) {
  var n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeExt(ext, fallback) {
  var e = String(ext || fallback || "png").toLowerCase().replace(/^\./, "");
  if (e === "jpeg") e = "jpg";
  if (e === "tiff") e = "tif";
  if (!ALLOWED_EXT.has(e)) throw new Error("Extension not allowed: " + String(ext).slice(0, 20));
  return e;
}

function buildArgToken(args) {
  if (args == null) return null;
  if (!Array.isArray(args)) throw new Error("args must be an array");
  if (args.length > 256) throw new Error("Too many arguments");
  var parts = args.map(function (a, i) {
    if (typeof a === "number") {
      if (!Number.isFinite(a)) throw new Error("Argument " + i + " is not finite");
      return String(a);
    }
    if (typeof a === "boolean") return a ? "1" : "0";
    var s = String(a == null ? "" : a);
    var compact = s.replace(/\s+/g, "");
    if (compact && NUMERIC_LIST_RE.test(compact)) return compact;
    if (s.length > 512 || !SAFE_TEXT_RE.test(s)) {
      throw new Error("Argument " + i + " contains characters that are not allowed");
    }
    return '"' + s + '"';
  });
  if (!parts.length) return null;
  return parts.join(",");
}

function colorPartsFrom(raw) {
  var s = String(raw || "0,0,0").trim();
  var hex = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(s);
  if (hex) {
    var h = hex[1];
    if (h.length === 3) {
      return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
    }
    var out = [];
    for (var i = 0; i < h.length; i += 2) out.push(parseInt(h.slice(i, i + 2), 16));
    return out.slice(0, 4);
  }
  return s.split(",").map(function (x) { return num(x, 0); }).slice(0, 4);
}

function normalizeParam(raw, index) {
  var type = String(raw.type || "unknown").toLowerCase();
  var label = cleanText(raw.name || raw.text || "");
  var slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "p";
  var key = slug + "_" + index;
  var a = Array.isArray(raw.args) ? raw.args : null;

  switch (type) {
    case "separator":
      return { key: key, type: "separator", label: "", arity: 0 };
    case "note":
      return { key: key, type: "note", label: cleanText(raw.text != null ? raw.text : (a && a[0]) || raw.name), arity: 0 };
    case "link":
      return { key: key, type: "note", label: cleanText(raw.name || raw.url || ""), arity: 0 };
    case "bool": {
      var d = String(raw.default != null ? raw.default : (a && a[0]) || "0").toLowerCase();
      return { key: key, label: label, type: "bool", default: d === "1" || d === "true", arity: 1 };
    }
    case "choice": {
      var choices = [];
      if (raw.choices && typeof raw.choices === "object") {
        choices = Object.keys(raw.choices)
          .sort(function (x, y) { return Number(x) - Number(y); })
          .map(function (k) { return cleanText(raw.choices[k]); });
      } else if (a) {
        choices = a.slice(1).map(cleanText);
      }
      return {
        key: key,
        label: label,
        type: "choice",
        default: num(raw.default != null ? raw.default : (a && a[0]), 0),
        choices: choices.length ? choices : ["0"],
        arity: 1,
      };
    }
    case "int": {
      var idef = Math.round(num(raw.default != null ? raw.default : (a && a[0]), 0));
      return {
        key: key,
        label: label,
        type: "int",
        default: idef,
        min: num(raw.min != null ? raw.min : (a && a[1]), Math.min(0, idef)),
        max: num(raw.max != null ? raw.max : (a && a[2]), Math.max(100, idef)),
        step: 1,
        arity: 1,
      };
    }
    case "float": {
      var fdef = num(raw.default != null ? raw.default : (a && a[0]), 0);
      var fmin = num(raw.min != null ? raw.min : (a && a[1]), Math.min(0, fdef));
      var fmax = num(raw.max != null ? raw.max : (a && a[2]), Math.max(1, fdef));
      var span = Math.abs(fmax - fmin);
      var step = span <= 1 ? 0.01 : span <= 20 ? 0.05 : span <= 200 ? 0.5 : 1;
      return { key: key, label: label, type: "float", default: fdef, min: fmin, max: fmax, step: step, arity: 1 };
    }
    case "color": {
      var parts = colorPartsFrom(raw.default != null ? raw.default : (a ? a.join(",") : "0,0,0"));
      return { key: key, label: label, type: "color", default: parts.join(","), arity: parts.length };
    }
    case "point": {
      var p = String(raw.position != null ? raw.position : (a ? a.slice(0, 2).join(",") : "50,50")).split(",");
      return { key: key, label: label, type: "point", default: num(p[0], 50) + "," + num(p[1], 50), arity: 2 };
    }
    case "text":
    case "file":
    case "filein":
    case "fileout":
    case "folder":
      return {
        key: key,
        label: label,
        type: "text",
        default: cleanText(raw.default != null ? raw.default : (a && a[0]) || ""),
        arity: 1,
      };
    case "button":
      return { key: key, label: label, type: "hidden", default: 0, arity: 1 };
    case "value": {
      var rawVal = String(raw.value != null ? raw.value : (a ? a.join(",") : "0") || "0");
      var arity = rawVal.indexOf(",") >= 0
        ? Math.max(1, rawVal.split(",").filter(function (x) { return x !== ""; }).length)
        : 1;
      return { key: key, label: "", type: "hidden", default: rawVal, arity: arity };
    }
    default:
      return { key: key, label: label, type: "unsupported", arity: 1 };
  }
}

function normalizeCatalogue(raw) {
  var filters = [];
  var categories = Array.isArray(raw.categories) ? raw.categories : [];
  var seen = Object.create(null);

  for (var c = 0; c < categories.length; c++) {
    var cat = categories[c] || {};
    var catPath = cleanText(cat.name || "Other").replace(/^\/+|\/+$/g, "") || "Other";
    var list = Array.isArray(cat.filters) ? cat.filters : [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i] || {};
      var command = String(f.command || "").trim();
      if (!command || command === "_none_" || !commandAllowed(command)) continue;
      var name = cleanText(f.name || command) || command;
      var id = catPath + "/" + name;
      if (seen[id]) id = id + " (" + command + ")";
      seen[id] = true;
      var rawParams = Array.isArray(f.parameters) ? f.parameters : [];
      var params = rawParams.map(function (p, idx) { return normalizeParam(p || {}, idx); });
      var needsDisplay =
        /interactive/i.test(command) ||
        /\[interactive\]/i.test(name) ||
        /^x_/i.test(command);
      var knownBroken = command === "fx_heightfield_warp";
      var unsupported =
        params.some(function (p) { return p.type === "unsupported"; }) || needsDisplay || knownBroken;
      filters.push({
        id: id,
        name: name,
        category: catPath.split("/")[0] || catPath,
        path: catPath,
        command: command,
        params: params,
        unsupported: unsupported,
        needsDisplay: needsDisplay,
        userScript: !!f._scriptFile,
        scriptFile: f._scriptFile || null,
      });
    }
  }
  return filters;
}

function splitTop(s) {
  var out = [];
  var cur = "";
  var depth = 0;
  var q = false;
  var str = String(s);
  for (var i = 0; i < str.length; i++) {
    var ch = str[i];
    if (ch === '"') q = !q;
    else if (!q && "({[".indexOf(ch) >= 0) depth += 1;
    else if (!q && ")}]".indexOf(ch) >= 0) depth -= 1;
    if (ch === "," && depth === 0 && !q) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur);
  return out.map(function (x) { return x.trim(); }).filter(Boolean);
}

function parseArgs(a) {
  return splitTop(a).map(function (x) { return x.trim().replace(/^"|"$/g, ""); });
}

function parseTextDefault(argsRaw) {
  var a = parseArgs(argsRaw);
  if (a.length >= 2 && /^\d+$/.test(String(a[0]).trim())) {
    var idx = Number(a[0]);
    return String(a[idx] != null ? a[idx] : a[1] || "");
  }
  if (a.length) return String(a[0] || "");
  return String(argsRaw || "").trim().replace(/^"|"$/g, "");
}

function parseBlock(lines) {
  var params = [];
  var pos = 1;
  for (var li = 0; li < lines.length; li++) {
    var item = String(lines[li] || "").trim();
    if (!item) continue;
    var m = /^(.*?)\s*=\s*[~_0-9]*([a-z]+)\s*([({])(.*)([)}])\s*(_\d+)?$/s.exec(item);
    if (!m) continue;
    var name = m[1].trim();
    var typ = m[2];
    var argsRaw = m[4];
    var a =
      typ === "note" || typ === "link"
        ? [argsRaw.trim().replace(/^"|"$/g, "")]
        : typ === "text" || typ === "file" || typ === "filein" || typ === "fileout" || typ === "folder"
          ? [parseTextDefault(argsRaw)]
          : parseArgs(argsRaw);

    if (typ === "float" || typ === "int") {
      params.push({ type: typ, name: cleanText(name), default: a[0], min: a[1], max: a[2], pos: String(pos) });
      pos += 1;
    } else if (typ === "bool") {
      var d = a[0] || "0";
      d = ({ true: "1", false: "0" }[String(d).toLowerCase()] || d);
      params.push({ type: "bool", name: cleanText(name), default: d, pos: String(pos) });
      pos += 1;
    } else if (typ === "choice") {
      var def = "0";
      var rest = a;
      if (a[0] && /^\d+$/.test(a[0])) {
        def = a[0];
        rest = a.slice(1);
      }
      var choices = {};
      rest.forEach(function (c, i) { choices[String(i)] = cleanText(c); });
      params.push({ type: "choice", name: cleanText(name), default: def, pos: String(pos), choices: choices });
      pos += 1;
    } else if (typ === "color") {
      var raw = a.join(",");
      var channels = a.length || 3;
      var hex = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(String(a[0] || "").trim());
      if (hex) {
        var n = hex[1].length;
        channels = n === 3 || n === 6 ? 3 : 4;
      } else if (a.length === 1) {
        channels = 4;
      }
      params.push({ type: "color", name: cleanText(name), default: raw, pos: String(pos) });
      pos += channels;
    } else if (typ === "separator") {
      params.push({ type: "separator" });
    } else if (typ === "note") {
      params.push({ type: "note", text: cleanText(a[0]).replace(/\\n/g, "\n") });
    } else if (typ === "link") {
      params.push({ type: "link", name: cleanText(name) });
    } else if (typ === "button") {
      params.push({ type: "button", name: cleanText(name), pos: String(pos) });
      pos += 1;
    } else if (typ === "point") {
      params.push({
        type: "point",
        name: cleanText(name),
        position: (a[0] || "50") + "," + (a[1] || "50"),
        pos: String(pos),
      });
      pos += 2;
    } else if (typ === "value") {
      var arity = Math.max(1, a.length);
      params.push({ type: "value", value: a.join(","), pos: String(pos) });
      pos += arity;
    } else if (typ === "text" || typ === "file" || typ === "filein" || typ === "fileout" || typ === "folder") {
      params.push({
        type: typ === "text" ? "text" : typ,
        name: cleanText(name),
        default: a[0] || "",
        pos: String(pos),
      });
      pos += 1;
    }
  }
  return params;
}

function parseGuiLines(text) {
  var lines = String(text || "").split(/\r?\n/);
  var byPath = new Map();
  var folderStack = [];
  var i = 0;
  var count = 0;

  function applyFolderLine(body) {
    var depth = 0;
    while (depth < body.length && body[depth] === "_") depth += 1;
    var label = cleanText(body.slice(depth)).replace(/&amp;/g, "&").trim();
    if (!label) {
      folderStack = depth <= 1 ? [] : folderStack.slice(0, Math.max(0, depth - 1));
      return;
    }
    if (depth === 0) {
      folderStack = folderStack.length ? [folderStack[0], label] : [label];
      return;
    }
    folderStack = folderStack.slice(0, depth - 1);
    folderStack.push(label);
  }

  while (i < lines.length) {
    var ln = lines[i];
    if (ln.startsWith("#@gui ") && !ln.startsWith("#@gui :") && ln.slice(6).indexOf(":") < 0) {
      applyFolderLine(ln.slice(6));
    } else if (ln.startsWith("#@gui ") && !ln.startsWith("#@gui :")) {
      var head = ln.slice(6);
      if (head.indexOf(":") >= 0) {
        var idx = head.indexOf(":");
        var name = head.slice(0, idx).trim();
        var cmdPart = head.slice(idx + 1);
        var command = cmdPart.split(",")[0].trim();
        if (command && command !== "_none_" && COMMAND_RE.test(command)) {
          var block = [];
          var j = i + 1;
          while (j < lines.length && (lines[j].startsWith("#@gui :") || lines[j].startsWith("# "))) {
            if (lines[j].startsWith("#@gui :")) {
              block.push(lines[j].slice(7).trim());
            } else if (block.length) {
              block[block.length - 1] =
                block[block.length - 1].replace(/\\\s*$/, "").trimEnd() + " " + lines[j].slice(2).trim();
            }
            j += 1;
          }
          var catName = folderStack.length ? folderStack.join("/") : "Other";
          if (!byPath.has(catName)) byPath.set(catName, []);
          byPath.get(catName).push({
            name: cleanText(name),
            lang: "en",
            command: command,
            command_preview: "",
            parameters: parseBlock(block),
          });
          count += 1;
          i = j;
          continue;
        }
      }
    }
    i += 1;
  }

  return {
    format_version: "gmic_json_1.0",
    gmic_version: null,
    categories: Array.from(byPath.entries()).map(function (pair) {
      return { name: pair[0], filters: pair[1] };
    }),
    _count: count,
  };
}

function pngBitDepthOf(bytes) {
  if (!bytes || bytes.length < 25) return 8;
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) return 8;
  return bytes[24] === 16 ? 16 : 8;
}

function gmicError(result) {
  if (result.killed === "timeout") return "G'MIC took too long and was stopped.";
  if (result.killed === "cancelled") return "Stopped.";
  var text = String((result && (result.stderr || result.stdout)) || "")
    .replace(/\u001b\[[0-9;]*[A-Za-z]/g, "")
    .replace(/\r/g, "");
  var lines = text.split("\n").map(function (l) {
    return l.replace(/^\s*\[gmic\]\s?/, "").trim();
  }).filter(Boolean);
  var errors = lines.filter(function (l) { return l.indexOf("***") >= 0; });
  var shown = errors.length ? errors : lines.slice(-6);
  if (shown.length) return "G'MIC: " + shown.join("\n");
  return "G'MIC stopped with exit code " + ((result && result.exitCode) != null ? result.exitCode : "unknown");
}

function collectOutputImages(files, outputExt) {
  var re = new RegExp("^out(_\\d+)?\\." + outputExt.replace(".", "\\.") + "$", "i");
  return Object.keys(files || {})
    .filter(function (name) { return re.test(name); })
    .sort()
    .map(function (name) { return files[name]; });
}

/**
 * @param {object} api Safelight API
 * @param {{ buildArgs: Function, outputConfig: Function }} helpers
 */
export function createProgramsBackend(api, helpers) {
  var programs = api.programs;
  if (!programs || typeof programs.run !== "function") {
    throw new Error("api.programs is missing — needs Safelight ≥ 3.2.6");
  }

  var buildArgs = helpers.buildArgs;
  var outputConfig = helpers.outputConfig;
  var catalogueMem = null;

  async function listPrograms() {
    try {
      return await programs.list();
    } catch (e) {
      return [];
    }
  }

  async function getProgram() {
    var list = await listPrograms();
    return list[0] || null;
  }

  async function requireToken() {
    var p = await getProgram();
    if (!p) {
      throw new Error("G'MIC isn't set up. Use Find G'MIC / Choose… in the Studio panel.");
    }
    return p.token;
  }

  async function exec(args, options) {
    options = options || {};
    var result = await programs.run(await requireToken(), args, options);
    if (result.killed === "cancelled") {
      throw Object.assign(new Error("Aborted"), { name: "AbortError" });
    }
    if (result.exitCode !== 0 || result.killed) {
      throw new Error(gmicError(result));
    }
    return result;
  }

  async function health() {
    if (!programs) {
      return { ok: false, error: "api.programs unavailable" };
    }
    var p = await getProgram();
    if (!p) {
      return {
        ok: false,
        error: "No gmic program allowed yet",
        needsSetup: true,
        gmic: { available: false },
      };
    }
    try {
      var result = await programs.run(p.token, ["version"], { timeoutMs: 60 * 1000 });
      var text = String((result.stdout || "") + "\n" + (result.stderr || ""));
      var ver = /(\d+\.\d+\.\d+)/.exec(text);
      return {
        ok: result.exitCode === 0 && !result.killed,
        gmic: {
          available: result.exitCode === 0 && !result.killed,
          version: ver ? ver[1] : "unknown",
          path: p.path,
          name: p.name,
        },
        via: "api.programs",
      };
    } catch (err) {
      return { ok: false, error: err.message || String(err), gmic: { available: false, path: p.path } };
    }
  }

  async function locateGmic() {
    return programs.locate("gmic");
  }

  async function pickGmic(replacing) {
    return programs.pick({
      title: "Choose the gmic program",
      replacing: replacing || null,
    });
  }

  async function forgetGmic() {
    var p = await getProgram();
    if (p) await programs.forget(p.token);
    catalogueMem = null;
    try { localStorage.removeItem(CATALOGUE_CACHE_KEY); } catch (e) { /* ignore */ }
  }

  function readCatalogueCache() {
    try {
      var raw = localStorage.getItem(CATALOGUE_CACHE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.filters) || data.filters.length < 10) return null;
      if (Date.now() - Number(data.savedAt || 0) > CATALOGUE_MAX_AGE_MS) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function writeCatalogueCache(payload) {
    try {
      localStorage.setItem(
        CATALOGUE_CACHE_KEY,
        JSON.stringify(Object.assign({}, payload, { savedAt: Date.now() }))
      );
    } catch (e) { /* ignore */ }
  }

  async function fetchCatalogueLive(signal) {
    // Prefer Anthony-style dump of update*.gmic (reliable on G'MIC 4.x).
    try {
      var dumped = await exec(["-v", "0", "-m", "catalogue.gmic", CATALOGUE_CMD], {
        files: { "catalogue.gmic": utf8Bytes(CATALOGUE_FILE) },
        outputs: ["filters.gmic"],
        timeoutMs: 5 * 60 * 1000,
        signal: signal,
      });
      var file = dumped.files && dumped.files["filters.gmic"];
      if (file && file.length) {
        var text = new TextDecoder().decode(file);
        var raw = parseGuiLines(text);
        var filters = normalizeCatalogue(raw);
        if (filters.length >= 5) {
          return {
            filters: filters,
            source: "update-file",
            count: filters.length,
            gmicVersion: raw.gmic_version,
            warning: null,
          };
        }
      }
    } catch (err) {
      console.warn("[gmic-studio-api] catalogue dump failed", err && err.message);
    }

    // Fallback: classic parse_gui json
    var parsed = await exec(["-v", "0", "-parse_gui", "json", "-ot", "filters.json"], {
      outputs: ["filters.json"],
      timeoutMs: 4 * 60 * 1000,
      signal: signal,
    });
    var jsonBytes = parsed.files && parsed.files["filters.json"];
    if (!jsonBytes) throw new Error("parse_gui left no filters.json — run gmic update first");
    var jsonText = new TextDecoder().decode(jsonBytes);
    var start = jsonText.indexOf("{");
    var end = jsonText.lastIndexOf("}");
    if (start < 0 || end < start) throw new Error("No JSON object in parse_gui output");
    var rawJson = JSON.parse(jsonText.slice(start, end + 1));
    var filters2 = normalizeCatalogue(rawJson);
    return {
      filters: filters2,
      source: "parse_gui",
      count: filters2.length,
      gmicVersion: rawJson.gmic_version || null,
      warning: null,
    };
  }

  async function loadFilters(force) {
    if (!force) {
      if (catalogueMem && catalogueMem.filters && catalogueMem.filters.length) return catalogueMem;
      var cached = readCatalogueCache();
      if (cached) {
        catalogueMem = cached;
        return cached;
      }
    }
    try {
      var live = await fetchCatalogueLive();
      catalogueMem = live;
      writeCatalogueCache(live);
      return live;
    } catch (err) {
      console.warn("[gmic-studio-api] filters load failed", err);
      return {
        filters: [],
        source: "error",
        count: 0,
        warning: String(err.message || err),
      };
    }
  }

  async function updateFilters(signal) {
    await exec(["-v", "0", "update"], { timeoutMs: 2 * 60 * 1000, signal: signal });
    catalogueMem = null;
    try { localStorage.removeItem(CATALOGUE_CACHE_KEY); } catch (e) { /* ignore */ }
    return loadFilters(true);
  }

  async function blobToUint8(blob) {
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function processBlobWithCommand(inputBlob, filter, values, signal, inputBlob2, opts) {
    opts = opts || {};
    if (!filter || !commandAllowed(filter.command)) {
      throw new Error("Invalid filter command");
    }
    var args = buildArgs(filter, values);
    var outCfg = outputConfig();
    var bitDepth = Number(opts.bitDepth) === 16 ? 16 : 8;
    var keepAll = !!opts.keepAll;
    var outputExt = bitDepth === 16 ? "png" : outCfg.ext;
    var outputMime = bitDepth === 16 ? "image/png" : outCfg.mime;
    var inputExt = "png";
    try {
      if (inputBlob.type && /jpe?g/i.test(inputBlob.type)) inputExt = "jpg";
      else if (inputBlob.type && /png/i.test(inputBlob.type)) inputExt = "png";
      else if (inputBlob.type && /tiff?/i.test(inputBlob.type)) inputExt = "tif";
    } catch (e) {}
    inputExt = safeExt(inputExt, "png");
    outputExt = safeExt(outputExt, "png");
    if (outputExt === "jpg" || outputExt === "jpeg") bitDepth = 8;

    var inputBytes = await blobToUint8(inputBlob);
    var inputBits = inputExt === "png" ? pngBitDepthOf(inputBytes) : 8;
    var jpegQuality = Number(outCfg.quality);
    if (!Number.isFinite(jpegQuality)) jpegQuality = 100;
    jpegQuality = Math.max(1, Math.min(100, Math.round(jpegQuality)));

    var argToken = buildArgToken(args);
    var files = {};
    files["input." + inputExt] = inputBytes;
    if (inputBlob2) {
      files["input2." + inputExt] = await blobToUint8(inputBlob2);
    }

    var argv = [];
    argv.push("input." + inputExt);
    if (inputBlob2) argv.push("input2." + inputExt);
    if (bitDepth === 16 && inputBits === 16) argv.push("-div", "257");
    argv.push("-" + filter.command);
    if (argToken) argv.push(argToken);
    if (argToken && !keepAll) argv.push("-keep[0]");
    argv.push("-cut", "0,255");
    if (bitDepth === 16) argv.push("-mul", "257");

    var outName = "out." + outputExt;
    var outArg = outName;
    if (outputExt === "jpg" || outputExt === "jpeg") outArg = outName + "," + jpegQuality;
    else if (bitDepth === 16 && (outputExt === "png" || outputExt === "tif")) outArg = outName + ",16";
    argv.push("-o", outArg);

    console.log("[gmic-studio-api] process →", filter.command, "args=", args, "out=", outArg);

    var result = await exec(argv, {
      files: files,
      outputs: [outName, "out_*"],
      timeoutMs: 5 * 60 * 1000,
      signal: signal,
    });

    var images = collectOutputImages(result.files, outputExt);
    if (!images.length && result.files && result.files[outName]) {
      images = [result.files[outName]];
    }
    if (!images.length) throw new Error("G'MIC left no image to save.");

    var blobs = images.map(function (bytes) {
      return new Blob([bytes], { type: outputMime });
    });
    console.log("[gmic-studio-api] process ←", blobs.length, "image(s)");
    if (keepAll || blobs.length > 1) return { blobs: blobs };
    return blobs[0];
  }

  return {
    health: health,
    getProgram: getProgram,
    locateGmic: locateGmic,
    pickGmic: pickGmic,
    forgetGmic: forgetGmic,
    loadFilters: loadFilters,
    updateFilters: updateFilters,
    processBlobWithCommand: processBlobWithCommand,
  };
}
