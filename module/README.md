# G'MIC Studio (Safelight module)

Top-level module: filter list → parameters → preview / apply.

## Install

Point Safelight’s **Dev folder** at this directory (the one that contains `safelight.json`), or copy it into the extensions location used by your Safelight build.

## Manifest

- `id`: `com.gmic.studio`
- `version`: `0.2.0` · author Mc5
- `minAppVersion`: `3.2.5`
- `permissions.userOrigins`: true  (needed for plain `http://127.0.0.1`)

## Usage

1. Start the bridge first (`node bridge/src/server.js`) and paste its token into the module setting **Bridge token**
2. Open a photo in Develop
3. Open the **G'MIC** module
4. Choose filter, tweak params, Preview or Apply
5. **■ Stop** cancels whatever is running (preview, apply or batch)

Settings: Bridge URL, Bridge token, Preview size (default 1024 px), Apply size (default 0 = full).

Apply imports a new photo (non-destructive) and tries to switch Develop to it.
