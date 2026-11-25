/**
 * Load custom G'MIC filters from ~/.config/safelight-gmic-bridge/scripts/*.gmic
 * (override with GMIC_BRIDGE_SCRIPTS).
 *
 * Files use normal #@gui definitions + command bodies. The bridge loads them
 * with `gmic -m file.gmic` before running the filter.
 */

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { parseGuiLines } = require("./catalogue-from-update");

const DEFAULT_SCRIPTS_DIR = path.join(os.homedir(), ".config", "safelight-gmic-bridge", "scripts");

const EXAMPLE_SCRIPT = `# Example custom filter for G'MIC Studio / Safelight
# Drop more .gmic files next to this one, then click ↻ Reconnect in the module.

#@gui _<b>Custom</b>
#@gui Soft Vignette (example):fx_sl_soft_vignette
#@gui :Strength (%)=float(45,0,100)
#@gui :Falloff=float(1.2,0.2,3)
#@gui :_=separator()
#@gui :_=note("Example user script — edit or replace this file.")

fx_sl_soft_vignette :
  foreach {
    100%,100%,1,1,"const s = $1%; const f = max(0.05,$2); X = 2*x/(w-1)-1; Y = 2*y/(h-1)-1; r = sqrt(X*X+Y*Y); 1 - s*(r^f)"
    *[-2,-1]
  }
`;

function scriptsDir() {
  const fromEnv = String(process.env.GMIC_BRIDGE_SCRIPTS || "").trim();
  return fromEnv ? path.resolve(fromEnv) : DEFAULT_SCRIPTS_DIR;
}

function ensureScriptsDir() {
  const dir = scriptsDir();
  try {
    fs.mkdirSync(dir, { recursive: true });
    const example = path.join(dir, "example-soft-vignette.gmic");
    if (!fs.existsSync(example)) {
      fs.writeFileSync(example, EXAMPLE_SCRIPT, "utf8");
    }
  } catch (err) {
    console.warn("[gmic-bridge] could not create scripts dir:", err.message);
  }
  return dir;
}

function listGmicFiles(dir) {
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .filter((n) => /\.gmic$/i.test(n) && !n.startsWith("."))
    .map((n) => path.join(dir, n))
    .filter((p) => {
      try {
        return fs.statSync(p).isFile();
      } catch {
        return false;
      }
    })
    .sort();
}

/**
 * @returns {{
 *   raw: object|null,
 *   filtersMeta: Array<{command:string, scriptFile:string}>,
 *   dir: string,
 *   files: string[],
 *   count: number,
 * }}
 */
function loadUserScriptsCatalogue() {
  const dir = ensureScriptsDir();
  const files = listGmicFiles(dir);
  const byPath = new Map();
  const filtersMeta = [];
  let count = 0;

  for (const file of files) {
    let text = "";
    try {
      text = fs.readFileSync(file, "utf8");
    } catch (err) {
      console.warn("[gmic-bridge] skip script", file, err.message);
      continue;
    }
    // Skip files with ":" in the path — gmic -m forbids colons in filenames.
    if (file.includes(":")) {
      console.warn("[gmic-bridge] skip script (colon in path):", file);
      continue;
    }
    const parsed = parseGuiLines(text.split("\n"), {
      defaultFolder: "Custom",
      scriptFile: file,
    });
    for (const [cat, list] of parsed.byPath.entries()) {
      if (!byPath.has(cat)) byPath.set(cat, []);
      for (const f of list) {
        byPath.get(cat).push(f);
        filtersMeta.push({ command: f.command, scriptFile: file });
        count += 1;
      }
    }
  }

  if (!count) {
    return { raw: null, filtersMeta: [], dir, files: files.map((f) => path.basename(f)), count: 0 };
  }

  return {
    raw: {
      format_version: "gmic_json_1.0",
      gmic_version: `user-scripts:${files.length}`,
      categories: [...byPath.entries()].map(([name, filters]) => ({ name, filters })),
      _count: count,
      _scriptsDir: dir,
    },
    filtersMeta,
    dir,
    files: files.map((f) => path.basename(f)),
    count,
  };
}

/**
 * Save a user .gmic script into the scripts folder.
 * @param {string} filename  basename only, must end with .gmic
 * @param {string} content   UTF-8 source
 * @returns {{ ok: true, path: string, name: string } | { ok: false, error: string }}
 */
function importUserScript(filename, content) {
  const dir = ensureScriptsDir();
  const base = path.basename(String(filename || "").trim());
  if (!base || base !== String(filename || "").trim().replace(/^.*[/\\]/, "")) {
    return { ok: false, error: "Filename must be a plain name (no folders)" };
  }
  if (!/\.gmic$/i.test(base) || base.startsWith(".")) {
    return { ok: false, error: "Only .gmic files are allowed" };
  }
  if (base.includes(":") || base.includes("..")) {
    return { ok: false, error: "Invalid filename" };
  }
  const text = String(content ?? "");
  if (!text.trim()) return { ok: false, error: "Script is empty" };
  if (text.length > 2_000_000) return { ok: false, error: "Script too large (max 2 MB)" };

  const dest = path.resolve(dir, base);
  const root = path.resolve(dir) + path.sep;
  if (!dest.startsWith(root)) {
    return { ok: false, error: "Path rejected" };
  }

  try {
    fs.writeFileSync(dest, text, "utf8");
  } catch (err) {
    return { ok: false, error: err.message || "Write failed" };
  }

  return { ok: true, path: dest, name: base };
}

module.exports = {
  scriptsDir,
  ensureScriptsDir,
  loadUserScriptsCatalogue,
  importUserScript,
  DEFAULT_SCRIPTS_DIR,
};
