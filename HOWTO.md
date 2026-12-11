# How to use — G'MIC Studio

Textual guide for version **0.6.22**. Id: `com.gmic.studio.api`.  
Needs Safelight **3.2.6+** and the **`gmic`** program. No other extension is required.

---

## What this module does

Studio lets you pick G’MIC filters, preview them, and write the result as a **new photo** in your catalogue. The original stays untouched. You can run a single filter, a **stack** (several filters in sequence), save templates, and batch-process a Library selection.

After **Apply**, Studio (depending on Preferences) typically:

1. Writes a **JPEG, PNG or TIFF** (your Output format setting).
2. Imports it into the project.
3. Puts it in a **Library stack** with the source photo (if auto-stack is on).
4. Adds **import keywords** (if configured).
5. Stores a **bake recipe** on the source photo.
6. **Opens the new bake** in Develop / focuses it in the catalogue (single Apply; batch opens the last result when the whole run finishes).

---

## Not a replacement for Safelight’s own extensions

Studio is an **additional** top-level module with **other capabilities**. It does **not** replace:

- Safelight’s own Develop tools (Basic, Detail, Transform, Crop, masks, Heal, Colour LUT, History, …), or
- Anthony’s live G’MIC panel (edits that stay on the Develop photo).

Those stay non-destructive (or live) on the photo. Studio is for the wide G’MIC catalogue, chaining filters in a stack, templates, batch, and **baking a new file** beside the original. Use both in the same workflow when that fits.

Also not required: Anthony’s G’MIC extension. Optional: **Image Layers** (only for **To layers**).

---

## Install (short)

