# G'MIC Studio for Safelight

Filter browser, parameter stack, templates and batch apply.
Author: **Mc5** · Version **0.6.6** · License GPL-3.0-or-later

The extension lives in `module-api/`. Its id is `com.gmic.studio.api`.
It runs the `gmic` program through Safelight `api.programs`. Needs Safelight 3.2.6 or newer.

## Install

Copy `module-api/` into Safelight's plugins folder and name that folder `com.gmic.studio.api`.
The folder name has to match the id. Restart Safelight.

1. Open a photo in Develop, or select photos in the Library.
2. Open the **G'MIC Studio** module.
3. Click **Find G'MIC** (or **Choose gmic…**) and allow the program when Safelight asks.
4. Pick a filter, adjust it, then **Preview** or **Apply**.

**Apply** writes a new photo and leaves the original alone. **To layers** sends the result into Image Layers when that extension is installed.

Optionally choose **Update filters**, then **Reload catalogue**, to pick up community filters (`gmic update` needs internet once).

## Settings

Preferences shows this extension as **G'MIC Studio**. Output format, quality, file name and import keywords live there.

Favorites, the stack, templates and those settings are stored under:

- `com.gmic.studio.filterMemory`
- `com.gmic.studio.favorites`
- `com.gmic.studio.filterStack`
- `com.gmic.studio.stackTemplates`
- `com.gmic.studio.prefs`
- `com.gmic.studio.catalogueCache.v1`

## See also

- `REQUIREMENTS.md` — Safelight and the `gmic` binary
- `module-api/README.md` — stap-voor-stap: chips, zoom, stack en de rest
- `docs/experiment-lab-adapter-contract.md` — Experiment Lab adapters

## Changelog

### 0.6.6
- Point fields keep a typed number, including a comma, until Enter or blur.
