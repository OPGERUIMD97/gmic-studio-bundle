# Requirements — G'MIC Studio for Safelight

## Software

| Component | Minimum | Notes |
|-----------|---------|-------|
| **Safelight** | 3.2.6 | Needs `api.programs` |
| **G'MIC CLI** | a current 4.x | The `gmic` binary must be on `PATH`, or chosen with **Choose gmic…** |

Node.js is not required.

### Install G'MIC

- **macOS**: `brew install gmic`, or `brew upgrade gmic` when a newer formula exists. Check with `gmic version`.
- **Windows**: the Windows binary package from https://gmic.eu, on `PATH`.
- **Linux**: `sudo apt install gmic` (Debian/Ubuntu), or the distribution package / official binary.

## Permission

The manifest asks for `permissions.programs`. The first time you click **Find G'MIC** or **Choose gmic…**, Safelight asks you to allow that program. Confirm once.

Studio then runs `gmic` itself. There is no helper process and no token.

## What Apply does

Preview and Apply render through `gmic` and import the result as a new photo. The original Develop photo is not overwritten.

The filter catalogue comes from `gmic` (`parse_gui`) and is cached in the browser store under `com.gmic.studio.catalogueCache.v1`. The first full read can take a while. **Reload catalogue** reads it again. **Update filters** runs `gmic update` first (internet, once) and then reloads.
