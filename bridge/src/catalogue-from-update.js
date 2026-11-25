/**
 * Build a gmic_json_1.0 catalogue by parsing ~/.config/gmic/update*.gmic
 * (#@gui definitions). Used when `gmic parse_gui json` fails on G'MIC 4.x.
 */

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

function stripTags(s) {
  return String(s || "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function splitTop(s) {
  const out = [];
  let cur = "";
  let depth = 0;
  let q = false;
  for (const ch of String(s)) {
    if (ch === '"') q = !q;
    else if (!q && "({[".includes(ch)) depth += 1;
    else if (!q && ")}]".includes(ch)) depth -= 1;
    if (ch === "," && depth === 0 && !q) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function parseArgs(a) {
  return splitTop(a).map((x) => x.trim().replace(/^"|"$/g, ""));
}

/**
 * Parse one #@gui : parameter line.
 * Line-by-line (not joined) so unbalanced quotes in notes/choices cannot
 * swallow the rest of the filter — common in update*.gmic.
 */
function parseTextDefault(argsRaw) {
  const a = parseArgs(argsRaw);
  // text{langIndex,"en","fr",…} or text("simple") / text{1,"formula"}
  if (a.length >= 2 && /^\d+$/.test(String(a[0]).trim())) {
    const idx = Number(a[0]);
    const pick = a[idx] != null ? a[idx] : a[1];
    return String(pick ?? "");
  }
  if (a.length) return String(a[0] ?? "");
  return String(argsRaw || "").trim().replace(/^"|"$/g, "");
}

function parseBlock(lines) {
  const params = [];
  let pos = 1;
  for (const line of lines) {
    const item = String(line || "").trim();
    if (!item) continue;
    const m = /^(.*?)\s*=\s*[~_0-9]*([a-z]+)\s*([({])(.*)([)}])\s*(_\d+)?$/s.exec(item);
    if (!m) continue;
    const name = m[1].trim();
    const typ = m[2];
    const argsRaw = m[4];
    const a = typ === "note" || typ === "link"
      ? [argsRaw.trim().replace(/^"|"$/g, "")]
      : typ === "text" || typ === "file" || typ === "filein" || typ === "fileout" || typ === "folder"
        ? [parseTextDefault(argsRaw)]
        : parseArgs(argsRaw);

    if (typ === "float" || typ === "int") {
      params.push({ type: typ, name: stripTags(name), default: a[0], min: a[1], max: a[2], pos: String(pos) });
      pos += 1;
    } else if (typ === "bool") {
      let d = a[0] || "0";
      d = ({ true: "1", false: "0" }[String(d).toLowerCase()] || d);
      params.push({ type: "bool", name: stripTags(name), default: d, pos: String(pos) });
      pos += 1;
    } else if (typ === "choice") {
      let def = "0";
      let rest = a;
      if (a[0] && /^\d+$/.test(a[0])) {
        def = a[0];
        rest = a.slice(1);
      }
      const choices = {};
      rest.forEach((c, i) => { choices[String(i)] = stripTags(c); });
      params.push({ type: "choice", name: stripTags(name), default: def, pos: String(pos), choices });
      pos += 1;
    } else if (typ === "color") {
      // color(#rrggbbaa) / color(#rrggbb) / color(r,g,b[,a]) — channel count is the arity.
      const raw = a.join(",");
      let channels = a.length || 3;
      const hex = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(String(a[0] || "").trim());
      if (hex) {
        const n = hex[1].length;
        channels = n === 3 || n === 6 ? 3 : 4;
      } else if (a.length === 1) {
        channels = 4; // unknown single token — assume RGBA so arg positions don't shift short
      }
      params.push({ type: "color", name: stripTags(name), default: raw, pos: String(pos) });
      pos += channels;
    } else if (typ === "separator") {
      params.push({ type: "separator" });
    } else if (typ === "note") {
      params.push({ type: "note", text: stripTags(a[0]).replace(/\\n/g, "\n") });
    } else if (typ === "link") {
      params.push({ type: "link", name: stripTags(name) });
    } else if (typ === "button") {
      params.push({ type: "button", name: stripTags(name), pos: String(pos) });
      pos += 1;
    } else if (typ === "point") {
      params.push({ type: "point", name: stripTags(name), position: `${a[0]},${a[1]}`, pos: String(pos) });
      pos += 2;
    } else if (typ === "value") {
      // value(50,50) contributes multiple positional args; value(0:0:…) is one token.
      const arity = Math.max(1, a.length);
      params.push({ type: "value", value: a.join(","), pos: String(pos) });
      pos += arity;
    } else if (typ === "text" || typ === "file" || typ === "filein" || typ === "fileout" || typ === "folder") {
      params.push({ type: typ === "text" ? "text" : typ, name: stripTags(name), default: a[0] || "", pos: String(pos) });
      pos += 1;
    }
    // skip unknown types
  }
  return params;
}

function findUpdateFile() {
  const dir = path.join(os.homedir(), ".config", "gmic");
  let entries = [];
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return null;
  }
  const updates = entries
    .filter((n) => /^update\d+\.gmic$/i.test(n))
    .map((n) => ({ n, p: path.join(dir, n), m: fs.statSync(path.join(dir, n)).mtimeMs }))
    .sort((a, b) => b.m - a.m);
  return updates[0]?.p || null;
}

/**
 * Parse #@gui filter definitions from .gmic source lines.
 * @param {string[]} lines
 * @param {{ defaultFolder?: string, scriptFile?: string }} [opts]
 * @returns {{ byPath: Map<string, Array>, count: number }}
 */
function parseGuiLines(lines, opts = {}) {
  const byPath = new Map();
  // G'MIC menu path: "_Foo" = top-level, "__Bar" = submenu, bare "Baz" nests under current top.
  let folderStack = opts.defaultFolder ? [opts.defaultFolder] : [];
  let i = 0;
  let count = 0;

  function applyFolderLine(body) {
    let depth = 0;
    while (depth < body.length && body[depth] === "_") depth += 1;
    const label = stripTags(body.slice(depth)).replace(/&amp;/g, "&").trim();
    if (!label) {
      folderStack = depth <= 1
        ? (opts.defaultFolder ? [opts.defaultFolder] : [])
        : folderStack.slice(0, Math.max(0, depth - 1));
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
    const ln = lines[i];
    if (ln.startsWith("#@gui ") && !ln.startsWith("#@gui :") && !ln.slice(6).includes(":")) {
      applyFolderLine(ln.slice(6));
    } else if (ln.startsWith("#@gui ") && !ln.startsWith("#@gui :")) {
      const head = ln.slice(6);
      if (head.includes(":")) {
        const idx = head.indexOf(":");
        const name = head.slice(0, idx).trim();
        const cmdPart = head.slice(idx + 1);
        const command = cmdPart.split(",")[0].trim();
        if (command && command !== "_none_" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(command)) {
          const block = [];
          let j = i + 1;
          while (j < lines.length && (lines[j].startsWith("#@gui :") || lines[j].startsWith("# "))) {
            if (lines[j].startsWith("#@gui :")) {
              block.push(lines[j].slice(7).trim());
            } else if (block.length) {
              block[block.length - 1] =
                block[block.length - 1].replace(/\\\s*$/, "").trimEnd() + " " + lines[j].slice(2).trim();
            }
            j += 1;
          }
          const catName = folderStack.length ? folderStack.join("/") : (opts.defaultFolder || "Other");
          if (!byPath.has(catName)) byPath.set(catName, []);
          const entry = {
            name: stripTags(name),
            lang: "en",
            command,
            command_preview: "",
            parameters: parseBlock(block),
          };
          if (opts.scriptFile) entry._scriptFile = opts.scriptFile;
          byPath.get(catName).push(entry);
          count += 1;
          i = j;
          continue;
        }
      }
    }
    i += 1;
  }

  return { byPath, count };
}

/**
 * @returns {{ format_version: string, gmic_version: string, categories: Array } | null}
 */
function catalogueFromUpdateFile(filePath) {
  const src = filePath || findUpdateFile();
  if (!src || !fs.existsSync(src)) return null;

  const lines = fs.readFileSync(src, "utf8").split("\n");
  const { byPath, count } = parseGuiLines(lines);
  if (count < 10) return null;

  return {
    format_version: "gmic_json_1.0",
    gmic_version: `update-file:${path.basename(src)}`,
    categories: [...byPath.entries()].map(([name, filters]) => ({ name, filters })),
    _count: count,
    _sourceFile: src,
  };
}

module.exports = { catalogueFromUpdateFile, findUpdateFile, parseGuiLines };
