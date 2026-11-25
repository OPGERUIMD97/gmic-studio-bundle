# API Proposal: Virtual Versions (Virtual Copies)

**Status:** Proposal for Safelight core  
**Audience:** Safelight maintainers / extension authors  
**Related:** G'MIC Studio, external processors, generative tools  
**Date:** 2026-11-16

---

## Problem

Extensions that produce a new raster from the current Develop photo (CLI filters, AI tools, external helpers) today can only:

1. **Import a brand-new catalogue photo** via `api.library.importFiles`, or  
2. **Download** the result outside the project.

Neither option preserves the relationship to the source photo:

- Ratings, labels, keywords, collections, and stack position are not inherited.
- The user must manually find and open the new file.
- There is no non-destructive “this is a derived look of *that* photo” model.
- Overwriting the original file is correctly forbidden (non-destructive design).

Photographers expect something closer to Lightroom’s **virtual copy** or Capture One’s **variant**: a second edit state that shares the same underlying file but has its own history and parameters.

---

## Goal

Allow an extension to register a **version** of an existing catalogue photo: a virtual copy that:

- Shares the same source file (or stores a derived raster when the pipeline cannot express the effect).
- Has its own edit state / param bag / history.
- Appears in the Library as a sibling of the parent (stack or explicit version list).
- Never mutates the original bytes on disk.

---

## Proposed API

### `api.library.createVersion(options) → Promise<CatalogPhoto>`

```ts
interface CreateVersionOptions {
  /** Catalogue id of the photo this version is derived from. */
  parentId: string;

  /**
   * How the version gets its pixels:
   * - "edit-state" (default): share the parent’s source file; start from a copy of
   *   the parent’s current EditState (or empty if `resetEdits`).
   * - "raster": store `file` as a derived master for this version only (e.g. G'MIC
   *   output). The parent’s original file is untouched.
   */
  mode?: "edit-state" | "raster";

  /**
   * Required when mode === "raster". PNG/TIFF/JPEG bytes for the version’s
   * private master. Written under the project’s .safelight/ (or equivalent),
   * never beside the user’s original.
   */
  file?: File | Blob;

  /** Optional display name suffix, e.g. "G'MIC Dream Smooth". */
  label?: string;

  /** If true, start with an empty edit state instead of cloning the parent’s. */
  resetEdits?: boolean;

  /** Keywords to merge onto the new catalogue record. */
  keywords?: string[];

  /**
   * If true (default), select the new version and open it in Develop when the
   * call completes.
   */
  open?: boolean;
}

// Returns the new CatalogPhoto record (with a distinct id).
```

### Behaviour

| Aspect | Behaviour |
|--------|-----------|
| **Source file** | `edit-state`: same path/handle as parent. `raster`: private derived file owned by the project. |
| **Edit state** | Cloned from parent unless `resetEdits`. Independent undo history from then on. |
| **Catalogue** | New `CatalogPhoto` with `parentId` (or `versionOf`) set. Inherits rating/label/flag unless the implementation chooses otherwise; keywords merged. |
| **Stacking** | Prefer grouping under the parent in the grid (stack). Exact UX is core’s choice. |
| **Delete** | Deleting a version removes only that version’s edit state and, if `mode: "raster"`, its private master. Parent unchanged. |
| **Export** | Exports the version’s own render path (its master + its edits). |
| **Permissions** | Same project sandbox as `importFiles`. No path outside the open project. |

### Optional companion helpers

```ts
/** List versions of a photo (including the parent as the root, if desired). */
api.library.listVersions(photoId: string): Promise<CatalogPhoto[]>;

/** True if this photo is a version of another. */
api.library.isVersion(photoId: string): boolean;

/** Parent id, or null. */
api.library.getParentId(photoId: string): string | null;
```

---

## Example: G'MIC Studio

```js
// After the bridge returns a processed PNG blob:
const version = await api.library.createVersion({
  parentId: currentPhotoId,
  mode: "raster",
  file: processedBlob,
  label: "G'MIC · Dream Smooth",
  resetEdits: true,          // start clean on the new raster
  keywords: ["gmic"],
  open: true,
});
```

For a pure param-bag effect (no external raster), an extension would use `mode: "edit-state"` and then write its stage params onto the new photo’s bag.

---

## Why not only `importFiles`?

`importFiles` is correct for **new** assets (tethered capture, downloads). Versions are **derived views of an existing asset**. Mixing them loses provenance, stacking, and user mental model.

---

## Why not overwrite the Develop source?

- Breaks non-destructive guarantee.
- RAW/originals must remain bit-identical for archival and re-edit.
- Multiple looks of one capture require multiple edit states, not multiple overwrites.

---

## Compatibility

- **minAppVersion:** to be set when the API ships (e.g. 3.3.0).
- Extensions can feature-detect:

  ```js
  if (typeof api.library.createVersion === "function") {
    await api.library.createVersion({ ... });
  } else {
    await api.library.importFiles([file], { keywords: ["gmic"] });
  }
  ```

---

## Implementation notes (for core)

1. Persist `parentId` / version index in the catalogue record.  
2. For `mode: "raster"`, store the blob under `.safelight/versions/<photoId>/…` (or similar) and point the version’s source handle there.  
3. Grid: stack versions under the parent; badge or corner mark optional.  
4. History panel: show version label when switching.  
5. Keep `importFiles` unchanged for true new files.

---

## Summary

| Today | Proposed |
|-------|----------|
| External result → new unrelated photo | External result → **version** of the current photo |
| No shared provenance | Explicit `parentId` |
| User hunts for the import | Optional auto-open of the new version |
| Originals never touched | Still never touched |

This gives G'MIC Studio (and any similar extension) a clean, non-destructive “Apply as version” path that matches how photographers already think about variants.
