# safelight-gmic-bridge

Zero-dependency localhost helper for the Safelight **G'MIC Studio** module.

Binds to `127.0.0.1` only and runs the G'MIC CLI on behalf of the sandboxed renderer.

## Requirements

- Node.js ≥ 18 (no npm packages)
- `gmic` on PATH → https://gmic.eu

## Start

```bash
node src/server.js
```

Default: `http://127.0.0.1:39217`

```bash
GMIC_BRIDGE_PORT=41234 node src/server.js
```

On start the bridge prints a **token**; paste it into the module settings.
It is stored in `~/.config/safelight-gmic-bridge/token` (override with `GMIC_BRIDGE_TOKEN`).

## API (summary)

All endpoints except `/health` need header `X-Gmic-Token: <token>`.

| Method | Path       | Description                          |
|--------|------------|--------------------------------------|
| GET    | /health    | Status, `gmic` found, `authorized`   |
| GET    | /filters   | Catalogue (`?force=1`, `&update=1`)  |
| POST   | /process   | Run a filter on an uploaded image    |

`POST /process` accepts `multipart/form-data` (`image`, `command`, `args`) or JSON
(`imageBase64`, `command`, `args`). `command` = filter name from the catalogue (e.g. `fx_unsharp`),
`args` = JSON array in G'MIC order, e.g. `[1,1.25,10,2,0,1,1,1,0,0]`.
Optional `inputExt` / `outputExt`: `png` | `tif` | `jpg`.

Errors return JSON `{ ok:false, error, stderr }`; `error` contains the G'MIC error line.

## Security

- Listens only on 127.0.0.1, `Host` header checked (no DNS rebinding)
- Token required; optional origin allow-list `GMIC_BRIDGE_ORIGINS`
- Only catalogue filter commands; arguments validated (no `exec`, no `$`/`{}` substitution)
- Extension whitelist; temp files cleaned after each request
- gmic killed on client disconnect / timeout; max `GMIC_BRIDGE_JOBS` (2) at once
