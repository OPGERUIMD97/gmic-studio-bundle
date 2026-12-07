# G'MIC Studio for Safelight

Filter browser, parameter stack, templates and batch apply.
Author: **Mc5** · Version **0.6.10** · License GPL-3.0-or-later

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

### 0.6.10
- After Apply stacks the new photo with its source, that Library stack is expanded. A collapsed stack showed only the cover, so the open result looked unselected.

### 0.6.9
- Stack, templates, favorites, filter memory and Keep EXIF are stored with api.settings. The first open copies the old localStorage values. The catalogue cache stays a cache.
- Parameter fields, Keep EXIF and the filter marks use the app's controls. Text sizes follow Larger text. A selected filter uses the selected-row colour.

### 0.6.8
- Settings name the basic value under each field. Output format, preview size and Apply size say when a change makes Apply much slower. There is no reset button.

### 0.6.7
- Opening Studio no longer replaces the filter stack you already saved.
- A failed import in a batch no longer stops the photos that are still waiting.
- Batch uses the filters and values from the moment you start it.
- Text arguments keep their spaces.
- Rename a template in the list. Electron has no prompt window.
- The Terminal command stays `gmic-studio-api`.
- A saved catalogue cannot start `sh`, `exec` or another command that leaves G'MIC. Official filters that are not named `fx_` stay in the list.
- After a save, Studio looks up that file's name. It no longer opens the newest file whose name contains "gmic".
- A photo whose original is missing is skipped, and the batch says so.
- Opening a result reports whether that photo is actually the one in front.

### 0.6.6
- Point fields keep a typed number, including a comma, until Enter or blur.
