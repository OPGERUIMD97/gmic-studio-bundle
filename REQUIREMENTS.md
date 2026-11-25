# Requirements — G'MIC Studio for Safelight

## 1. Software you must install

| Component | Minimum version | Notes |
|-----------|-----------------|-------|
| **Safelight** | 3.2.5 | The host application |
| **Node.js** | 18 or newer | Only needed to run the local bridge. No npm packages required. |
| **G'MIC CLI** | any recent | The `gmic` binary must be on your system `PATH`. Download from https://gmic.eu |

### Install G'MIC (examples)

- **Windows**: download the Windows binary package from gmic.eu and put the folder on PATH, or use a package manager.
- **macOS**: `brew install gmic`
- **Linux**: `sudo apt install gmic` (Debian/Ubuntu) or the distribution equivalent / official binary.

Verify:

```bash
gmic -version
node -v
```

## 2. Permissions (one-time in Safelight)

The extension talks to a helper on `http://127.0.0.1:39217`.

Because Safelight’s normal `permissions.network` does not allow plain `http://` origins, the module uses:

```json
"permissions": { "userOrigins": true }
```

The **first time** the module contacts the bridge, Safelight will ask you to allow that origin. Confirm once.

Then paste the **bridge token** (printed when the bridge starts, also in
`~/.config/safelight-gmic-bridge/token`) into the module setting **Bridge token**. Without it the
bridge refuses every request except `/health`.

## 3. How the pieces fit together

```
Safelight (renderer, sandboxed)
        │  fetch (localhost)
        ▼
gmic-bridge  (Node.js, 127.0.0.1:39217, token-protected)
        │  spawn (no shell, only known filter commands + validated args)
        ▼
gmic CLI  →  processes image  →  returns PNG/TIFF
```

- The extension **never** spawns processes itself (sandbox/CSP forbid it).
- The bridge is the only process that runs `gmic`.
- Result is imported as a **new** photo (non-destructive). Original Develop photo is never overwritten in-place.

## 4. Optional

| Item | Purpose |
|------|---------|
| ImageMagick (`magick` / `convert`) | Future post-processing chain (not required for v0.1) |
| Free port change | Set `GMIC_BRIDGE_PORT=41234` if 39217 is taken |

## 5. What is *not* required

- No internet connection after install (everything runs locally)
- No npm install for the bridge (zero dependencies)
- No Terminal / arbitrary CLI extension inside Safelight


## 6. First catalogue load (live filters)

The first time the bridge serves `/filters` it runs:

```bash
gmic parse_gui json ot catalogue.json
```

That parses **all** `#@gui` definitions (typically 500–1000+ filters) and can take **30–90 seconds**.  
The result is cached under `~/.cache/safelight-gmic-bridge/catalogue-v2.json` (7 days).

- Force refresh: `GET /filters?force=1`
- Community filters: run `gmic update` once (internet needed), or `GET /filters?force=1&update=1`
- If `gmic` is missing or parse fails → built-in set (18 filters, generated from the official stdlib) is used; retry after 5 minutes

## 7. Optional: regenerate the built-in set

Python 3 + a copy of `gmic_stdlib.gmic` (from the G'MIC sources):

```bash
python3 tools/gen_builtin.py gmic_stdlib.gmic bridge/src/filters-builtin.js
```
