# G'MIC Studio for Safelight

Filter browser + parameters + preview/apply, similar to the GIMP G'MIC plugin.
Author: **Mc5** · Version **0.2.0** · License GPL-3.0-or-later

## Package contents

```
gmic-studio-bundle/
├── REQUIREMENTS.md     ← read this first
├── README.md           ← this file (incl. changelog)
├── bridge/             ← local Node helper (must be running)
│   ├── package.json
│   └── src/
│       ├── server.js           HTTP server, token, CORS, host check
│       ├── gmic.js             gmic runner, catalogue parser, argument validation
│       └── filters-builtin.js  GENERATED fallback set (18 verified filters)
├── module/             ← Safelight extension
│   ├── safelight.json
│   ├── index.js
│   └── README.md
├── tools/
│   └── gen_builtin.py  ← regenerates filters-builtin.js from gmic_stdlib.gmic
└── docs/
    └── API-PROPOSAL-virtual-versions.md
```

## Quick start

### 1. Requirements

See **REQUIREMENTS.md**. You need Safelight ≥ 3.2.5, Node.js ≥ 18 and `gmic` on PATH.

### 2. Start the bridge

```bash
cd bridge
node src/server.js
```

You should see:

```
[gmic-bridge] v0.2.0 listening on http://127.0.0.1:39217
[gmic-bridge] token: Xy7…
```

Leave this terminal open while you use the module. Stop it with **Ctrl+C**.

### 3. Install the module

Copy the `module/` folder into Safelight's developer extensions folder
(or use **Developer Tools → Dev folder** and point it at `module/`).

### 4. Paste the token (one time)

Open the module settings in Safelight and paste the **Bridge token** printed by the bridge.
It is also stored in `~/.config/safelight-gmic-bridge/token` and stays the same between restarts.

### 5. Use it

1. Open a photo in **Develop**
2. Switch to the **G'MIC** top-level module
3. Pick a filter → adjust parameters → **Preview** or **Apply to photo**
4. First connection: allow the localhost origin when Safelight asks
5. **■ Stop** cancels a running preview, apply or batch (gmic is stopped in the bridge too)

**Apply** imports the result as a new Library photo and tries to open it in Develop. The original stays untouched.

## Module settings

| Setting | Default | Meaning |
|---------|---------|---------|
| Bridge URL | `http://127.0.0.1:39217` | Where the bridge listens |
| Bridge token | – | Copy from the bridge terminal |
| Preview size | 1024 | Long edge (px) used for Preview — smaller is faster |
| Apply size | 0 | Long edge (px) for Apply and batch. **0 = full resolution** |

Note: the result is an 8-bit sRGB PNG (that is what Develop capture / export delivers). Use a
smaller Apply size for heavy filters if they get slow.

## Bridge options (environment variables)

| Variable | Default | Meaning |
|----------|---------|---------|
| `GMIC_BRIDGE_PORT` | 39217 | Port (also change the URL in the module settings) |
| `GMIC_BRIDGE_TOKEN` | generated | Use your own token (≥ 16 chars) |
| `GMIC_BRIDGE_ORIGINS` | – | Comma-separated allow-list of origins (e.g. Safelight's origin) |
| `GMIC_BRIDGE_JOBS` | 2 | Max. simultaneous gmic processes |

## Security

The bridge runs a program on your computer, so it is locked down:

- Listens only on `127.0.0.1`; requests with another `Host` header are refused (blocks DNS rebinding).
- Every endpoint except `/health` needs the token → a random website cannot use the bridge.
- `command` is only a **filter name** that must exist in the G'MIC catalogue; parameters go in a
  separate `args` array. Numbers are passed as-is, text is quoted and may not contain
  `" ' \` $ { } [ ] \ ; | & < >`. So `exec`, extra commands and `$`/`{}` substitution are impossible.
- Only `png`, `tif`, `jpg` extensions; temp files live in a fresh temp folder and are removed.
- gmic is killed when the client disconnects (Stop) or after 5 minutes.

## Batch

**Apply to selection (N)** runs the current filter on every photo selected in the Library and imports
each result **immediately** (no pile-up in memory). Progress is shown in the status line; **■ Stop**
ends the batch after the running photo. Uses `api.export.renderPhotos` when available, otherwise
opens each photo briefly to capture.

## Filter catalogue

On the first `/filters` request the bridge runs `gmic parse_gui json` (30–90 s) and caches the
result under `~/.cache/safelight-gmic-bridge/catalogue-v2.json` for 7 days.
The button **↻ Reconnect / reload catalogue** re-reads it.

- Community filters: run `gmic update` once (needs internet), then reload the catalogue.
  `GET /filters?force=1&update=1` does both.
- If gmic is missing or the parse fails, a built-in set of 18 filters is used (retry after 5 min).
- Filters with a parameter type the module cannot send are shown dimmed; Apply is disabled for them.

### Regenerate the built-in set

```bash
python3 tools/gen_builtin.py path/to/gmic_stdlib.gmic bridge/src/filters-builtin.js
```

The script reads the real `#@gui` definitions, so names, defaults, ranges and parameter order
always match G'MIC. Edit the `FILTERS` list in the script to change the selection.

## Virtual versions (proposal)

See `docs/API-PROPOSAL-virtual-versions.md` for a proposed Safelight API so results can be stored
as virtual copies of the parent photo instead of unrelated imports.

## Known limitations

- Several Safelight APIs (selection, `export.renderPhotos`, `develop.openPhoto`) are feature-detected
  with fallbacks; verify against your Safelight version.
- Result is 8-bit PNG; 16-bit/TIFF round-trip needs a Safelight export API that delivers it.

## Changelog

### 0.2.0 — 2026-11-16
- **Security:** bridge token, Host-header check, origin allow-list, structured `command` + `args`
  (no free command text, `exec` blocked), extension whitelist (fixes path traversal).
- **Catalogue:** parser now follows the real `parse_gui json` format (`default`/`min`/`max`,
  choices object); `button`, `value`, `point` and alpha of `color` keep their positions, so
  arguments no longer shift. Output via `ot` (raw text). Single parse for concurrent requests,
  failure back-off, `?update=1`.
- **Built-in set:** replaced by 18 filters generated from `gmic_stdlib.gmic` (6 old commands did
  not exist, the others had wrong parameter order).
- **Module:** ■ Stop button (preview/apply/batch, also kills gmic), batch imports per photo,
  preview/apply resolution settings (Apply default = full size), safe file names, better error
  messages (G'MIC error line), "Reset to defaults", reload catalogue, point and text parameters.
- Bridge prints the token, shuts down cleanly on Ctrl+C, limits concurrent jobs.
- Author set to Mc5.

### 0.1.0
- First version: filter browser, preview/apply, batch, live catalogue.
