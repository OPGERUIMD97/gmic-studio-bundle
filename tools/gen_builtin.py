"""Genereer bridge/src/filters-builtin.js uit de officiële G'MIC stdlib.

Leest de #@gui-definities van een vaste lijst filters en schrijft ze weg in
hetzelfde formaat als `gmic parse_gui json` (gmic_json_1.0), zodat de bridge
één parser gebruikt voor live én ingebouwde filters.

Gebruik: python3 gen_builtin.py <gmic_stdlib.gmic> <uitvoer.js>
"""
import json
import re
import sys

FILTERS = [
    "fx_unsharp", "fx_sharpen_multiscale", "fx_deblur",
    "fx_smooth_bilateral", "fx_smooth_anisotropic", "fx_smooth_nlmeans", "fx_smooth_median", "fx_smooth_skin",
    "fx_boost_chroma", "fx_retinex", "fx_equalize_shadow", "fx_highlight_bloom",
    "fx_painting", "fx_pencilbw", "fx_light_relief", "fx_edges", "fx_dog", "fx_frame_fuzzy",
]


def split_top(s):
    out, cur, depth, q = [], "", 0, False
    for ch in s:
        if ch == '"':
            q = not q
        elif not q and ch in "({[":
            depth += 1
        elif not q and ch in ")}]":
            depth -= 1
        if ch == "," and depth == 0 and not q:
            out.append(cur)
            cur = ""
        else:
            cur += ch
    if cur.strip():
        out.append(cur)
    return [x.strip() for x in out if x.strip()]


def parse_args(a):
    return [x.strip().strip('"') for x in split_top(a)]


def strip_tags(s):
    return re.sub(r"<[^>]+>", "", s).strip()


def parse_block(lines):
    """lines: the content of '#@gui :' lines (continuations already joined)."""
    text = ", ".join(lines)
    params, pos = [], 1
    for item in split_top(text):
        m = re.match(r'^(.*?)\s*=\s*[~_0-9]*([a-z]+)\s*([({])(.*)([)}])\s*(_\d+)?$', item, re.S)
        if not m:
            continue
        name, typ, args = m.group(1).strip(), m.group(2), m.group(4)
        a = parse_args(args) if typ not in ("note", "text", "link") else [args.strip().strip('"')]
        if typ in ("float", "int"):
            params.append({"type": typ, "name": strip_tags(name), "default": a[0], "min": a[1], "max": a[2], "pos": str(pos)})
            pos += 1
        elif typ == "bool":
            d = a[0] if a and a[0] else "0"
            d = {"true": "1", "false": "0"}.get(d.lower(), d)
            params.append({"type": "bool", "name": strip_tags(name), "default": d, "pos": str(pos)})
            pos += 1
        elif typ == "choice":
            default, rest = "0", a
            if a and re.fullmatch(r"\d+", a[0]):
                default, rest = a[0], a[1:]
            params.append({"type": "choice", "name": strip_tags(name), "default": default, "pos": str(pos),
                           "choices": {str(i): strip_tags(c) for i, c in enumerate(rest)}})
            pos += 1
        elif typ == "color":
            params.append({"type": "color", "name": strip_tags(name), "default": ",".join(a), "pos": str(pos)})
            pos += len(a)
        elif typ == "separator":
            params.append({"type": "separator"})
        elif typ == "note":
            params.append({"type": "note", "text": strip_tags(a[0]).replace("\\n", "\n").strip()})
        elif typ == "link":
            params.append({"type": "link", "name": strip_tags(name)})
        elif typ == "button":
            params.append({"type": "button", "name": strip_tags(name), "pos": str(pos)})
            pos += 1
        elif typ == "point":
            params.append({"type": "point", "name": strip_tags(name), "position": f"{a[0]},{a[1]}", "pos": str(pos)})
            pos += 2
        elif typ == "value":
            params.append({"type": "value", "value": a[0], "pos": str(pos)})
            pos += 1
        else:
            raise SystemExit(f"Onbekend parametertype {typ!r} in {item!r}")
    return params


def main(src, dst):
    lines = open(src, encoding="utf-8").read().split("\n")
    cats = {}
    path = ""
    found = {}
    i = 0
    while i < len(lines):
        ln = lines[i]
        if ln.startswith("#@gui ") and not ln.startswith("#@gui :") and ":" not in ln[6:]:
            if ln[6:].startswith("____"):
                path = strip_tags(ln[10:]).replace("&amp;", "&")
        elif ln.startswith("#@gui ") and not ln.startswith("#@gui :"):
            head = ln[6:]
            if ":" in head:
                name, cmd = head.split(":", 1)
                name = name.strip()
                cmdname = cmd.split(",")[0].strip()
                if cmdname in FILTERS and cmdname not in found:
                    block, j = [], i + 1
                    while j < len(lines) and (lines[j].startswith("#@gui :") or lines[j].startswith("# ")):
                        if lines[j].startswith("#@gui :"):
                            block.append(lines[j][7:].strip())
                        else:
                            block[-1] = block[-1].rstrip("\\").rstrip() + " " + lines[j][2:].strip()
                        j += 1
                    found[cmdname] = {"path": path, "name": strip_tags(name), "params": parse_block(block)}
        i += 1
    missing = [f for f in FILTERS if f not in found]
    if missing:
        raise SystemExit(f"Niet gevonden in stdlib: {missing}")
    for cmd in FILTERS:
        f = found[cmd]
        cats.setdefault(f["path"] or "Other", []).append(
            {"name": f["name"], "lang": "en", "command": cmd, "command_preview": "", "parameters": f["params"]})
    raw = {"format_version": "gmic_json_1.0", "gmic_version": "builtin",
           "categories": [{"name": k, "filters": v} for k, v in cats.items()]}
    with open(dst, "w", encoding="utf-8") as fh:
        fh.write("/**\n * Ingebouwde starterset G'MIC-filters (fallback als `gmic parse_gui json` faalt).\n"
                 " * GEGENEREERD door tools/gen_builtin.py uit de officiële gmic_stdlib.gmic —\n"
                 " * niet met de hand aanpassen. Formaat = gmic_json_1.0 (zelfde als parse_gui json).\n */\n\n")
        fh.write("const BUILTIN_RAW = " + json.dumps(raw, indent=2, ensure_ascii=False) + ";\n\n")
        fh.write("module.exports = { BUILTIN_RAW };\n")
    print(f"{len(FILTERS)} filters geschreven naar {dst}")
    for cmd in FILTERS:
        f = found[cmd]
        print(f"  {cmd:24s} {f['path']:12s} {f['name']:30s} params={sum(1 for p in f['params'] if 'pos' in p)}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
