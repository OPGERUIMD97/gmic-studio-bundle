# G'MIC Studio for Safelight

Filter browser, parameter stack, templates, batch apply and per-photo bake recipes.
Author: **Mc5** · Version **0.6.22** · License GPL-3.0-or-later

![G'MIC Studio](docs/screenshots/gmic-studio.jpg)

Filter stack example — four Page Curls + Frame [Blur]:

![G'MIC Studio stack](docs/screenshots/gmic-studio-stack.jpg)

The extension lives in `module-api/`. Its id is `com.gmic.studio.api`.
It runs the `gmic` program through Safelight `api.programs`. Needs Safelight 3.2.6 or newer.

**No other extension is required.** Image Layers is optional (only for **To layers**).

## Not a replacement for Safelight’s own tools

Studio is an **extra module** with **other possibilities** — it is **not** a substitute for Safelight’s built-in Develop extensions (Basic, Detail, Transform, Crop, masks, Heal, Colour LUT, History, …) or for Anthony’s live G’MIC panel.

- Use Safelight’s own panels when you want non-destructive edits on the photo.
- Use Studio when you want the large G’MIC filter catalogue, a filter stack, templates, batch bake, and a **new raster file** next to the original (optional Library stack + keywords + bake recipe).

Both can live side by side in the same workflow.

## Preview vs Apply output

The Studio preview is **not** guaranteed to match the baked file pixel-for-pixel.

- Preview uses a smaller long edge (default **1024**) and **8-bit**.
- Apply uses full size (or your Apply-size limit) and **8-bit JPEG** or **16-bit PNG/TIFF**.

Filters that depend on edges or scale (cartoon, graphic novel, pencil, …) often look different at full resolution. That is expected. Details: **[HOWTO.md](HOWTO.md)#preview-vs-apply**.

## How to use

Full English guide: **[HOWTO.md](HOWTO.md)** — role vs Safelight tools; Favorites / New / categories; Preferences (JPEG/PNG/TIFF, auto-stack, import keywords); preview vs Apply; Apply opens the new bake; filter stack vs Library stack; batch; bake history; what travels to another computer.

## Install

**Extensions store (preferred):** once the registry index has refreshed, find **G'MIC Studio** under Modules / Looks / Detail and install from the release zip.

**Manual:** download `gmic-studio-*.zip` from [Releases](https://github.com/OPGERUIMD97/gmic-studio-bundle/releases), or copy `module-api/` into Safelight's plugins folder as `com.gmic.studio.api` (folder name must match the id). Restart Safelight.

1. Open a photo in Develop, or select photos in the Library.
2. Open the **G'MIC Studio** module.
3. Click **Find G'MIC** (or **Choose gmic…**) and allow the program when Safelight asks.
4. Pick a filter (use **Favorites**, **New**, **All**, or a category chip; or search), adjust it, then **Preview** or **Apply**.

**Apply** writes a new photo and leaves the original alone. Picking a filter from the list clears the stack (single-filter mode). **To layers** sends the result into Image Layers when that extension is installed.

### Filter list: Favorites, New, categories

Above the filter list:

- **Favorites (N)** — filters you starred (☆ / ★ in the list). Always first.
- **New (N)** — filters that appeared since the last catalogue update/reload. Left stripe + **new** mark. **Clear new marks** drops only the marks.
- **All** — whole catalogue.
- **Category chips** — G’MIC groups (Deformations, Artistic, Frames, …) and community author groups. One chip at a time; the list below shows only that group. Search further narrows the visible list.

Optionally choose **Update filters**, then **Reload catalogue**, to pick up community filters (`gmic update` needs internet once).

## Where data lives

| Data | Location | Other computer? |
|------|----------|-----------------|
| Bake recipes | Project `.safelight/blobs/` (`gmic-studio.bake-history`) | Yes, with the same project |
| Bake files + Library stack | Photo files + project catalogue | Yes, with that project |
| Templates, favorites, stack UI, prefs, Keep EXIF | `api.settings` on that machine | No — per machine |
| Filter catalogue cache | `localStorage` on that machine | No — rebuilt as needed |

Preferences shows this extension as **G'MIC Studio**.

## See also

- **[HOWTO.md](HOWTO.md)** — how to use (English)
- `REQUIREMENTS.md` — Safelight and the `gmic` binary
- `module-api/README.md` — UI details (chips, zoom, stack)
- `docs/experiment-lab-adapter-contract.md` — Experiment Lab adapters

## Changelog

### 0.6.22
- Root safelight.json and a Store install zip so the Extensions catalogue can list and install Studio.

### 0.6.21
- Stack screenshot (four Page Curls + Frame) in docs / README.

### 0.6.20
- Public GitHub release; screenshot in README / docs.

### 0.6.19
- README calls out that Studio preview can differ from the baked Apply output (size / bit depth).

### 0.6.18
- README + HOWTO: Studio is an add-on module (not a replacement for Safelight’s own extensions); Favorites, New and category chips documented.

### 0.6.17
- HOWTO.md documents Output format (JPEG/PNG/TIFF), auto-stack, import keywords, open-after-Apply, and the full Preferences set.

### 0.6.16
- HOWTO.md rewritten in English; README points to it as the how-to guide.

### 0.6.15
- Picking a filter from the list clears the stack, so search → click leaves stack mode and runs that single filter.
- HOWTO.md — textual how-to.

### 0.6.14
- Apply/batch freezes the source photo at start; while busy, filmstrip selection snaps back so a mid-bake switch cannot attach the result (and bake recipe) to another photo.

### 0.6.13
- Bake history follows the **focused Library photo**, not a leftover Develop photo id (that made one source's recipes appear on every other photo).

### 0.6.12
- Bake recipes are **per photo** (like Watermark): open the source to see them; a bake result does not show the source's list. Switching photos clears the panel before loading.

### 0.6.11
- **Bake history** on the source photo: each Apply stores the filter stack (or single filter) used. Load it again, adjust, Apply for a new bake. Bakins stay in the Library stack with the source; that stack is kept expanded.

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