1. Copy the contents of `module-api/` into Safelight’s plugins folder as `com.gmic.studio.api`.
2. Restart Safelight.
3. Install `gmic` on that machine (`brew install gmic` on Mac, or the package from [gmic.eu](https://gmic.eu)).
4. Open **G'MIC Studio**, click **Find G'MIC** (or **Choose gmic…**), and allow the program once.

---

## First steps

1. Open a photo in Develop, or select photos in the Library.
2. Switch to the **G'MIC Studio** module.
3. Use the chips and search on the left (see below), then pick a filter.
4. Adjust parameters on the right.
5. **Preview** = smaller/faster sample. **Apply to photo** = full render + import as a new photo.

**■ Stop** cancels a running Preview, Apply, or batch.

**Keep EXIF** (checkbox next to Apply, in the module — not in Preferences) copies camera / lens / exposure / capture date from the source onto the new JPEG/PNG when possible. TIFF is left as G’MIC wrote it. Default: on.

---

## Filter list: Favorites, New, categories

Left side of Studio: search box, then chips, then the filter list.

### Special chips (always first)

| Chip | Meaning |
|------|---------|
| **Favorites (N)** | Filters you marked with ★. Click ☆ on a row to add, ★ to remove. Count = how many favorites. |
| **New (N)** | Filters that were not in the catalogue last time you loaded/updated it (after **Update filters** or **↻ Reload catalogue**). New rows can show a coloured left stripe and a **new** mark. **Clear new marks** removes only those marks — not the filters. |
| **All** | Entire catalogue (still filtered by the search box if you typed something). |

### Category chips

The other chips are G’MIC **categories** from the catalogue, for example Deformations, Artistic, Frames, Colors, Contours, plus community / author groups (names such as Joan Rake, Reptorian, …).

- Click one chip → the list shows **only** that category.
- The active chip is highlighted.
- Type in **Search filters…** to narrow the list you currently see (Favorites, New, All, or one category).

Greyed-out filters cannot be driven by Studio; Apply stays disabled for those.

---

## Preferences → G'MIC Studio

Open Safelight **Preferences** and find **G'MIC Studio**. These settings control what Apply produces and how it lands in the Library.

### Output format (JPEG / PNG / TIFF)

| Setting | Values | Effect |
|---------|--------|--------|
| **Output format** | `JPEG (.jpg)` (default), `PNG (.png)`, `TIFF (.tif)` | File type of every Apply / batch result |
| **JPEG quality** | 1–100 (default 100) | Only used when format is JPEG |

- **JPEG** → Apply runs at **8-bit** (faster).
- **PNG** or **TIFF** → Apply runs at **16-bit** when possible (slower on full-size photos, especially with a filter stack).

Preview always stays 8-bit and uses the Preview size setting; it does not write a catalogue file.

### Where the file is saved

| Setting | Default | Meaning |
|---------|---------|---------|
| **Save applied images to** | Same folder as the original | Or a `GMIC` subfolder next to the original, or a top-level `GMIC` folder in the project |
| **GMIC subfolder name** | `GMIC` | Folder name when you use the GMIC subfolder option |
| **Output filename template** | `{name}_gmic_{filter}` | Tokens: `{name}`, `{filter}`, `{stamp}`, `{date}`, `{time}`, `{id}`, `{seq}` |

With **same folder** + the **default** template, Studio uses Safelight `saveBeside` (name like `{name}_gmic…`). Another folder or a custom template uses `importFiles`. Stacking and keywords run after either path.

### Library stack

| Setting | Default | Meaning |
|---------|---------|---------|
| **Auto-stack Apply results with source** | **On** | Each new bake is put in a Safelight **photo stack** with the source. Studio also keeps that stack expanded so source + bakins stay visible. Turn off if you want loose, unstacked results. |

This is the Library stack (Safelight catalogue), not the filter stack on the right of Studio.

### Keywords (not a colour label)

| Setting | Default | Meaning |
|---------|---------|---------|
| **Import keywords** | `gmic, gmic-studio` | Comma- or semicolon-separated **keywords** attached to each imported bake. Clear the field for none. |

These are catalogue **keywords**, not a colour label / star rating. Studio does not set a colour label by itself.

### Preview / Apply size and auto-preview

| Setting | Default | Meaning |
|---------|---------|---------|
| **Preview size (long edge, px)** | 1024 | Long edge for Preview only |
| **Apply size (long edge, px)** | 0 (= full size) | Cap Apply/batch size; `0` = full photo. Smaller (e.g. 2048) makes Apply much faster |
| **Auto-preview delay (seconds)** | 10 | Wait after a change, then preview. `0` = off |

---

## After Apply — what you should see

### Apply to photo (one photo)

1. G’MIC renders at Apply size / bit depth for your output format.
2. File is written (JPEG, PNG or TIFF per Preferences).
3. Photo is imported into the catalogue.
4. **Keywords** from Preferences are applied (if any).
5. If **Auto-stack** is on → result is **stacked with the source**; stack is expanded.
6. A **bake recipe** is stored on the **source** photo (see Bake history).
7. Studio **opens / focuses the new bake** (selects it and tries to open Develop on that new photo — not the source).

### Apply to selection (batch)

1. Same render + import + keywords + stack + bake recipe **per source photo**.
2. During the run, the filmstrip source is **locked** so a mid-batch click cannot attach a result to the wrong photo.
3. Navigation waits until the batch finishes; then Studio opens the **last** successful result.
4. Filter/stack values are frozen at the moment you start the batch.

---

## Single filter vs filter stack

### Single filter

1. Search or click a filter in the list.
2. Adjust parameters → **Preview** → **Apply to photo**.

**Important:** picking a filter in the list (including after search) **clears the filter stack**. You leave stack mode and work with that one filter. To edit a stack step, click that step in the stack on the right — do not pick it again from the filter list.

### Filter stack (several filters)

The filter stack is on the right. Filters run top to bottom (max. 8 steps).

1. Choose a filter and set the sliders.
2. **+ Add to empty slot** — current filter + values go into a new slot.
3. Repeat for the next steps.
4. **Preview stack** / **Apply stack** (the button counts enabled steps).

On a step: name = load to edit · ●/○ = on/off · ↑↓ = order · × = remove · **Clear stack** = empty all.

### Templates

Under the filter stack: save the stack under a name, load it later. The same name overwrites. Pencil = rename.

---

## Several photos at once

**Apply to selection (N)** runs the current filter or stack on every selected Library photo.

- Each photo gets its own result file (jpg/png/tif), keywords, Library stack entry (if enabled), and bake recipe on that source.
- Filters that need a second layer: select the main photos, last = other layer. That last photo is input only and does not get a bake.

---

## Bake history (recipes)

After a successful Apply, Studio stores on the **source photo** which filter or stack you used (project `.safelight/blobs/`).

- Open that source photo (Library focus) to see the list.
- A bake **result** does **not** show that list — only the source does.
- Load a recipe → adjust → Apply again = a new bake beside the previous one.
- Bakins stay in the Library stack with the source when auto-stack is on.

---

## Preview vs Apply

**The preview is a fast sample. The Apply / bake is the real output.** They can (and often do) look different — that is expected, not a bug.

| | Preview | Apply / bake |
|---|---|---|
| Size | Scaled down (default long edge 1024) | Full photo (`Apply size` 0) or your limit |
| Depth | 8-bit (fast) | JPEG → 8-bit; PNG/TIFF → 16-bit |
| File | None | New catalogue photo (jpg / png / tif) |
| Stack / keywords / open | No | Yes (per Preferences / Apply path above) |

Filters that depend on edges or image scale (cartoon, graphic novel, pencil, deformations, …) recalculate at the Apply resolution, so outlines, grain and contrast can change versus the Studio preview. Raise Preview size in Preferences if you want a closer (slower) preview; it still will not be identical to a full-size 16-bit bake.

---

## Grid, View, Zoom

- **Zoom** on the Studio preview (Fit … 8×), mouse wheel, drag when zoomed in.
- **Grid**: guides / rulers.
- **View**: before/after (Full, splits, duplicate, checkered) once a preview exists.

---

## Where data lives

Useful when you open Safelight on **another computer**.

| What | Where | Other PC? |
|---|---|---|
| Bake recipes | Project `.safelight/blobs/` (`gmic-studio.bake-history`) | Yes, with the same project |
| Bake files + Library stacks | Photos on disk + `.safelight` catalogue | Yes, with that project |
| Keywords on bakes | Written into the catalogue on those photos | Yes, with that project |
| Templates, favorites, filter-stack UI, prefs, Keep EXIF | `api.settings` on **that** machine | No — per computer |
| Filter catalogue cache | `localStorage` on that machine | No — rebuilt as needed |

On another machine you still need: the plugin, `gmic`, and one-time permission for `api.programs`. Preference defaults (output format, auto-stack, keywords, …) must be set again on that machine unless you sync Application Support yourself.

---

## Terminal (optional)

```text
gmic-studio-api status
gmic-studio-api filters [search]
```

---

## Tips

- Set **Output format**, **Auto-stack**, and **Import keywords** once in Preferences; every Apply follows them.
- Preview first, then Apply — especially for heavy filters or PNG/TIFF.
- Save a filter stack as a template if you reuse it.
- Batch: freeze filter/stack before you start; slider changes mid-batch do not apply.
- After Apply: expand the source’s Library stack to see source + bakins side by side.
- If the new bake does not open, check that import finished; Studio focuses the new photo when the catalogue id is known.
