# How to use — G'MIC Studio

Textual guide for version **0.6.16**. Id: `com.gmic.studio.api`.  
Needs Safelight **3.2.6+** and the **`gmic`** program. No other extension is required.

---

## What this module does

Studio lets you pick G’MIC filters, preview them, and write the result as a **new photo** in your catalogue. The original stays untouched. You can run a single filter, a **stack** (several filters in sequence), save templates, and batch-process a Library selection.

---

## Install (short)

1. Copy the contents of `module-api/` into Safelight’s plugins folder as `com.gmic.studio.api`.
2. Restart Safelight.
3. Install `gmic` on that machine (`brew install gmic` on Mac, or the package from [gmic.eu](https://gmic.eu)).
4. Open **G'MIC Studio**, click **Find G'MIC** (or **Choose gmic…**), and allow the program once.

Optional: **Image Layers** — only needed for the **To layers** button.

---

## First steps

1. Open a photo in Develop, or select photos in the Library.
2. Switch to the **G'MIC Studio** module.
3. Search or pick a filter in the list on the left.
4. Adjust parameters on the right.
5. **Preview** = smaller/faster sample. **Apply to photo** = full render + import as a new photo.

**■ Stop** cancels a running Preview, Apply, or batch.

**Keep EXIF** (next to Apply) copies camera / lens / exposure / capture date from the source onto the new JPEG/PNG.

---

## Single filter vs stack

### Single filter

1. Search or click a filter in the list.
2. Adjust parameters → **Preview** → **Apply to photo**.

**Important:** picking a filter in the list (including after search) **clears the stack**. You leave stack mode and work with that one filter. To edit a stack step, click that step in the stack on the right — do not pick it again from the filter list.

### Stack (several filters)

The stack is on the right. Filters run top to bottom (max. 8 steps).

1. Choose a filter and set the sliders.
2. **+ Add to empty slot** — current filter + values go into a new slot.
3. Repeat for the next steps.
4. **Preview stack** / **Apply stack** (the button counts enabled steps).

On a step: name = load to edit · ●/○ = on/off · ↑↓ = order · × = remove · **Clear stack** = empty all.

### Templates

Under the stack: save the stack under a name, load it later. The same name overwrites. Pencil = rename.

---

## Several photos at once

**Apply to selection (N)** runs the current filter or stack on every selected Library photo.

- Each photo gets its own result and its own **bake recipe** on that source photo.
- During Apply/batch the source photo is locked: switching in the filmstrip does not write to another photo.
- Filters that need a second layer: select the main photos, last = other layer. That last photo does not get a bake.

---

## Bake history (recipes)

After a successful Apply, Studio stores on the **source photo** which filter or stack you used.

- Open that source photo (Library focus) to see the list.
- A bake result does **not** show that list — only the source does.
- Load a recipe → adjust → Apply again = a new bake beside the previous one.
- Bakins stay in the Library stack with the source; that stack is kept expanded.

---

## Preview vs Apply

| | Preview | Apply / bake |
|---|---|---|
| Size | Scaled down (default long edge 1024) | Full photo (`Apply size` 0) or your limit |
| Depth | 8-bit (fast) | JPEG 8-bit, PNG/TIFF 16-bit |
| Result | Only inside Studio | New catalogue photo |

Filters that depend on edges (cartoon, graphic novel, pencil, …) can look different at full resolution than in the preview. That is expected.

In Preferences → **G'MIC Studio**: output format, quality, file name, preview/apply size, auto-preview delay, auto-stack with source.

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
| Bake files + Library stack | Photos on disk + `.safelight` catalogue | Yes, with that project |
| Templates, favorites, stack UI, prefs, Keep EXIF | `api.settings` on **that** machine | No — per computer |
| Filter catalogue cache | `localStorage` on that machine | No — rebuilt as needed |

On another machine you still need: the plugin, `gmic`, and one-time permission for `api.programs`.

---

## Terminal (optional)

```text
gmic-studio-api status
gmic-studio-api filters [search]
```

---

## Tips

- Preview first, then Apply — especially for heavy filters.
- Save a stack as a template if you reuse it.
- Batch: freeze filter/stack before you start; slider changes mid-batch do not apply.
- After Apply: expand the source’s Library stack to see source + bakins side by side.
