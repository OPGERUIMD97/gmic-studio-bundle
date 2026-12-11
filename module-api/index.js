/**
 * G'MIC Studio — Safelight top-level module  v0.6.22
 *
 * Runs gmic via api.programs (Safelight ≥3.2.6).
 * Favorites, filter memory, stack, templates, prefs and Keep EXIF live in
 * api.settings. The first open copies the old localStorage values across.
 *
 * Workflow:
 * 1. Open a photo in Develop / select in Library
 * 2. Switch to the G'MIC Studio module
 * 3. Find / choose gmic once (permissions.programs)
 * 4. Pick a filter, Preview / Apply
 *
 * v0.6.22: Root safelight.json + Store release zip so the Extensions catalogue
 *          can name and install Studio.
 * v0.6.21: Stack screenshot in docs.
 * v0.6.20: Public release; screenshot in docs/README.
 * v0.6.19: README/HOWTO: preview can differ from Apply output (size / bit depth).
 * v0.6.18: Docs: add-on module (not a Safelight-tools replacement); Favorites/New/categories.
 * v0.6.17: HOWTO covers output format, auto-stack, keywords, open-after-Apply.
 * v0.6.16: HOWTO.md in English; README links it as the how-to guide.
 * v0.6.15: Picking a filter from the list clears the stack (leave stack mode
 *          for a single filter after search/click).
 * v0.6.14: Freeze Apply/batch source photoId at start; while busy, filmstrip
 *          selection snaps back so a mid-bake switch cannot attach the result
 *          (and bake recipe) to another photo.
 * v0.6.13: Bake history follows Library active/selection, not a stale Develop
 *          photoId — that made photo A's recipes look glued to B–Z.
 * v0.6.12: Bake history is strictly per photo (like Watermark): only the open
 *          photo's own recipes show. Switching photos clears the list first.
 * v0.6.11: Bake history on the source photo (reload stack/settings, bake again).
 *          Keep the Library stack expanded when a source has several bakins.
 * v0.6.1-api: Send the result back to Image Layers (safelight-image-layers.inbox).
 * v0.6.0-api: First api.programs backend (no HTTP bridge).
 * v0.5.1: Stack rail on the right; Add fills empty slot (no overwrite); same-name templates replace.
 * v0.5.0: Filter stack (chain Preview/Apply) + save/load as G'MIC templates.
 * v0.4.8: Hide G'MIC-Qt baked-in Preview Type/Split chrome (Studio has View/Grid).
 * v0.4.7: Auto-stack Apply results with source via catalog setStack (Library photo stacks).
 * v0.4.6: openImportedPhoto uses catalog store selectAll/setActivePhoto (virtual-copies pattern).
 * v0.4.5: After Apply/saveBeside, resolve + open the NEW photo in Develop (not the source).
 * v0.4.4: importResults uses Output format (was hardcoding .png after JPEG bridge).
 * v0.4.3: Apply respects Output format (JPEG→8-bit .jpg; PNG/TIFF stay 16-bit).
 * v0.4.2: buildArgs pads point/hidden to arity (fixes Stereographic ${1-12} short args).
 * v0.4.1: Stereographic Lab adapter + editable import keywords in Settings.
 * v0.4.0: Experiment Lab foundation — adapter contract + Poincaré Disk adapter,
 * grid/random job builder, contact-sheet Lab UI (no filter rewrite).
 * v0.3.x: 16-bit Apply, multi-output, before/after View + wipe slider.
 * v0.2.x: points, zoom, favorites, Other Layer, bridge token.
 */

import {
  adapterForFilter,
  listAdapters,
  buildGridJobs,
  buildRandomJobs,
  estimateGridCount,
  resolveLimits,
} from "./lab/index.js";
import { createProgramsBackend } from "./programs-backend.js";
import { createPersist } from "./persist.js";
import { createStack } from "./stack.js";
import { createTheme } from "./theme.js";
import { createBakeHistory } from "./bake-history.js";

export function activate(api) {
  const React = api.react;
  const { useState, useEffect, useMemo, useRef } = React;

  function DraftNumber({ value, min, max, step, onChange, style, onFocus }) {
    const [text, setText] = useState(null);
    const NumberInput = api.ui && api.ui.NumberInput;
    if (NumberInput) {
      return React.createElement(NumberInput, {
        value: Number(value),
        min: min,
        max: max,
        step: step,
        onChange: onChange,
        onFocus: onFocus,
        width: style && style.width ? (typeof style.width === "number" ? style.width + "px" : style.width) : undefined,
        style: style,
      });
    }
    const shown = text == null ? String(value) : text;
    function commit(raw) {
      const cleaned = String(raw).trim().replace(",", ".");
      if (cleaned === "" || cleaned === "-" || cleaned === "." || cleaned === "-.") {
        setText(null);
        return;
      }
      let n = Number(cleaned);
      if (!Number.isFinite(n)) { setText(null); return; }
      if (typeof min === "number") n = Math.max(min, n);
      if (typeof max === "number") n = Math.min(max, n);
      if (typeof step === "number" && step > 0) {
        const base = typeof min === "number" ? min : 0;
        const decimals = (String(step).split(".")[1] || "").length;
        n = Number((Math.round((n - base) / step) * step + base).toFixed(decimals));
        if (typeof min === "number") n = Math.max(min, n);
        if (typeof max === "number") n = Math.min(max, n);
      }
      setText(null);
      if (n !== Number(value)) onChange(n);
    }
    return React.createElement("input", {
      type: "text", inputMode: "decimal", autoComplete: "off", spellCheck: false,
      style, value: shown,
      onFocus: (e) => { setText(String(value)); if (onFocus) onFocus(e); },
      onChange: (e) => setText(e.target.value),
      onBlur: (e) => commit(e.target.value),
      onKeyDown: (e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") { setText(null); e.currentTarget.blur(); }
      },
    });
  }

  const persist = createPersist(api);
  const stackApi = createStack(persist);
  const bakeHistory = createBakeHistory(api);
  const FAVORITES_CAT = "Favorites";
  const NEW_CAT = "New";
  const GRID_PX_MIN = 8;
  const GRID_PX_MAX = 80;
  const GRID_PX_DEFAULT = 32;
  const STACK_MAX_STEPS = stackApi.STACK_MAX_STEPS;
  // Image Layers contract: PNG at about a 2048 long edge, shared via api.variables.
  const LAYERS_INBOX = "safelight-image-layers.inbox";
  const LAYERS_OFFER = "safelight-image-layers.offer";
  const LAYERS_ALIVE = "safelight-image-layers.alive";
  const LAYER_LONG_EDGE = 2048;

  // G'MIC-Qt style before/after preview layouts.
  const PREVIEW_MODES = [
    { id: "full", label: "Full" },
    { id: "fwd-h", label: "Forward Horizontal" },
    { id: "fwd-v", label: "Forward Vertical" },
    { id: "bwd-h", label: "Backward Horizontal" },
    { id: "bwd-v", label: "Backward Vertical" },
    { id: "dup-top", label: "Duplicate Top" },
    { id: "dup-left", label: "Duplicate Left" },
    { id: "dup-bottom", label: "Duplicate Bottom" },
    { id: "dup-right", label: "Duplicate Right" },
    { id: "dup-h", label: "Duplicate Horizontal" },
    { id: "dup-v", label: "Duplicate Vertical" },
    { id: "check", label: "Checkered" },
    { id: "check-inv", label: "Checkered Inverse" },
  ];

  function loadPreviewMode() {
    return persist.loadPreviewMode(PREVIEW_MODES);
  }

  function savePreviewMode(id) {
    persist.savePreviewMode(id);
  }

  /** CSS clip-path for split compare. `pct` = wipe position 0–100 (G'MIC-Qt style). */
  function splitClip(mode, layer, pct) {
    // layer: "before" | "after"
    var p = Math.max(0, Math.min(100, Number(pct)));
    if (!Number.isFinite(p)) p = 50;
    var q = 100 - p;
    if (mode === "fwd-h") {
      return layer === "before" ? "inset(0 " + q + "% 0 0)" : "inset(0 0 0 " + p + "%)";
    }
    if (mode === "bwd-h") {
      return layer === "before" ? "inset(0 0 0 " + p + "%)" : "inset(0 " + q + "% 0 0)";
    }
    if (mode === "fwd-v") {
      return layer === "before" ? "inset(0 0 " + q + "% 0)" : "inset(" + p + "% 0 0 0)";
    }
    if (mode === "bwd-v") {
      return layer === "before" ? "inset(" + p + "% 0 0 0)" : "inset(0 0 " + q + "% 0)";
    }
    return null;
  }

  function isSplitMode(mode) {
    return mode === "fwd-h" || mode === "fwd-v" || mode === "bwd-h" || mode === "bwd-v";
  }

  function splitAxis(mode) {
    return mode === "fwd-v" || mode === "bwd-v" ? "v" : "h";
  }

  function isDupMode(mode) {
    return String(mode || "").indexOf("dup-") === 0;
  }

  function isCheckMode(mode) {
    return mode === "check" || mode === "check-inv";
  }

  function checkerMask(mode, cellPx) {
    var c = Math.max(8, cellPx || 32);
    // White = show after; transparent = reveal before underneath.
    // Origin at image center (50%/50%), same as the preview grid.
    var whiteFirst = mode !== "check-inv";
    return (
      "repeating-conic-gradient(" +
      (whiteFirst ? "#000 0% 25%, transparent 0% 50%" : "transparent 0% 25%, #000 0% 50%") +
      ") 50% 50% / " + c + "px " + c + "px"
    );
  }

  /**
   * Preview grid / rulers: lines through the middle of each cell, pattern
   * centered on the image so (50%, 50%) always lands on a grid intersection
   * (G'MIC point space: 50,50 = optical / image center).
   */
  function centerOriginGridStyle(gridSizePx) {
    var n = Math.max(GRID_PX_MIN, Number(gridSizePx) || GRID_PX_DEFAULT);
    var line = function (axis, color) {
      return (
        "linear-gradient(to " + axis + ", " +
        "transparent calc(50% - 0.5px), " +
        color + " calc(50% - 0.5px), " +
        color + " calc(50% + 0.5px), " +
        "transparent calc(50% + 0.5px))"
      );
    };
    return {
      backgroundImage: [
        line("right", "rgba(255,255,255,0.22)"),
        line("bottom", "rgba(255,255,255,0.22)"),
        line("right", "rgba(0,0,0,0.3)"),
        line("bottom", "rgba(0,0,0,0.3)"),
      ].join(","),
      backgroundSize: n + "px " + n + "px",
      backgroundPosition: "50% 50%",
    };
  }

  function centerOriginRulerStyle(axis, gridSizePx) {
    var n = Math.max(GRID_PX_MIN, Number(gridSizePx) || GRID_PX_DEFAULT);
    var to = axis === "x" ? "right" : "bottom";
    return {
      backgroundImage:
        "linear-gradient(to " + to + ", " +
        "transparent calc(50% - 0.5px), " +
        "rgba(255,255,255,0.55) calc(50% - 0.5px), " +
        "rgba(255,255,255,0.55) calc(50% + 0.5px), " +
        "transparent calc(50% + 0.5px)), rgba(0,0,0,0.35)",
      backgroundSize: axis === "x" ? n + "px 100%" : "100% " + n + "px",
      backgroundPosition: "50% 50%",
    };
  }

  function loadGridPrefs() { return persist.loadGridPrefs(); }
  function saveGridPrefs(prefs) { persist.saveGridPrefs(prefs); }
  function loadLayerPrefs() { return persist.loadLayerPrefs(); }
  function saveLayerPrefs(front, back) { persist.saveLayerPrefs(front, back); }
  function loadFavorites() { return persist.loadFavorites(); }
  function saveFavorites(ids) { persist.saveFavorites(ids); }
  function loadKnownFilterIds() { return persist.loadKnownFilterIds(); }
  function saveKnownFilterIds(ids) { persist.saveKnownFilterIds(ids); }
  function loadNewFilterIds() { return persist.loadNewFilterIds(); }
  function saveNewFilterIds(ids) { persist.saveNewFilterIds(ids); }

  /**
   * After a catalogue load: first snapshot seeds "known" (nothing marked new).
   * Later loads mark ids that were not in known as New (chip + badge), shared
   * across bridge/api. Returns the active new-id list.
   */
  function noteCatalogueFilters(filters) {
    var current = [];
    var currentSet = Object.create(null);
    (Array.isArray(filters) ? filters : []).forEach(function (f) {
      if (!f || f.id == null) return;
      var id = String(f.id);
      if (!id || currentSet[id]) return;
      currentSet[id] = true;
      current.push(id);
    });
    var known = loadKnownFilterIds();
    if (!known.length) {
      saveKnownFilterIds(current);
      var kept = loadNewFilterIds().filter(function (id) { return currentSet[id]; });
      saveNewFilterIds(kept);
      return kept;
    }
    var knownSet = Object.create(null);
    known.forEach(function (id) { knownSet[id] = true; });
    var added = current.filter(function (id) { return !knownSet[id]; });
    var prevNew = loadNewFilterIds().filter(function (id) { return currentSet[id]; });
    var merged = [];
    var seen = Object.create(null);
    added.concat(prevNew).forEach(function (id) {
      if (seen[id]) return;
      seen[id] = true;
      merged.push(id);
    });
    saveNewFilterIds(merged);
    saveKnownFilterIds(current);
    return merged;
  }

  function clearNewFilterMarks() {
    saveNewFilterIds([]);
    return [];
  }

  function cloneValues(values) {
    try {
      return JSON.parse(JSON.stringify(values || {}));
    } catch (e) {
      return Object.assign({}, values || {});
    }
  }
  function newStackSlotId() { return stackApi.newStackSlotId(); }
  function normalizeStackStep(raw) { return stackApi.normalizeStackStep(raw); }
  function loadFilterStack() { return stackApi.loadFilterStack(); }
  function saveFilterStack(steps) { stackApi.saveFilterStack(steps); }
  function loadStackTemplates() { return stackApi.loadStackTemplates(); }
  function saveStackTemplates(list) { stackApi.saveStackTemplates(list); }
  function resolveStackFilter(step, filters) { return stackApi.resolveStackFilter(step, filters); }
  function enabledStackSteps(steps) { return stackApi.enabledStackSteps(steps); }
  function stackFilterLabel(steps) { return stackApi.stackFilterLabel(steps); }

  /** Pixel size that fits natW×natH inside the stage (may upscale small thumbs). */
  function computeFitSize(natW, natH, stageW, stageH) {
    var sw = Math.max(1, stageW || 1);
    var sh = Math.max(1, stageH || 1);
    if (!(natW > 0) || !(natH > 0)) return { w: sw, h: sh };
    var s = Math.min(sw / natW, sh / natH);
    return {
      w: Math.max(1, Math.round(natW * s)),
      h: Math.max(1, Math.round(natH * s)),
    };
  }

  api.registerSettings({
    title: "G'MIC Studio",
    fields: [
      {
        key: "outputFormat",
        label: "Output format",
        type: "select",
        default: "jpg",
        options: [
          { value: "jpg", label: "JPEG (.jpg)" },
          { value: "png", label: "PNG (.png)" },
          { value: "tif", label: "TIFF (.tif)" },
        ],
        description:
          "JPEG is always 8-bit. PNG and TIFF Apply use 16-bit when possible.",
        hint:
          "Basic setting is JPEG. That keeps Apply at 8-bit. PNG and TIFF run Apply at 16-bit and are much slower on a full-size photo, especially with a stack of filters. There is no reset button: choose JPEG to go back.",
      },
      {
        key: "outputQuality",
        label: "JPEG quality (1–100)",
        type: "number",
        default: 100,
        min: 1,
        max: 100,
        step: 1,
        description: "Only used when Output format is JPEG.",
        hint: "Only used when Output format is JPEG. Basic setting is 100.",
      },
      {
        key: "outputNameTemplate",
        label: "Output filename template",
        type: "string",
        default: "{name}_gmic_{filter}",
        description:
          "Tokens: {name}, {filter}, {stamp}, {date}, {time}, {id}, {seq}. " +
          "Default + “same folder” → saveBeside (`{name}_gmic`). Custom → importFiles.",
        hint:
          "Basic setting is {name}_gmic_{filter}. Tokens: {name}, {filter}, {stamp}, {date}, {time}, {id}, {seq}.",
      },
      {
        key: "outputLocation",
        label: "Save applied images to",
        type: "select",
        default: "same",
        options: [
          { value: "same", label: "Same folder as the original" },
          { value: "gmic", label: "GMIC subfolder next to the original" },
          { value: "gmic-root", label: "Top-level GMIC folder in the project" },
        ],
        description:
          "Same folder and the default template use saveBeside. Another folder or a custom name uses importFiles. Stacking either way.",
        hint: "Basic setting is the same folder as the original.",
      },
      {
        key: "outputSubfolderName",
        label: "GMIC subfolder name",
        type: "string",
        default: "GMIC",
        description: "Folder name when Save applied images to is the GMIC subfolder.",
        hint: "Basic setting is GMIC. Used when Save applied images to is the GMIC subfolder.",
      },
      {
        key: "importKeywords",
        label: "Import keywords",
        type: "string",
        default: "gmic, gmic-studio",
        description:
          "Comma-separated keywords on Apply. Leave empty for none.",
        hint: "Basic setting is gmic, gmic-studio. Comma-separated. Leave empty for none.",
      },
      {
        key: "autoStackResults",
        label: "Auto-stack Apply results with source",
        type: "boolean",
        default: true,
        description: "Put each Apply result in a stack with the source photo.",
        hint: "Basic setting is on. Each Apply result is stacked with the source photo.",
      },
      {
        key: "previewMaxEdge",
        label: "Preview size (long edge, px)",
        type: "number",
        default: 1024,
        min: 256,
        max: 4096,
        step: 64,
        description: "Long edge used for Preview.",
        hint:
          "Basic setting is 1024. A larger preview takes longer to build. This does not change Apply. There is no reset button: type 1024 to go back.",
      },
      {
        key: "applyMaxEdge",
        label: "Apply size (long edge, px, 0 = full size)",
        type: "number",
        default: 0,
        min: 0,
        max: 8192,
        step: 64,
        description: "Long edge for Apply and batch. 0 keeps the full size.",
        hint:
          "Basic setting is 0, the full photo. A smaller long edge, such as 2048, makes Apply to photo and Apply to selection much faster. This does not change Preview. There is no reset button: type 0 for the full photo again.",
      },
      {
        key: "autoPreviewDelaySec",
        label: "Auto-preview delay (seconds, 0 = off)",
        type: "number",
        default: 10,
        min: 0,
        max: 120,
        step: 1,
        description: "Wait this long after a change, then preview. 0 turns auto-preview off.",
        hint: "Basic setting is 10 seconds. 0 turns auto-preview off. There is no reset button: type 10 to go back.",
      },
    ],
  });

  function setting(key, fallback) {
    try {
      var host = api.settings.get(key);
      if (host !== undefined && host !== null) return host;
    } catch (e) { /* ignore */ }
    return fallback;
  }

  function maxEdge(kind) {
    var n = Number(setting(kind === "preview" ? "previewMaxEdge" : "applyMaxEdge", kind === "preview" ? 1024 : 0));
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  function outputConfig() {
    var fmt = String(setting("outputFormat", "jpg")).toLowerCase();
    if (fmt === "jpeg") fmt = "jpg";
    if (fmt === "tiff") fmt = "tif";
    if (fmt !== "jpg" && fmt !== "png" && fmt !== "tif") fmt = "jpg";
    var q = Number(setting("outputQuality", 100));
    if (!Number.isFinite(q)) q = 100;
    q = Math.max(1, Math.min(100, Math.round(q)));
    var mime =
      fmt === "png" ? "image/png" : fmt === "tif" ? "image/tiff" : "image/jpeg";
    return { ext: fmt, quality: q, mime: mime };
  }

  /**
   * Apply/batch bit depth from Output format.
   * JPEG cannot store 16-bit → 8. PNG/TIFF → 16 for cleaner Apply.
   */
  function applyBitDepth() {
    return outputConfig().ext === "jpg" ? 8 : 16;
  }

  /** Comma/semicolon-separated keywords from Settings → unique non-empty strings. */
  function parseImportKeywords(raw) {
    var text = raw == null ? "" : String(raw);
    var seen = Object.create(null);
    var out = [];
    text.split(/[,;]+/).forEach(function (part) {
      var k = String(part || "").trim();
      if (!k) return;
      var id = k.toLowerCase();
      if (seen[id]) return;
      seen[id] = true;
      out.push(k);
    });
    return out;
  }

  /**
   * Attach Import keywords to catalogue photos (needed after saveBeside,
   * which has no keywords option — importFiles already tags at import time).
   */
  async function applyImportKeywordsToPhotos(photoIds) {
    var kw = parseImportKeywords(setting("importKeywords", "gmic, gmic-studio"));
    if (!kw.length) return { ok: false, reason: "empty" };
    var ids = (photoIds || []).map(function (id) { return String(id); }).filter(Boolean);
    if (!ids.length) return { ok: false, reason: "no-ids" };

    var addFn = null;
    try {
      var store = getCatalogStoreState();
      if (store && typeof store.addKeywords === "function") addFn = store.addKeywords.bind(store);
    } catch (e) { /* ignore */ }
    if (!addFn && api.catalog && typeof api.catalog.addKeywords === "function") {
      addFn = api.catalog.addKeywords.bind(api.catalog);
    }
    if (!addFn) {
      console.warn("[gmic-studio-api] addKeywords unavailable — keywords not applied:", kw);
      return { ok: false, reason: "no-api" };
    }
    try {
      await addFn(ids, kw);
      console.log("[gmic-studio-api] keywords →", kw, "on", ids.length, "photo(s)");
      return { ok: true, keywords: kw, ids: ids };
    } catch (e) {
      console.warn("[gmic-studio-api] addKeywords failed", e);
      return { ok: false, reason: "error", error: e };
    }
  }

  function loadFilterMemory() { return persist.loadFilterMemory(); }
  function saveFilterMemory(filterId, values, category) {
    persist.saveFilterMemory(filterId, values, category);
  }

  function valuesFor(filter) {
    var base = defaultsFor(filter);
    if (!filter) return base;
    var mem = loadFilterMemory();
    var saved = mem.byId && mem.byId[filter.id];
    if (saved && saved.values && typeof saved.values === "object") {
      return Object.assign({}, base, saved.values);
    }
    return base;
  }

  // Programs backend is created after buildArgs/outputConfig exist.
  var programsBackend = null;

  function clamp(n, lo, hi) {
    if (Number.isFinite(lo) && n < lo) return lo;
    if (Number.isFinite(hi) && n > hi) return hi;
    return n;
  }

  /**
   * Expand a multi-value param (point / hidden value(a,b) / color) to exactly `need`
   * comma-separated numbers. Short values (e.g. hidden "50" with arity 2) used to
   * drop an argument and break filters like fx_project_stereographic (${1-12}).
   */
  function expandArityValue(v, fallback, need, asByte) {
    var nNeed = need > 0 ? need : 1;
    var defParts = String(fallback != null ? fallback : "0").split(",");
    var parts = String(v != null ? v : fallback != null ? fallback : "0")
      .split(",")
      .map(function (s) {
        var x = Number(String(s).trim());
        return Number.isFinite(x) ? x : NaN;
      });
    var out = [];
    for (var i = 0; i < nNeed; i++) {
      var x = parts[i];
      if (!Number.isFinite(x)) {
        var d = Number(String(defParts[i] != null ? defParts[i] : defParts[defParts.length - 1] || "0").trim());
        x = Number.isFinite(d) ? d : 0;
      }
      if (asByte) x = Math.max(0, Math.min(255, Math.round(x)));
      out.push(x);
    }
    return out.join(",");
  }

  /**
   * Arguments in G'MIC command order. Every parameter with arity > 0 is included
   * (also hidden button/value parameters), so positions never shift.
   */
  function buildArgs(filter, values) {
    if (!filter) return [];
    values = values || {};
    // Stereographic stores previous Center in hidden p_10. Without G'MIC-Qt status
    // feedback, keep it equal to Center so arity stays 2 and radius does not drift.
    if (filter.command === "fx_project_stereographic" && values.center_3 != null) {
      values = Object.assign({}, values, { p_10: values.center_3 });
    }
    return (filter.params || [])
      .filter(function (p) { return p.arity > 0; })
      .map(function (p) {
        var v = values[p.key] != null ? values[p.key] : p.default;
        switch (p.type) {
          case "bool":
            return v ? 1 : 0;
          case "choice":
            return Math.max(0, Math.round(Number(v) || 0));
          case "int":
            return Math.round(clamp(Number(v) || 0, p.min, p.max));
          case "float": {
            var n = Number(v);
            if (!Number.isFinite(n)) n = Number(p.default) || 0;
            return +clamp(n, p.min, p.max).toFixed(4);
          }
          case "color": {
            // Pad/trim to the filter's channel arity (RGB=3 or RGBA=4).
            // Stale remembered "0,0,0" must not drop a required alpha and shift later args.
            var colorNeed = p.arity > 0 ? p.arity : 3;
            return expandArityValue(v, p.default || "0,0,0", colorNeed, true);
          }
          case "point":
            return expandArityValue(v, p.default || "50,50", p.arity > 0 ? p.arity : 2, false);
          case "hidden":
            return expandArityValue(v, p.default != null ? p.default : "0", p.arity > 0 ? p.arity : 1, false);
          default:
            return String(v == null ? "" : v);
        }
      });
  }

  function commandPreview(filter, values) {
    if (!filter) return "";
    var args = buildArgs(filter, values).map(function (a) {
      return typeof a === "string" && !/^-?[\d.,e+-]+$/i.test(a) ? '"' + a + '"' : String(a);
    });
    return filter.command + (args.length ? " " + args.join(",") : "");
  }

  try {
    programsBackend = createProgramsBackend(api, {
      buildArgs: buildArgs,
      outputConfig: outputConfig,
    });
  } catch (err) {
    console.error("[gmic-studio-api] programs backend failed", err);
    programsBackend = null;
  }

  async function checkBridge() {
    if (!programsBackend) {
      return { ok: false, error: "api.programs unavailable (needs Safelight ≥3.2.6)", needsSetup: true };
    }
    return programsBackend.health();
  }

  async function loadFilters(force) {
    if (!programsBackend) {
      return { filters: [], source: "error", count: 0, warning: "api.programs unavailable" };
    }
    return programsBackend.loadFilters(!!force);
  }

  async function processBlobWithCommand(inputBlob, filter, values, signal, inputBlob2, opts) {
    if (!programsBackend) throw new Error("api.programs unavailable");
    return programsBackend.processBlobWithCommand(inputBlob, filter, values, signal, inputBlob2, opts);
  }


  function safeName(s) {
    return String(s || "gmic")
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "_")
      .replace(/[^\w.\-\[\]()]+/g, "")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 120) || "gmic";
  }

  function stripExtension(filename) {
    var s = String(filename || "");
    var i = s.lastIndexOf(".");
    return i > 0 ? s.slice(0, i) : s;
  }

  /** One path segment safe for Safelight importFiles folder option. */
  function safeFolderSegment(s) {
    return String(s || "")
      .replace(/[\\/]+/g, "")
      .replace(/[^\w.\- \[\]()]+/g, "")
      .trim()
      .slice(0, 64);
  }

  function normalizeProjectFolder(folder) {
    return String(folder || "")
      .replace(/\\/g, "/")
      .replace(/^\/+|\/+$/g, "")
      .split("/")
      .map(safeFolderSegment)
      .filter(Boolean)
      .join("/");
  }

  /**
   * Resolve importFiles `folder` for a source photo.
   * - same: photo's folder
   * - gmic: <photo.folder>/GMIC (or GMIC at root)
   * - gmic-root: top-level GMIC
   */
  function resolveImportFolder(photoId) {
    var mode = String(setting("outputLocation", "same"));
    var sub = safeFolderSegment(setting("outputSubfolderName", "GMIC")) || "GMIC";
    var photo = photoId ? photoRecordForId(photoId) : null;
    var base = "";
    if (photo) {
      if (typeof photo.folder === "string") base = photo.folder;
      else if (typeof photo.relPath === "string" && photo.relPath.indexOf("/") >= 0) {
        base = photo.relPath.split("/").slice(0, -1).join("/");
      }
    }
    base = normalizeProjectFolder(base);
    if (mode === "gmic-root") return sub;
    if (mode === "gmic") return base ? base + "/" + sub : sub;
    return base; // same folder ("" = project root)
  }

  /** Original catalogue filename (no extension) for a photo id. */
  function photoBaseName(photoId) {
    var id = photoId;
    if (!id) {
      var ids = getSelectedPhotoIds();
      id = ids[0] || null;
    }
    var photo = id ? photoRecordForId(id) : null;
    var raw =
      (photo && (photo.filename || photo.name || photo.displayName || photo.title)) ||
      "";
    var base = safeName(stripExtension(raw));
    return base || "photo";
  }

  var DEFAULT_OUTPUT_NAME_TEMPLATE = "{name}_gmic_{filter}";

  /**
   * Output base name from settings template (Advanced Exif Tools-style tokens).
   * ctx: { name, filter, id, seq }
   */
  function renderOutputBase(ctx) {
    var tpl = String(setting("outputNameTemplate", DEFAULT_OUTPUT_NAME_TEMPLATE) || DEFAULT_OUTPUT_NAME_TEMPLATE);
    var now = new Date();
    function pad(n) {
      return String(n).padStart(2, "0");
    }
    var stamp = now.toISOString().replace(/[:.]/g, "-").slice(0, 19);
    var tokens = {
      name: ctx.name || "photo",
      filter: safeName(ctx.filter || "gmic"),
      stamp: stamp,
      date: "" + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()),
      time: pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()),
      id: ctx.id ? String(ctx.id).slice(0, 8) : "",
      seq: ctx.seq != null ? String(ctx.seq) : "1",
    };
    var base = tpl.replace(/\{(name|filter|stamp|date|time|id|seq)\}/gi, function (_m, key) {
      return tokens[String(key).toLowerCase()] || "";
    });
    base = safeName(base);
    // Ensure uniqueness when template has no time/seq token.
    if (!/\{stamp\}|\{time\}|\{date\}|\{seq\}|\{id\}/i.test(tpl)) {
      base = safeName(base + "_" + stamp);
    }
    return base || "gmic";
  }

  /** True when the filename template is still the built-in default (or empty / `{name}_gmic`). */
  function outputNameTemplateIsDefault() {
    var tpl = String(setting("outputNameTemplate", DEFAULT_OUTPUT_NAME_TEMPLATE) || "").trim();
    if (!tpl) return true;
    return tpl === DEFAULT_OUTPUT_NAME_TEMPLATE || tpl === "{name}_gmic";
  }

  /**
   * Simple Apply path: Anthony saveBeside — same folder, default naming (`{source}_gmic.ext`).
   * Anything else (other folder / custom template) uses importFiles (template + keywords + folder).
   * Library stacking is independent of which path runs.
   */
  function preferSaveBesideSimple() {
    if (!canSaveBesideApi()) return false;
    if (String(setting("outputLocation", "same")) !== "same") return false;
    if (!outputNameTemplateIsDefault()) return false;
    return true;
  }

  async function frameToBlob(frame) {
    if (!frame) throw new Error("No photo open in Develop (or capture failed)");
    if (frame instanceof Blob) return frame;
    if (typeof OffscreenCanvas !== "undefined" && frame.width) {
      const canvas = new OffscreenCanvas(frame.width, frame.height);
      canvas.getContext("2d").drawImage(frame, 0, 0);
      return canvas.convertToBlob({ type: "image/png" });
    }
    if (frame.canvas) {
      return new Promise(function (resolve, reject) {
        frame.canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error("toBlob failed")); }, "image/png");
      });
    }
    throw new Error("Unsupported captureFrame result");
  }

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        reject(new Error((label || "Operation") + " timed out after " + Math.round(ms / 1000) + "s"));
      }, ms);
      promise.then(
        function (v) { if (!done) { done = true; clearTimeout(timer); resolve(v); } },
        function (e) { if (!done) { done = true; clearTimeout(timer); reject(e); } }
      );
    });
  }

  /** Current Develop params — required as 1st arg to api.develop.captureFrame. */
  function getDevelopParams() {
    try {
      var store = (api.stores && (api.stores.useDevelopStore || api.stores.develop)) || null;
      if (!store) return null;
      var st = typeof store.getState === "function" ? store.getState() : store;
      return (st && (st.previewParams || st.params)) || null;
    } catch (e) {
      return null;
    }
  }

  async function captureAsBlob(edge) {
    if (!(api.develop && api.develop.captureFrame)) throw new Error("Develop capture is not available");
    var params = getDevelopParams();
    if (!params) throw new Error("Open a photo in Develop first (no develop params)");
    // Signature: captureFrame(developParams, options?) — NOT options alone.
    var opts = { asShown: true };
    if (edge > 0) opts.maxEdge = edge;
    console.log("[gmic-studio-api] captureFrame… maxEdge=", opts.maxEdge || "full");
    var frame = await withTimeout(
      api.develop.captureFrame(params, opts),
      45000,
      "Develop capture"
    );
    console.log("[gmic-studio-api] captureFrame got", frame && (frame.width || frame.size || typeof frame));
    return frameToBlob(frame);
  }

  /** True when the UI is in Develop (live edits). Otherwise treat as Library. */
  function isDevelopModule() {
    try {
      if (api.navigation && typeof api.navigation.current === "function") {
        return api.navigation.current() === "develop";
      }
      var ui = (api.stores && (api.stores.useUIStore || api.stores.ui)) || null;
      if (!ui) return false;
      var st = typeof ui.getState === "function" ? ui.getState() : ui;
      var mod = st && (st.activeModule || st.module || st.view);
      return String(mod || "").toLowerCase() === "develop";
    } catch (e) {
      return false;
    }
  }

  /**
   * Library selection OR Develop capture.
   * - Library / not in Develop → selected / active catalogue photo via export
   * - Develop with params → live capture (includes edits); fall back to selection
   */
  async function getInputBlob(edge, opts) {
    opts = opts || {};
    var ids = getSelectedPhotoIds();
    var params = getDevelopParams();
    var inDevelop = isDevelopModule();
    var bitDepth = Number(opts.bitDepth) === 16 ? 16 : 8;

    // Library view (or any non-Develop module): always use selection / active photo.
    // Prefer renderPhotos (supports 16-bit PNG) over captureFrame for Apply.
    if (!inDevelop && ids.length) {
      console.log("[gmic-studio-api] input from Library selection", ids[0], "bitDepth=", bitDepth);
      return blobForPhotoId(ids[0], edge, { bitDepth: bitDepth });
    }

    if (inDevelop && params) {
      // Apply: use catalogue renderPhotos at 16-bit when possible (captureFrame is 8-bit).
      if (bitDepth === 16 && ids.length) {
        try {
          return await blobForPhotoId(ids[0], edge, { bitDepth: 16 });
        } catch (err) {
          console.warn("[gmic-studio-api] 16-bit renderPhotos failed, captureFrame fallback", err && err.message);
        }
      }
      try {
        return await captureAsBlob(edge);
      } catch (err) {
        console.warn("[gmic-studio-api] develop capture failed, trying selection", err && err.message);
        if (ids.length) return blobForPhotoId(ids[0], edge, { bitDepth: bitDepth });
        throw err;
      }
    }

    if (ids.length) {
      console.log("[gmic-studio-api] input from selection", ids[0], "bitDepth=", bitDepth);
      return blobForPhotoId(ids[0], edge, { bitDepth: bitDepth });
    }

    throw new Error("Select a photo in Library or open one in Develop");
  }


  /** Catalog store used by Library / Print Mat (selectedIds is a Set). */
  function getCatalogState() {
    try {
      var store =
        (api.stores && (api.stores.useCatalogStore || api.stores.catalogStore || api.stores.catalog)) ||
        null;
      if (!store) return null;
      return typeof store.getState === "function" ? store.getState() : store;
    } catch (e) {
      return null;
    }
  }

  function idsFromSelected(selectedIds) {
    if (!selectedIds) return [];
    // Prefer forEach/size — Zustand/Immer proxies often fail `instanceof Set`.
    if (typeof selectedIds.forEach === "function" && typeof selectedIds.size === "number") {
      var fromSet = [];
      selectedIds.forEach(function (id) { fromSet.push(String(id)); });
      return fromSet;
    }
    if (Array.isArray(selectedIds)) {
      return selectedIds.map(function (x) {
        return String(x && (x.id != null ? x.id : x));
      });
    }
    if (typeof selectedIds === "object" && typeof selectedIds[Symbol.iterator] === "function") {
      return Array.from(selectedIds).map(function (x) {
        return String(x && (x.id != null ? x.id : x));
      });
    }
    // Plain map { id: true } / { id: photo }
    if (typeof selectedIds === "object") {
      return Object.keys(selectedIds).filter(function (k) {
        return selectedIds[k] != null && selectedIds[k] !== false;
      });
    }
    return [];
  }

  function getActivePhotoId() {
    try {
      var st = getCatalogState();
      if (st && st.activePhotoId) return String(st.activePhotoId);
      if (api.catalog && typeof api.catalog.getActiveId === "function") {
        var a = api.catalog.getActiveId();
        if (a) return String(a);
      }
      if (api.catalog && typeof api.catalog.getActivePhoto === "function") {
        var p = api.catalog.getActivePhoto();
        if (p && p.id) return String(p.id);
      }
    } catch (e) { /* ignore */ }
    return "";
  }

  /**
   * Selected Library photo ids (insertion order), ensuring the focused photo is included.
   * Detached "Open as new window" can leave selectedIds thin — always merge activePhotoId.
   */
  function getSelectedPhotoIds() {
    try {
      var st = getCatalogState();
      var ids = [];
      if (st) ids = idsFromSelected(st.selectedIds);
      if (!ids.length && api.catalog && typeof api.catalog.getSelectedIds === "function") {
        ids = idsFromSelected(api.catalog.getSelectedIds());
      }
      if (!ids.length && api.catalog && typeof api.catalog.getSelection === "function") {
        var sel = api.catalog.getSelection();
        if (Array.isArray(sel) && sel.length) {
          ids = sel.map(function (x) { return String(x.id || x); });
        }
      }
      var active = (st && st.activePhotoId) ? String(st.activePhotoId) : getActivePhotoId();
      if (active) {
        if (!ids.length) return [active];
        if (ids.indexOf(active) < 0) ids = [active].concat(ids);
      }
      return ids;
    } catch (e) {
      console.warn("[gmic-studio-api] getSelectedPhotoIds", e);
    }
    return [];
  }

  /** Resolve a photo object from the catalog store (needed by renderPhotos). */
  function photoRecordForId(photoId) {
    var want = String(photoId || "");
    if (!want) return null;
    var st = getCatalogState();
    var lists = [];
    if (st) {
      if (Array.isArray(st.photos)) lists.push(st.photos);
      if (Array.isArray(st.allPhotos)) lists.push(st.allPhotos);
      if (Array.isArray(st.filteredPhotos)) lists.push(st.filteredPhotos);
      if (Array.isArray(st.visiblePhotos)) lists.push(st.visiblePhotos);
    }
    for (var L = 0; L < lists.length; L++) {
      var list = lists[L];
      for (var i = 0; i < list.length; i++) {
        if (list[i] && String(list[i].id) === want) return list[i];
      }
    }
    try {
      if (api.catalog && typeof api.catalog.getPhoto === "function") {
        var g = api.catalog.getPhoto(want);
        if (g && (g.id || g.filename)) return g;
      }
    } catch (e) { /* ignore */ }
    try {
      if (api.catalog && typeof api.catalog.getPhotos === "function") {
        var many = api.catalog.getPhotos([want]);
        if (Array.isArray(many) && many[0]) return many[0];
      }
    } catch (e) { /* ignore */ }
    // Last resort — some hosts accept a bare {id}.
    return { id: want };
  }

  /**
   * Obtain pixels for a catalogue photo id without requiring Develop.
   * Uses export.renderPhotos like Print Mat (photo objects, not bare ids).
   * @param {string} photoId
   * @param {number} edge  long-edge cap (0 = full)
   * @param {{ bitDepth?: 8|16 }} [opts]  16 → PNG 16-bit (Apply path; less banding)
   */
  async function blobForPhotoId(photoId, edge, opts) {
    opts = opts || {};
    var bitDepth = Number(opts.bitDepth) === 16 ? 16 : 8;
    var label = photoLabelQuick(photoId);
    var photo = photoRecordForId(photoId);
    if (!photo) throw new Error("Photo not found: " + label);
    if (photo.missing) throw new Error("The original file is missing");

    var errors = [];

    if (api.export && typeof api.export.renderPhotos === "function") {
      try {
        var renderOpts =
          bitDepth === 16
            ? { format: "image/png", pngBitDepth: 16, colorSpace: "srgb" }
            : { format: "image/jpeg", quality: 1, colorSpace: "srgb" };
        if (edge > 0) renderOpts.longEdge = edge;
        console.log(
          "[gmic-studio-api] renderPhotos",
          photoId,
          "edge=",
          edge || "full",
          "bitDepth=",
          bitDepth,
          "keys=",
          Object.keys(photo || {})
        );
        var rendered = await api.export.renderPhotos([photo], renderOpts, null, { processors: false });
        var item = Array.isArray(rendered) ? rendered[0] : rendered;
        if (item && item.blob) return item.blob;
        if (item instanceof Blob) return item;
        if (item && item.file instanceof Blob) return item.file;
        if (item && item.url) {
          var res = await fetch(item.url);
          return await res.blob();
        }
        errors.push("renderPhotos returned no image");
      } catch (e) {
        console.warn("[gmic-studio-api] export.renderPhotos failed for", photoId, e);
        errors.push((e && e.message) || "renderPhotos failed");
      }
    } else {
      errors.push("export.renderPhotos unavailable");
    }

    // Thumbnail fallback (lower quality, but unblocks Library preview / detached windows).
    if (photo && photo.thumbnailUrl) {
      try {
        if (api.catalog && api.catalog.requestThumbnail) api.catalog.requestThumbnail(photoId);
        var th = await fetch(photo.thumbnailUrl);
        if (th.ok) return await th.blob();
        errors.push("thumbnail HTTP " + th.status);
      } catch (e) {
        console.warn("[gmic-studio-api] thumbnail fetch failed", e);
        errors.push((e && e.message) || "thumbnail failed");
      }
    }

    // Avoid develop.openPhoto here — in a detached window it steals focus and is unreliable.
    throw new Error("Cannot load “" + label + "”: " + (errors.join("; ") || "no source"));
  }

  function photoLabelQuick(id) {
    if (!id) return "—";
    try {
      var p = photoRecordForId(id);
      return (
        (p && (p.filename || p.name || p.displayName || p.title)) ||
        String(id).slice(0, 8) + "…"
      );
    } catch (e) {
      return String(id).slice(0, 8) + "…";
    }
  }

  /** Prefer Anthony-style saveBeside (3.2.6+) when available; else importFiles. */
  function canSaveBesideApi() {
    return !!(api.commands && typeof api.commands.saveBeside === "function");
  }

  function getCatalogStoreState() {
    try {
      var storeApi = api.stores && api.stores.useCatalogStore;
      if (storeApi && typeof storeApi.getState === "function") return storeApi.getState();
    } catch (e) { /* ignore */ }
    return null;
  }

  function listCatalogPhotos() {
    var st = getCatalogStoreState() || getCatalogState();
    var out = [];
    var seen = Object.create(null);
    function add(list) {
      if (!Array.isArray(list)) return;
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (!p || p.id == null) continue;
        var id = String(p.id);
        if (seen[id]) continue;
        seen[id] = true;
        out.push(p);
      }
    }
    if (st) {
      add(st.photos);
      add(st.allPhotos);
      add(st.filteredPhotos);
      add(st.visiblePhotos);
    }
    return out;
  }

  /**
   * Library photo stack: put source + Apply results together (Safelight setStack).
   * If the source is already stacked, new results join that stack.
   * Cover = existing stack cover, else the source photo.
   */
  async function stackApplyResults(sourcePhotoId, newIds) {
    if (setting("autoStackResults", true) === false) return { ok: false, reason: "disabled" };
    var srcId = sourcePhotoId != null ? String(sourcePhotoId) : "";
    var extras = (newIds || []).map(function (id) { return String(id); }).filter(Boolean);
    if (!srcId || !extras.length) return { ok: false, reason: "missing-ids" };

    var setStackFn =
      (api.catalog && typeof api.catalog.setStack === "function" && api.catalog.setStack.bind(api.catalog)) ||
      (api.library && typeof api.library.setStack === "function" && api.library.setStack.bind(api.library)) ||
      null;
    var store = getCatalogStoreState();
    if (!setStackFn && store && typeof store.setStack === "function") {
      setStackFn = store.setStack.bind(store);
    }
    if (!setStackFn) {
      console.warn("[gmic-studio-api] setStack unavailable — cannot auto-stack");
      return { ok: false, reason: "no-api" };
    }

    // Wait briefly so import/saveBeside rows are in the store.
    await new Promise(function (r) { setTimeout(r, 80); });

    var photos = listCatalogPhotos();
    var byId = Object.create(null);
    photos.forEach(function (p) { byId[String(p.id)] = p; });
    var src = byId[srcId] || photoRecordForId(srcId);
    if (!src) {
      console.warn("[gmic-studio-api] stack: source not in catalogue yet", srcId);
      return { ok: false, reason: "source-missing" };
    }

    var memberIds = [];
    var seen = Object.create(null);
    function pushId(id) {
      var s = String(id);
      if (!s || seen[s]) return;
      // Only stack ids that exist in catalogue (setStack filters unknowns anyway).
      if (!byId[s] && s !== srcId && extras.indexOf(s) < 0) return;
      seen[s] = true;
      memberIds.push(s);
    }

    if (src.stackId) {
      photos.forEach(function (p) {
        if (p && String(p.stackId) === String(src.stackId)) pushId(p.id);
      });
    } else {
      pushId(srcId);
    }
    extras.forEach(pushId);

    if (memberIds.length < 2) {
      return { ok: false, reason: "need-two", ids: memberIds };
    }

    var cover = srcId;
    if (src.stackId) {
      var coverPhoto = photos.find(function (p) {
        return p && String(p.stackId) === String(src.stackId) && p.stackCover;
      });
      if (coverPhoto && coverPhoto.id) cover = String(coverPhoto.id);
    }

    try {
      await setStackFn(memberIds, { cover: cover });
      console.log("[gmic-studio-api] stacked", memberIds.length, "photos · cover=", cover.slice(0, 8) + "…");
      var stackId = await stackIdAfterWrite(extras[0] || srcId);
      expandLibraryStack(stackId);
      return { ok: true, ids: memberIds, cover: cover, stackId: stackId };
    } catch (e) {
      console.warn("[gmic-studio-api] setStack failed", e);
      return { ok: false, reason: (e && e.message) || String(e) };
    }
  }

  /** stackId on a photo just written into a stack. The store can lag one tick. */
  async function stackIdAfterWrite(photoId) {
    var want = photoId != null ? String(photoId) : "";
    if (!want) return "";
    var delays = [0, 40, 120];
    for (var i = 0; i < delays.length; i++) {
      if (delays[i]) await new Promise(function (r) { setTimeout(r, delays[i]); });
      var photos = listCatalogPhotos();
      for (var n = 0; n < photos.length; n++) {
        var p = photos[n];
        if (p && String(p.id) === want && p.stackId) return String(p.stackId);
      }
    }
    return "";
  }

  /**
   * A new stack opens collapsed, so the Library shows only the cover and the
   * selected result looks like nothing is selected. Expand it for this session.
   * Retry a few times: setStack can lag before stackId lands on the photo.
   */
  function expandLibraryStack(stackId) {
    var id = stackId != null ? String(stackId) : "";
    if (!id) return;
    function tryExpand() {
      try {
        var uiStore = api.stores && api.stores.useUIStore;
        var ui = uiStore && typeof uiStore.getState === "function" ? uiStore.getState() : null;
        if (!ui || typeof ui.toggleStack !== "function") return false;
        var open = ui.expandedStacks;
        var already = !!(open && typeof open.has === "function" && open.has(id));
        if (!already) ui.toggleStack(id);
        console.log("[gmic-studio-api] stack", already ? "already open" : "expanded", id.slice(0, 8) + "…");
        return true;
      } catch (e) {
        console.warn("[gmic-studio-api] expand stack failed", e);
        return false;
      }
    }
    tryExpand();
    [80, 220, 600].forEach(function (ms) {
      setTimeout(tryExpand, ms);
    });
  }

  /** Keep a photo's Library stack open when it has bakins (or any stack members). */
  function ensurePhotoStackVisible(photoId) {
    var want = photoId != null ? String(photoId) : "";
    if (!want) return;
    var photo = photoRecordForId(want);
    if (photo && photo.stackId) {
      expandLibraryStack(String(photo.stackId));
      return;
    }
    void stackIdAfterWrite(want).then(function (sid) {
      if (sid) expandLibraryStack(sid);
    });
  }

  function snapshotBakeRecipe(opts) {
    var stackSteps = enabledStackSteps(opts && opts.filterStack != null ? opts.filterStack : []);
    var filter = opts && opts.filter;
    var values = opts && opts.values;
    var label =
      (opts && opts.label) ||
      (stackSteps.length ? stackFilterLabel(stackSteps) : (filter && filter.name) || "G'MIC bake");
    var single = null;
    if (!stackSteps.length && filter) {
      single = {
        filterId: filter.id != null ? String(filter.id) : "",
        command: filter.command != null ? String(filter.command) : "",
        name: filter.name != null ? String(filter.name) : "Filter",
        values: cloneJsonSafe(values || {}),
      };
    }
    return {
      label: label,
      filterStack: stackSteps.length ? cloneJsonSafe(stackSteps) : [],
      single: single,
      outputFormat: setting("outputFormat", "jpg"),
      applyMaxEdge: Number(setting("applyMaxEdge", 0)) || 0,
    };
  }

  function cloneJsonSafe(value) {
    if (value == null) return null;
    if (typeof value !== "object") return value;
    return cloneValues(value);
  }

  /**
   * Force Library/filmstrip selection onto one photo (sync).
   * Used after Apply and to keep the source locked while Apply/batch runs.
   */
  function forceSelectPhoto(photoId) {
    var id = photoId != null ? String(photoId) : "";
    if (!id) return false;
    try {
      var storeApi = api.stores && api.stores.useCatalogStore;
      var store = storeApi && typeof storeApi.getState === "function" ? storeApi.getState() : null;
      if (store) {
        if (typeof store.selectAll === "function") {
          store.selectAll([id]);
        } else if (typeof storeApi.setState === "function") {
          storeApi.setState({
            selectedIds: new Set([id]),
            activePhotoId: id,
          });
        }
        if (typeof store.setActivePhoto === "function") {
          try { store.setActivePhoto(id); } catch (eAct) { /* ignore */ }
        }
      }
      if (api.catalog && typeof api.catalog.selectPhotos === "function") {
        try { api.catalog.selectPhotos([id]); } catch (eSel) { /* ignore */ }
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Focus a catalogue photo after Apply. Prefer the catalog store
   * (same pattern as virtual-copies): selectAll + setActivePhoto.
   * develop.openPhoto alone is unreliable from a detached Studio window.
   */
  async function openImportedPhoto(photoId) {
    var id = photoId != null ? String(photoId) : "";
    if (!id) return false;
    console.log("[gmic-studio-api] openImportedPhoto →", id);
    try {
      // Brief yield so import/scan can finish indexing the new row.
      await new Promise(function (r) { setTimeout(r, 50); });

      forceSelectPhoto(id);

      if (api.navigation && typeof api.navigation.goTo === "function") {
        try { await api.navigation.goTo("develop"); } catch (eNav) {
          try { api.navigation.goTo("develop"); } catch (eNav2) { /* ignore */ }
        }
      }

      if (api.develop && typeof api.develop.openPhoto === "function") {
        try {
          await api.develop.openPhoto(id);
        } catch (eOpen) {
          console.warn("[gmic-studio-api] develop.openPhoto failed (selection may still be set)", eOpen);
        }
      }

      var active = getActivePhotoId();
      console.log("[gmic-studio-api] openImportedPhoto done · active=", active || "(none)", active === id ? "✓" : "≠ target");
      return active === id;
    } catch (e) {
      console.warn("[gmic-studio-api] open after import failed", e);
      return false;
    }
  }

  /** Basename match helpers for saveBeside / import results. */
  function photoNameKey(photo) {
    if (!photo) return "";
    var raw =
      photo.filename ||
      photo.name ||
      photo.displayName ||
      photo.title ||
      (typeof photo.relPath === "string" ? photo.relPath.replace(/^.*[/\\]/, "") : "") ||
      "";
    return String(raw).replace(/^.*[/\\]/, "").toLowerCase();
  }

  function findPhotoIdByFilename(nameOrPath) {
    var want = String(nameOrPath || "").replace(/^.*[/\\]/, "").toLowerCase();
    if (!want) return null;
    var wantBase = stripExtension(want).toLowerCase();
    var st = getCatalogState();
    var lists = [];
    if (st) {
      if (Array.isArray(st.photos)) lists.push(st.photos);
      if (Array.isArray(st.allPhotos)) lists.push(st.allPhotos);
      if (Array.isArray(st.filteredPhotos)) lists.push(st.filteredPhotos);
      if (Array.isArray(st.visiblePhotos)) lists.push(st.visiblePhotos);
    }
    try {
      if (api.catalog && typeof api.catalog.getPhotos === "function") {
        var all = api.catalog.getPhotos();
        if (Array.isArray(all)) lists.push(all);
      }
    } catch (eAll) { /* ignore */ }

    var exact = null;
    var baseHit = null;
    for (var L = 0; L < lists.length; L++) {
      var list = lists[L];
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (!p || !p.id) continue;
        var key = photoNameKey(p);
        if (!key) continue;
        if (key === want) {
          exact = String(p.id);
          break;
        }
        if (!baseHit && stripExtension(key) === wantBase) baseHit = String(p.id);
      }
      if (exact) break;
    }
    return exact || baseHit;
  }

  /**
   * Normalise saveBeside return: string path/name, or { id, name, filename, … }.
   */
  function normalizeSaveBesideResult(saved, fallbackName) {
    if (saved == null || saved === "") {
      return { id: null, name: fallbackName || null };
    }
    if (typeof saved === "string") {
      return { id: null, name: saved.replace(/^.*[/\\]/, "") };
    }
    if (typeof saved === "object") {
      var id = saved.id != null ? String(saved.id) : null;
      var name =
        saved.filename ||
        saved.name ||
        saved.path ||
        saved.fileName ||
        fallbackName ||
        null;
      if (name) name = String(name).replace(/^.*[/\\]/, "");
      return { id: id, name: name };
    }
    return { id: null, name: fallbackName || null };
  }

  /** Poll catalogue briefly — saveBeside may index after return. Match the saved filename only. */
  async function resolvePhotoIdAfterSave(hint, fallbackName) {
    if (hint && hint.id) return hint.id;
    var names = [];
    if (hint && hint.name) names.push(hint.name);
    if (fallbackName) names.push(fallbackName);
    var delays = [0, 120, 280, 500, 900];
    for (var d = 0; d < delays.length; d++) {
      if (delays[d]) await new Promise(function (r) { setTimeout(r, delays[d]); });
      for (var n = 0; n < names.length; n++) {
        var id = findPhotoIdByFilename(names[n]);
        if (id) return id;
      }
    }
    return null;
  }

  function keepExifOn() {
    return persist.loadKeepExif();
  }

  function saveKeepExif(on) {
    persist.saveKeepExif(on);
  }

  function le16(n) {
    n = n & 65535;
    return [n & 255, (n >> 8) & 255];
  }

  function le32(n) {
    n = n >>> 0;
    return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  }

  function leS32(n) {
    return le32(n | 0);
  }

  function asciiExif(s) {
    var text = String(s == null ? "" : s).replace(/\0/g, "").slice(0, 240);
    if (!text) return null;
    var bytes = new TextEncoder().encode(text);
    var out = new Uint8Array(bytes.length + 1);
    out.set(bytes, 0);
    return out;
  }

  function dateExif(s) {
    var t = String(s || "").trim();
    if (!t) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) t = t.slice(0, 10).replace(/-/g, ":") + t.slice(10);
    t = t.replace("T", " ").slice(0, 19);
    if (t.length === 10) t += " 00:00:00";
    if (!/^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(t)) return null;
    return asciiExif(t);
  }

  function u32pair(num, den) {
    var out = new Uint8Array(8);
    out.set(le32(num), 0);
    out.set(le32(den), 4);
    return out;
  }

  function exposureRational(value) {
    var sec = null;
    if (typeof value === "number" && Number.isFinite(value) && value > 0) sec = value;
    else {
      var t = String(value || "").trim().replace(/s$/i, "").trim();
      var frac = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(t);
      if (frac) {
        var den = Number(frac[2]);
        if (den > 0) sec = Number(frac[1]) / den;
      } else {
        var n = Number(t);
        if (Number.isFinite(n) && n > 0) sec = n;
      }
    }
    if (!(sec > 0)) return null;
    if (sec >= 1) return u32pair(Math.round(sec * 1000), 1000);
    var d = Math.max(1, Math.round(1 / sec));
    return u32pair(1, d);
  }

  function fNumberRational(value) {
    var n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    return u32pair(Math.round(n * 100), 100);
  }

  function evRational(value) {
    var n = Number(value);
    if (!Number.isFinite(n)) return null;
    var num = Math.round(n * 1000);
    var out = new Uint8Array(8);
    out.set(leS32(num), 0);
    out.set(leS32(1000), 4);
    return out;
  }

  function dmsRational(abs) {
    var deg = Math.floor(abs);
    var minutesFull = (abs - deg) * 60;
    var min = Math.floor(minutesFull);
    var secThousand = Math.round((minutesFull - min) * 60 * 1000);
    if (secThousand >= 60000) {
      secThousand -= 60000;
      min += 1;
    }
    if (min >= 60) {
      min -= 60;
      deg += 1;
    }
    var out = new Uint8Array(24);
    out.set(u32pair(deg, 1), 0);
    out.set(u32pair(min, 1), 8);
    out.set(u32pair(secThousand, 1000), 16);
    return out;
  }

  function exifEntry(tag, type, count, payload) {
    return { tag: tag, type: type, count: count, payload: payload };
  }

  function buildCatalogExifTiff(exif) {
    if (!exif || typeof exif !== "object") return null;
    var ifd0 = [];
    var exifIfd = [];
    function addAscii(list, tag, value) {
      var payload = asciiExif(value);
      if (!payload) return;
      list.push(exifEntry(tag, 2, payload.length, payload));
    }
    addAscii(ifd0, 0x010f, exif.cameraMake);
    addAscii(ifd0, 0x0110, exif.cameraModel);
    addAscii(ifd0, 0x010e, exif.imageDescription);
    addAscii(ifd0, 0x0131, exif.software);
    addAscii(ifd0, 0x013b, exif.artist);
    addAscii(ifd0, 0x8298, exif.copyright);
    var when = dateExif(exif.dateTimeOriginal);
    if (when) {
      ifd0.push(exifEntry(0x0132, 2, when.length, when));
      exifIfd.push(exifEntry(0x9003, 2, when.length, when));
    }
    if (typeof exif.orientation === "number" && exif.orientation >= 1 && exif.orientation <= 8) {
      var orient = new Uint8Array(2);
      orient.set(le16(exif.orientation), 0);
      ifd0.push(exifEntry(0x0112, 3, 1, orient));
    }
    addAscii(exifIfd, 0x9291, exif.subSecTimeOriginal);
    addAscii(exifIfd, 0xa431, exif.bodySerial);
    addAscii(exifIfd, 0xa433, exif.lensMake);
    addAscii(exifIfd, 0xa434, exif.lens);
    addAscii(exifIfd, 0xa435, exif.lensSerial);
    var exposure = exposureRational(exif.shutterSpeed);
    if (exposure) exifIfd.push(exifEntry(0x829a, 5, 1, exposure));
    var aperture = fNumberRational(exif.aperture);
    if (aperture) exifIfd.push(exifEntry(0x829d, 5, 1, aperture));
    if (typeof exif.iso === "number" && exif.iso > 0) {
      var iso = new Uint8Array(2);
      iso.set(le16(Math.round(exif.iso)), 0);
      exifIfd.push(exifEntry(0x8827, 3, 1, iso));
    }
    var focal = fNumberRational(exif.focalLength);
    if (focal) exifIfd.push(exifEntry(0x920a, 5, 1, focal));
    if (typeof exif.focalLength35mm === "number" && exif.focalLength35mm > 0) {
      var fl35 = new Uint8Array(2);
      fl35.set(le16(Math.round(exif.focalLength35mm)), 0);
      exifIfd.push(exifEntry(0xa405, 3, 1, fl35));
    }
    if (typeof exif.exposureCompensation === "number" && Number.isFinite(exif.exposureCompensation)) {
      exifIfd.push(exifEntry(0x9204, 10, 1, evRational(exif.exposureCompensation)));
    }
    var gps = [];
    if (typeof exif.gpsLatitude === "number" && typeof exif.gpsLongitude === "number" &&
        Number.isFinite(exif.gpsLatitude) && Number.isFinite(exif.gpsLongitude)) {
      var ver = new Uint8Array([2, 3, 0, 0]);
      gps.push(exifEntry(0x0000, 1, 4, ver));
      gps.push(exifEntry(0x0001, 2, 2, asciiExif(exif.gpsLatitude >= 0 ? "N" : "S")));
      gps.push(exifEntry(0x0002, 5, 3, dmsRational(Math.abs(exif.gpsLatitude))));
      gps.push(exifEntry(0x0003, 2, 2, asciiExif(exif.gpsLongitude >= 0 ? "E" : "W")));
      gps.push(exifEntry(0x0004, 5, 3, dmsRational(Math.abs(exif.gpsLongitude))));
      if (typeof exif.gpsAltitude === "number" && Number.isFinite(exif.gpsAltitude)) {
        var altRef = new Uint8Array([exif.gpsAltitude < 0 ? 1 : 0]);
        gps.push(exifEntry(0x0005, 1, 1, altRef));
        gps.push(exifEntry(0x0006, 5, 1, u32pair(Math.round(Math.abs(exif.gpsAltitude) * 100), 100)));
      }
    }
    if (!ifd0.length && !exifIfd.length && !gps.length) return null;
    if (exifIfd.length) ifd0.push(exifEntry(0x8769, 4, 1, new Uint8Array(4)));
    if (gps.length) ifd0.push(exifEntry(0x8825, 4, 1, new Uint8Array(4)));
    ifd0.sort(function (a, b) { return a.tag - b.tag; });
    exifIfd.sort(function (a, b) { return a.tag - b.tag; });
    gps.sort(function (a, b) { return a.tag - b.tag; });

    function ifdBytes(count) { return 2 + count * 12 + 4; }
    var ifd0At = 8;
    var exifAt = ifd0At + ifdBytes(ifd0.length);
    var gpsAt = exifAt + (exifIfd.length ? ifdBytes(exifIfd.length) : 0);
    var dataAt = gpsAt + (gps.length ? ifdBytes(gps.length) : 0);
    var blobs = [];
    function take(payload) {
      if (payload.length <= 4) {
        var inline = new Uint8Array(4);
        inline.set(payload, 0);
        return inline;
      }
      var at = dataAt;
      blobs.push(payload);
      dataAt += payload.length;
      if (payload.length % 2) {
        blobs.push(new Uint8Array(1));
        dataAt += 1;
      }
      var ptr = new Uint8Array(4);
      ptr.set(le32(at), 0);
      return ptr;
    }
    function writeIfd(entries, next) {
      var out = new Uint8Array(ifdBytes(entries.length));
      out.set(le16(entries.length), 0);
      entries.forEach(function (entry, i) {
        var value = entry.payload.length <= 4 ? null : null;
        var slot = new Uint8Array(12);
        slot.set(le16(entry.tag), 0);
        slot.set(le16(entry.type), 2);
        slot.set(le32(entry.count), 4);
        if (entry.tag === 0x8769) slot.set(le32(exifAt), 8);
        else if (entry.tag === 0x8825) slot.set(le32(gpsAt), 8);
        else slot.set(take(entry.payload), 8);
        void value;
        out.set(slot, 2 + i * 12);
      });
      out.set(le32(next || 0), 2 + entries.length * 12);
      return out;
    }
    var header = new Uint8Array(8);
    header.set(new TextEncoder().encode("II"), 0);
    header.set(le16(42), 2);
    header.set(le32(ifd0At), 4);
    var parts = [header, writeIfd(ifd0, 0)];
    if (exifIfd.length) parts.push(writeIfd(exifIfd, 0));
    if (gps.length) parts.push(writeIfd(gps, 0));
    blobs.forEach(function (b) { parts.push(b); });
    var size = parts.reduce(function (n, p) { return n + p.length; }, 0);
    var tiff = new Uint8Array(size);
    var at = 0;
    parts.forEach(function (p) { tiff.set(p, at); at += p.length; });
    return tiff;
  }

  function injectJpegExif(jpeg, tiff) {
    if (!jpeg || jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return jpeg;
    var header = new TextEncoder().encode("Exif\0\0");
    var payloadLen = header.length + tiff.length;
    if (payloadLen + 2 > 65535) return jpeg;
    var seg = new Uint8Array(4 + payloadLen);
    seg[0] = 0xff;
    seg[1] = 0xe1;
    seg[2] = (payloadLen + 2) >> 8;
    seg[3] = (payloadLen + 2) & 255;
    seg.set(header, 4);
    seg.set(tiff, 4 + header.length);
    var out = new Uint8Array(jpeg.length + seg.length);
    out[0] = 0xff;
    out[1] = 0xd8;
    out.set(seg, 2);
    out.set(jpeg.subarray(2), 2 + seg.length);
    return out;
  }

  function crc32(bytes) {
    var c = ~0;
    for (var i = 0; i < bytes.length; i++) {
      c ^= bytes[i];
      for (var k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  }

  function pngExifChunk(tiff) {
    var typed = new Uint8Array(4 + tiff.length);
    typed.set(new TextEncoder().encode("eXIf"), 0);
    typed.set(tiff, 4);
    var crc = crc32(typed);
    var chunk = new Uint8Array(12 + tiff.length);
    chunk[0] = (tiff.length >>> 24) & 255;
    chunk[1] = (tiff.length >>> 16) & 255;
    chunk[2] = (tiff.length >>> 8) & 255;
    chunk[3] = tiff.length & 255;
    chunk.set(typed, 4);
    chunk[8 + tiff.length] = (crc >>> 24) & 255;
    chunk[9 + tiff.length] = (crc >>> 16) & 255;
    chunk[10 + tiff.length] = (crc >>> 8) & 255;
    chunk[11 + tiff.length] = crc & 255;
    return chunk;
  }

  function injectPngExif(png, tiff) {
    if (!png || png.length < 8 || png[0] !== 0x89 || png[1] !== 0x50) return png;
    var chunk = pngExifChunk(tiff);
    var parts = [png.subarray(0, 8)];
    var i = 8;
    var placed = false;
    while (i + 8 <= png.length) {
      var len = (png[i] << 24) | (png[i + 1] << 16) | (png[i + 2] << 8) | png[i + 3];
      if (len < 0) break;
      var type = String.fromCharCode(png[i + 4], png[i + 5], png[i + 6], png[i + 7]);
      var next = i + 12 + len;
      if (next > png.length) break;
      if (type === "IDAT" && !placed) {
        parts.push(chunk);
        placed = true;
      }
      if (type !== "eXIf") parts.push(png.subarray(i, next));
      i = next;
      if (type === "IEND") break;
    }
    if (!placed) return png;
    var size = parts.reduce(function (n, p) { return n + p.length; }, 0);
    var out = new Uint8Array(size);
    var at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  var SKIP_EXPORT_EXIF = {
    asShotMultipliers: 1,
    colorTemperature: 1,
    rawExposureBias: 1,
    orientation: 1,
  };

  function exifForExport(photo) {
    var src = photo && photo.exif;
    if (!src || typeof src !== "object") return null;
    var out = {};
    var n = 0;
    Object.keys(src).forEach(function (key) {
      if (SKIP_EXPORT_EXIF[key]) return;
      var value = src[key];
      if (value == null || value === "") return;
      out[key] = value;
      n += 1;
    });
    return n ? out : null;
  }

  async function copyCaptureMetadataWhenSettled(pairs) {
    var wait = pairs && pairs.length ? pairs : [];
    var started = Date.now();
    while (wait.length && Date.now() - started < 15000) {
      var pending = wait.some(function (pair) {
        var photo = pair && pair.newId ? photoRecordForId(pair.newId) : null;
        return !!(photo && photo.metadataPending);
      });
      if (!pending) break;
      await new Promise(function (resolve) { setTimeout(resolve, 200); });
    }
    await copyCaptureMetadata(wait);
  }

  async function copyCaptureMetadata(pairs) {
    if (!keepExifOn() || !pairs || !pairs.length) return;
    var storeApi = api.stores && api.stores.useCatalogStore;
    if (!storeApi || typeof storeApi.getState !== "function") return;
    var patched = [];
    pairs.forEach(function (pair) {
      if (!pair || !pair.sourceId || !pair.newId) return;
      var source = photoRecordForId(pair.sourceId);
      var fresh = photoRecordForId(pair.newId);
      if (!source || !fresh) return;
      var exif = exifForExport(source);
      var next = Object.assign({}, fresh);
      var changed = false;
      if (exif) {
        next.exif = exif;
        changed = true;
      }
      if (source.dateCreated != null && source.dateCreated !== "") {
        next.dateCreated = source.dateCreated;
        changed = true;
      }
      if (changed) patched.push(next);
    });
    if (!patched.length) return;
    var live = storeApi.getState();
    try {
      if (typeof live.relocatePhotos === "function") await live.relocatePhotos(patched);
      else if (typeof live.updatePhoto === "function") {
        patched.forEach(function (photo) { live.updatePhoto(photo); });
      }
    } catch (e) {
      console.warn("[gmic-studio-api] keep exif", e && e.message ? e.message : e);
    }
  }

  async function embedCatalogExif(blob, photo) {
    var exif = exifForExport(photo);
    var tiff = buildCatalogExifTiff(exif);
    if (!tiff || !blob) return blob;
    var bytes = new Uint8Array(await blob.arrayBuffer());
    var mime = String(blob.type || "");
    var next = bytes;
    if (mime.indexOf("jpeg") >= 0 || mime.indexOf("jpg") >= 0 || (bytes[0] === 0xff && bytes[1] === 0xd8)) {
      next = injectJpegExif(bytes, tiff);
    } else if (mime.indexOf("png") >= 0 || bytes[0] === 0x89) {
      next = injectPngExif(bytes, tiff);
    }
    if (!next || next === bytes) return blob;
    return new Blob([next], { type: blob.type || (bytes[0] === 0x89 ? "image/png" : "image/jpeg") });
  }

  /**
   * Import Apply outputs into the catalogue.
   * @param {Array} blobsAndNames
   * @param {boolean|object} openFirstOrOpts — true/false (legacy) or
   *   { open?: boolean, recipe?: object } — when open is false, never navigate
   *   to Library/Develop. recipe is stored on the source photo as bake history.
   */
  async function importResults(blobsAndNames, openFirstOrOpts) {
    if (!blobsAndNames.length) return { imported: 0, ids: [] };
    var opts =
      typeof openFirstOrOpts === "object" && openFirstOrOpts ? openFirstOrOpts : null;
    var openFirst = opts ? !!opts.open : !!openFirstOrOpts;
    var recipeOpt = opts && opts.recipe ? opts.recipe : null;

    async function rememberBake(sourceId, resultIds) {
      if (!recipeOpt || !sourceId || !(resultIds && resultIds.length)) return;
      try {
        await bakeHistory.record(
          sourceId,
          Object.assign({}, recipeOpt, { resultIds: resultIds })
        );
        ensurePhotoStackVisible(sourceId);
      } catch (e) {
        console.warn("[gmic-studio-api] bake history record failed", e);
      }
    }

    var outCfg = outputConfig();
    var used = Object.create(null);

    function fileMeta(pair, i) {
      var sourceName = photoBaseName(pair.photoId);
      var base = renderOutputBase({
        name: sourceName,
        filter: pair.filterName || pair.name || "gmic",
        id: pair.photoId,
        seq: pair.seq != null ? pair.seq : i + 1,
      });
      if (pair.part != null && pair.part > 1) base = base + "_" + pair.part;
      var candidate = base;
      var n = 2;
      while (used[candidate.toLowerCase()]) {
        candidate = base + "_" + n;
        n += 1;
      }
      used[candidate.toLowerCase()] = true;
      var ext = pair.ext || outCfg.ext;
      var mime = pair.mime || outCfg.mime;
      if (ext === "png") mime = "image/png";
      var blob = pair.blob instanceof Blob ? pair.blob : new Blob([pair.blob], { type: mime });
      if (!blob.type || blob.type === "application/octet-stream") {
        blob = new Blob([blob], { type: mime });
      }
      return { name: candidate + "." + ext, data: blob, photoId: pair.photoId || null };
    }

    var files = blobsAndNames.map(fileMeta);
    if (keepExifOn()) {
      for (var ex = 0; ex < files.length; ex++) {
        var srcPhoto = files[ex].photoId ? photoRecordForId(files[ex].photoId) : null;
        files[ex].data = await embedCatalogExif(files[ex].data, srcPhoto);
      }
    }

    // Settings-driven path:
    // - same folder + default template → saveBeside (Anthony `{source}_gmic.ext`, no rename)
    // - other folder / custom template → importFiles (name + folder + keywords)
    // Keywords + auto-stack run after either path.
    if (preferSaveBesideSimple()) {
      var savedNames = [];
      var resolvedIds = [];
      var metaPairs = [];
      var failBeside = [];
      for (var si = 0; si < files.length; si++) {
        var f = files[si];
        var srcPhoto = f.photoId ? photoRecordForId(f.photoId) : null;
        if (!srcPhoto) {
          failBeside.push({ name: f.name, error: "No source photo for saveBeside" });
          continue;
        }
        try {
          var reason = api.commands.canSaveBeside
            ? await api.commands.canSaveBeside(srcPhoto)
            : null;
          if (reason) {
            failBeside.push({ name: f.name, error: reason });
            continue;
          }
          var saved = await api.commands.saveBeside(srcPhoto, f.data, "gmic", f.name.split(".").pop());
          var hint = normalizeSaveBesideResult(saved, f.name);
          savedNames.push(hint.name || f.name);
          var newId = await resolvePhotoIdAfterSave(hint, f.name, f.photoId);
          if (newId) {
            resolvedIds.push(newId);
            metaPairs.push({ sourceId: f.photoId, newId: newId });
          }
          console.log("[gmic-studio-api] saveBeside item", hint, "→ id", newId || "(pending)");
        } catch (e) {
          failBeside.push({ name: f.name, error: (e && e.message) || String(e) });
        }
      }
      console.log("[gmic-studio-api] saveBeside →", savedNames, "ids=", resolvedIds, failBeside);
      if (!savedNames.length && failBeside.length) {
        // Fall through to importFiles if every saveBeside failed.
      } else if (savedNames.length) {
        var srcForStack = files[0] && files[0].photoId;
        if (resolvedIds.length) {
          await applyImportKeywordsToPhotos(resolvedIds);
        }
        if (resolvedIds.length && srcForStack) {
          await stackApplyResults(srcForStack, resolvedIds);
        }
        if (openFirst) {
          var openId = resolvedIds[0] || null;
          if (!openId) {
            openId = await resolvePhotoIdAfterSave(
              { name: savedNames[0] },
              files[0] && files[0].name,
              files[0] && files[0].photoId
            );
          }
          if (openId) {
            await openImportedPhoto(openId);
            if (resolvedIds.indexOf(openId) < 0) {
              resolvedIds.unshift(openId);
              metaPairs.push({ sourceId: files[0] && files[0].photoId, newId: openId });
            }
          } else {
            console.warn(
              "[gmic-studio-api] saveBeside OK but catalogue id not found yet — stay on source. names=",
              savedNames
            );
          }
        }
        await copyCaptureMetadataWhenSettled(metaPairs);
        if (srcForStack && resolvedIds.length) {
          await rememberBake(srcForStack, resolvedIds);
        }
        return {
          imported: savedNames.length,
          ids: resolvedIds,
          names: savedNames,
          errors: failBeside,
          via: "saveBeside",
        };
      }
    }

    if (api.library && api.library.importFiles) {
      var folder = resolveImportFolder(blobsAndNames[0] && blobsAndNames[0].photoId);
      var importOpts = {};
      var kw = parseImportKeywords(setting("importKeywords", "gmic, gmic-studio"));
      if (kw.length) importOpts.keywords = kw;
      // Safelight: folder is a plain project-relative path ("" = root); creates missing segments.
      if (folder != null) importOpts.folder = folder;
      console.log(
        "[gmic-studio-api] importFiles →",
        folder === "" ? "(project root)" : folder || "(default)",
        files.map(function (f) { return f.name + " (" + f.data.size + "b)"; })
      );
      var result = await api.library.importFiles(files, importOpts);
      // API returns an array of { id, name } or { name, error } — not { photos: [...] }.
      var rows = Array.isArray(result) ? result : [];
      var ok = rows.filter(function (r) { return r && r.id && !r.error; });
      var fail = rows.filter(function (r) { return r && r.error; });
      var ids = ok.map(function (r) { return r.id; });
      console.log("[gmic-studio-api] import result", rows);

      if (!ids.length) {
        var msg = fail.map(function (f) { return f.error; }).filter(Boolean).join("; ");
        throw new Error(msg || "Import failed (no photo id returned)");
      }

      // Belt-and-suspenders: importFiles should already tag; re-apply if catalogue lagged.
      await applyImportKeywordsToPhotos(ids);

      var importSrcId = blobsAndNames[0] && blobsAndNames[0].photoId;
      if (importSrcId && ids.length) {
        await stackApplyResults(importSrcId, ids);
      }
      var nameToSource = Object.create(null);
      files.forEach(function (file) { nameToSource[file.name] = file.photoId; });
      await copyCaptureMetadataWhenSettled(ok.map(function (row) {
        return { sourceId: nameToSource[row.name] || importSrcId, newId: row.id };
      }));

      if (openFirst && ids[0]) {
        var opened = await openImportedPhoto(ids[0]);
        console.log("[gmic-studio-api] importFiles openFirst", ids[0], opened ? "ok" : "failed");
      }
      if (importSrcId && ids.length) {
        await rememberBake(importSrcId, ids);
      }
      return { imported: ids.length, ids: ids, errors: fail, via: "importFiles" };
    }

    // Fallback: download each
    files.forEach(function (file) {
      var url = URL.createObjectURL(file.data);
      var a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    });
    return { downloaded: files.length, ids: [] };
  }

  const theme = createTheme(api);
  const T = theme.T;
  const inputStyle = theme.inputStyle;
  const chipStyle = theme.chipStyle;
  const UiButton = theme.UiButton;
  const Labeled = theme.Labeled;
  const Mark = theme.Mark;
  const kit = theme.ui;
  const Slider = api.components && api.components.Slider;

  function parsePointXY(value) {
    var parts = String(value == null ? "50,50" : value).split(",");
    var x = Number(parts[0]);
    var y = Number(parts[1]);
    if (!Number.isFinite(x)) x = 50;
    if (!Number.isFinite(y)) y = 50;
    return {
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    };
  }

  function formatPointXY(x, y) {
    return (Math.round(x * 100) / 100) + "," + (Math.round(y * 100) / 100);
  }

  /** Client coords → image % using the rendered <img> box (includes CSS transform). */
  function clientToImagePercent(clientX, clientY, imgEl) {
    if (!imgEl) return null;
    var r = imgEl.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return {
      x: Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)),
      y: Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100)),
    };
  }

  /**
   * G'MIC-Qt baked-in preview chrome — Studio has its own View/Grid/wipe.
   * Still sent in buildArgs (defaults) so command arity never shifts.
   */
  function isHostPreviewChrome(param) {
    if (!param) return false;
    var key = String(param.key || "").toLowerCase();
    var label = String(param.label || "").replace(/\s+/g, " ").trim();
    var lab = label.toLowerCase();

    // Exact / near-exact G'MIC-Qt preview controls (catalogue keys).
    if (/^preview_type_\d+$/.test(key)) return true;
    if (/^preview_split_\d+$/.test(key)) return true;
    if (/^preview_shows_\d+$/.test(key)) return true;

    if (/^preview type$/i.test(label)) return true;
    if (/^preview split$/i.test(label)) return true;
    if (/^preview shows$/i.test(label)) return true;
    if (/^tiled preview$/i.test(label)) return true;
    if (/^preview precision$/i.test(label)) return true;

    // Notes that only describe G'MIC-Qt's host preview.
    if (param.type === "note") {
      if (/gmic'?s preview is inaccurate/i.test(label)) return true;
      if (/do not rely too much on the preview/i.test(label)) return true;
      if (/preview will not show the final result accurately/i.test(label)) return true;
      if (/preview is fixed to lowest quality/i.test(label)) return true;
      if (/^preview$/i.test(label) || /^preview setting$/i.test(label)) return true;
      if (/apercu grille\s*\/\s*preview grid/i.test(lab)) return true;
    }
    return false;
  }

  function pointParamsOf(filter) {
    return (filter && filter.params ? filter.params : []).filter(function (p) {
      return p.type === "point" && !isHostPreviewChrome(p);
    });
  }

  /**
   * True when a choice value means “use another image from the stack”
   * (G'MIC-Qt Other/Top/Bottom Layer modes). Generic for all such filters.
   */
  function labelWantsSecondImage(label) {
    var s = String(label || "").trim();
    if (!s) return false;
    if (/other\s*layer/i.test(s)) return true;
    if (/\((top|bottom)\s*layer\)/i.test(s)) return true; // e.g. User-Defined (Bottom Layer)
    if (/^(top|bottom)\s*layer$/i.test(s)) return true;
    if (/mask as bottom layer/i.test(s)) return true;
    if (/opaque regions on top layer/i.test(s)) return true;
    if (/custom \(top layer\)/i.test(s)) return true;
    if (/custom layers/i.test(s)) return true;
    return false;
  }

  /** True when the filter's current choices require a 2nd Library photo. */
  function wantsSecondLayer(filter, values) {
    var params = (filter && filter.params) || [];
    for (var i = 0; i < params.length; i++) {
      var p = params[i];
      if (p.type !== "choice" || !p.choices || !p.choices.length) continue;
      var idx = values && values[p.key] != null ? Number(values[p.key]) : Number(p.default);
      if (!Number.isFinite(idx)) idx = 0;
      if (labelWantsSecondImage(p.choices[idx])) return true;
    }
    return false;
  }

  /**
   * Photos to *apply* on. `backId` (Other Layer input) is never a target.
   */
  function applyTargetIds(selectedIds, backId) {
    var ids = Array.isArray(selectedIds) ? selectedIds.slice() : [];
    if (!backId) return ids;
    var targets = ids.filter(function (id) { return id && id !== backId; });
    return targets.length ? targets : ids.slice(0, 1);
  }

  function ParamControl(props) {
    var param = props.param;
    var value = props.value;
    var onChange = props.onChange;
    var id = "p-" + param.key;

    if (param.type === "hidden") return null;
    // Strip G'MIC-Qt Preview Type / Split / notes — Studio owns before/after View.
    if (isHostPreviewChrome(param)) return null;

    if (param.type === "separator") {
      return React.createElement("hr", {
        style: { border: "none", borderTop: "1px solid " + T.border, margin: "4px 0" },
      });
    }

    if (param.type === "note") {
      if (!param.label) return null;
      // Strip GUI chrome like "Description:" / author HTML leftovers.
      var noteText = String(param.label)
        .replace(/^Description:\s*/i, "")
        .replace(/^Author:\s*/i, "Author: ")
        .trim();
      if (!noteText) return null;
      var isMeta = /^Author:/i.test(noteText) || /Latest Update/i.test(noteText);
      if (kit.Text) {
        return React.createElement(
          "div",
          { style: { whiteSpace: "pre-wrap", opacity: isMeta ? 0.75 : 1 } },
          React.createElement(kit.Text, {
            size: isMeta ? "xs" : "sm",
            tone: "muted",
          }, noteText)
        );
      }
      return React.createElement("div", {
        style: {
          fontSize: isMeta ? T.textXs : T.textSm,
          color: T.textMuted,
          lineHeight: 1.35,
          whiteSpace: "pre-wrap",
          opacity: isMeta ? 0.75 : 1,
        },
      }, noteText);
    }

    if (param.type === "unsupported") {
      return React.createElement("div", { style: { fontSize: T.textSm, color: T.warning } },
        "Unsupported parameter: " + (param.label || "?"));
    }

    if (param.type === "bool") {
      if (kit.Checkbox) {
        return React.createElement(kit.Checkbox, {
          checked: !!value,
          label: param.label,
          onChange: function (checked) { onChange(checked); },
        });
      }
      return React.createElement(
        "label",
        { style: { display: "flex", alignItems: "center", gap: 8, fontSize: T.textSm, cursor: "pointer", color: T.text } },
        React.createElement("input", {
          type: "checkbox",
          checked: !!value,
          onChange: function (e) { onChange(e.target.checked); },
        }),
        param.label
      );
    }

    if (param.type === "choice" && param.choices) {
      var choiceIdx = Number(value);
      if (!Number.isFinite(choiceIdx)) choiceIdx = 0;
      var choiceLabel = String(param.choices[choiceIdx] || "");
      var layerChoice = labelWantsSecondImage(choiceLabel);
      var choiceControl = kit.Select
        ? React.createElement(kit.Select, {
            value: String(value),
            onChange: function (next) { onChange(Number(next)); },
            options: param.choices.map(function (c, i) {
              return { value: String(i), label: c };
            }),
            ariaLabel: param.label,
          })
        : React.createElement(
            "select",
            {
              value: String(value),
              onChange: function (e) { onChange(Number(e.target.value)); },
              style: inputStyle,
            },
            param.choices.map(function (c, i) {
              return React.createElement("option", { key: i, value: i }, c);
            })
          );
      return Labeled(
        param.label,
        React.createElement(
          "div",
          { style: { display: "flex", flexDirection: "column", gap: 6 } },
          choiceControl,
          layerChoice
            ? React.createElement(
                "div",
                {
                  style: {
                    fontSize: T.textSm,
                    color: T.warning,
                    lineHeight: 1.35,
                  },
                },
                "Needs a 2nd Library photo as the other layer (last selected). Apply only runs on the main photo(s)."
              )
            : null
        )
      );
    }

    if (param.type === "color") {
      // value is "R,G,B" or "R,G,B,A" — keep channel count (= arity) stable for G'MIC.
      // HTML color input is RGB-only; RGBA filters (Page Curl etc.) need a visible opacity control.
      var colorNeed = param.arity > 0 ? param.arity : 3;
      var parts = String(value || "0,0,0").split(",").map(function (n) {
        return Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
      });
      while (parts.length < colorNeed) parts.push(colorNeed === 4 && parts.length === 3 ? 255 : 0);
      if (parts.length > colorNeed) parts = parts.slice(0, colorNeed);
      var hex = "#" + parts.slice(0, 3).map(function (n) {
        var h = n.toString(16);
        return h.length === 1 ? "0" + h : h;
      }).join("");
      var hasAlpha = colorNeed >= 4;
      var alpha = hasAlpha ? parts[3] : 255;
      return Labeled(
        param.label + (hasAlpha ? " + opacity" : ""),
        React.createElement(
          "div",
          { style: { display: "flex", flexDirection: "column", gap: 6 } },
          React.createElement(
            "div",
            { style: { display: "flex", alignItems: "center", gap: 8 } },
            React.createElement("input", {
              type: "color",
              value: hex,
              onChange: function (e) {
                var h = e.target.value.replace("#", "");
                var rgb = [
                  parseInt(h.slice(0, 2), 16),
                  parseInt(h.slice(2, 4), 16),
                  parseInt(h.slice(4, 6), 16),
                ];
                // Picking a color implies you want it visible — bump alpha 0 → 255.
                var a = hasAlpha ? (parts[3] > 0 ? parts[3] : 255) : null;
                var next = hasAlpha ? rgb.concat([a]) : rgb;
                onChange(next.join(","));
              },
              style: {
                width: 48,
                height: 28,
                border: "none",
                background: "transparent",
                cursor: "pointer",
                opacity: hasAlpha ? Math.max(0.15, alpha / 255) : 1,
              },
            }),
            hasAlpha
              ? React.createElement(
                  "span",
                  {
                    style: {
                      fontSize: T.textSm,
                      color: "var(--color-text-muted)",
                      fontVariantNumeric: "tabular-nums",
                    },
                  },
                  Math.round((alpha / 255) * 100) + "% opaque"
                )
              : null
          ),
          hasAlpha
            ? React.createElement("input", {
                type: "range",
                min: 0,
                max: 255,
                step: 1,
                value: alpha,
                onChange: function (e) {
                  var next = parts.slice(0, 3).concat([Math.round(Number(e.target.value) || 0)]);
                  onChange(next.join(","));
                },
                style: { width: "100%" },
                title: "Opacity (0 = transparent, 255 = opaque)",
              })
            : null
        )
      );
    }

    if (param.type === "point") {
      var xy = parsePointXY(value);
      var active = !!props.active;
      function setXY(i, v) {
        var next = [xy.x, xy.y];
        next[i] = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
        onChange(formatPointXY(next[0], next[1]));
      }
      return Labeled(
        (active ? "● " : "○ ") + param.label + " (x, y %)",
        React.createElement(
          "div",
          { style: { display: "flex", gap: 6, alignItems: "center" } },
          [0, 1].map(function (i) {
            return React.createElement(DraftNumber, {
              key: i,
              step: 0.1,
              min: 0,
              max: 100,
              value: i === 0 ? xy.x : xy.y,
              onChange: function (n) { setXY(i, n); },
              onFocus: function () { if (props.onActivate) props.onActivate(); },
              style: Object.assign({}, inputStyle, {
                width: 70,
                borderColor: active ? "var(--color-accent)" : undefined,
              }),
            });
          }),
          React.createElement(
            "span",
            {
              style: {
                fontSize: T.textXs,
                color: "var(--color-text-muted)",
                whiteSpace: "nowrap",
              },
            },
            "drag marker"
          )
        ),
        {
          style: active
            ? {
                padding: "6px 8px",
                borderRadius: 6,
                border: "1px solid var(--color-accent)",
                background: "var(--color-surface-2)",
              }
            : {
                padding: "6px 8px",
                borderRadius: 6,
                border: "1px solid transparent",
                cursor: "pointer",
              },
          onClick: function () { if (props.onActivate) props.onActivate(); },
        }
      );
    }

    if (param.type === "text") {
      var textValue = value == null ? "" : String(value);
      var textControl = kit.TextInput
        ? React.createElement(kit.TextInput, {
            value: textValue,
            onChange: function (next) { onChange(next); },
            ariaLabel: param.label,
          })
        : React.createElement("input", {
            type: "text",
            value: textValue,
            onChange: function (e) { onChange(e.target.value); },
            style: inputStyle,
          });
      return Labeled(param.label, textControl);
    }

    var min = param.min != null ? param.min : 0;
    var max = param.max != null ? param.max : 100;
    var step = param.step != null ? param.step : (param.type === "int" ? 1 : 0.1);

    if (Slider) {
      return React.createElement(Slider, {
        label: param.label,
        value: Number(value),
        min: min,
        max: max,
        step: step,
        onChange: function (v) { onChange(param.type === "int" ? Math.round(v) : v); },
      });
    }

    return React.createElement(
      "div",
      { style: { display: "flex", flexDirection: "column", gap: 4 } },
      React.createElement(
        "div",
        { style: { display: "flex", justifyContent: "space-between", fontSize: T.textSm } },
        React.createElement("label", { htmlFor: id }, param.label),
        React.createElement("span", { style: { opacity: 0.7, fontVariantNumeric: "tabular-nums" } }, value)
      ),
      React.createElement("input", {
        id: id,
        type: "range",
        min: min,
        max: max,
        step: step,
        value: Number(value),
        onChange: function (e) {
          var n = Number(e.target.value);
          onChange(param.type === "int" ? Math.round(n) : n);
        },
        style: { width: "100%" },
      })
    );
  }

  function defaultsFor(filter) {
    var d = {};
    ((filter && filter.params) || []).forEach(function (p) { d[p.key] = p.default; });
    return d;
  }

  function developPhotoId() {
    try {
      var store = api.stores && api.stores.useDevelopStore;
      if (!store || typeof store.getState !== "function") return "";
      var st = store.getState();
      return st && st.photoId ? String(st.photoId) : "";
    } catch (e) {
      return "";
    }
  }

  /** Develop photo when one is open; otherwise the Library photo Studio is working on. */
  function targetPhotoId() {
    return developPhotoId() || getActivePhotoId() || (getSelectedPhotoIds()[0] || "");
  }

  /**
   * Photo whose bake recipes the panel shows.
   * Prefer Library focus/selection. developPhotoId() stays on the last Develop
   * photo while you click others in the grid — that made one bake list stick
   * to every photo.
   */
  function bakeHistoryPhotoId() {
    var active = getActivePhotoId();
    var selected = getSelectedPhotoIds();
    if (active && selected.indexOf(active) >= 0) return active;
    if (selected.length === 1) return selected[0];
    if (active) return active;
    if (selected[0]) return selected[0];
    return developPhotoId() || "";
  }

  function bytesToB64(bytes) {
    var chunk = 0x8000;
    var parts = [];
    for (var i = 0; i < bytes.length; i += chunk) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)));
    }
    return btoa(parts.join(""));
  }

  function b64ToBlob(b64, type) {
    var bin = atob(String(b64 || "").replace(/\s/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: type || "image/png" });
  }

  /** Image Layers stores 8-bit PNG. Cap the long edge so the shared variable stays small. */
  async function blobToPngBase64(blob) {
    var bmp = await createImageBitmap(blob);
    var w = bmp.width;
    var h = bmp.height;
    var longEdge = Math.max(w, h);
    if (longEdge > LAYER_LONG_EDGE) {
      var scale = LAYER_LONG_EDGE / longEdge;
      w = Math.max(1, Math.round(w * scale));
      h = Math.max(1, Math.round(h * scale));
    }
    var canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
    if (typeof bmp.close === "function") bmp.close();
    var pngBlob = await new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) {
        if (b) resolve(b);
        else reject(new Error("Could not encode a PNG for Image Layers"));
      }, "image/png");
    });
    return bytesToB64(new Uint8Array(await pngBlob.arrayBuffer()));
  }

  function pushLayerInbox(item) {
    if (!api.variables || typeof api.variables.set !== "function") {
      throw new Error("Shared variables need Safelight 3.0.1+.");
    }
    if (typeof api.variables.update === "function") {
      api.variables.update(LAYERS_INBOX, function (cur) {
        var list = Array.isArray(cur) ? cur.slice() : [];
        list.push(item);
        return list;
      });
      return;
    }
    api.variables.set(LAYERS_INBOX, [item]);
  }

  if (api.variables && typeof api.variables.register === "function") {
    api.variables.register(LAYERS_INBOX, {
      initial: [],
      description: "Queue of PNG layers G'MIC Studio sends to Image Layers.",
    });
    api.variables.register(LAYERS_OFFER, {
      initial: null,
      description: "Layer or current look Image Layers offers to G'MIC Studio.",
    });
    api.variables.register(LAYERS_ALIVE, {
      initial: false,
      description: "True while the Image Layers extension is active.",
    });
  }

  function variableValue(snap) {
    if (snap && Object.prototype.hasOwnProperty.call(snap, "value")) return snap.value;
    return snap;
  }

  function imageLayersActive() {
    try {
      if (!api.variables || typeof api.variables.get !== "function") return false;
      return variableValue(api.variables.get(LAYERS_ALIVE)) === true;
    } catch (e) {
      return false;
    }
  }

  function GmicStudioView() {
    const [bridge, setBridge] = useState({ status: "checking", message: "…" });
    const [filters, setFilters] = useState([]);
    const [category, setCategory] = useState(function () {
      try { return loadFilterMemory().lastCategory || FAVORITES_CAT; } catch (e) { return FAVORITES_CAT; }
    });
    const [search, setSearch] = useState("");
    const [selectedId, setSelectedId] = useState(function () {
      try { return loadFilterMemory().lastFilterId || null; } catch (e) { return null; }
    });
    const [favoriteIds, setFavoriteIds] = useState(function () { return loadFavorites(); });
    const [newFilterIds, setNewFilterIds] = useState(function () { return loadNewFilterIds(); });
    const filterListRef = useRef(null);
    const scriptFileRef = useRef(null);
    // null until hydrated from memory — prevents saving {} over real params on remount.
    const [values, setValues] = useState(null);
    const [busy, setBusy] = useState(false);
    const [sourceUrl, setSourceUrl] = useState(null);
    const [filterUrl, setFilterUrl] = useState(null);
    const [previewKind, setPreviewKind] = useState("none"); // none | source | filter
    const [previewMode, setPreviewMode] = useState(function () { return loadPreviewMode(); });
    const [splitPos, setSplitPos] = useState(50); // before/after wipe % (G'MIC-Qt slider)
    const [previewZoom, setPreviewZoom] = useState(1); // 1 = fit-to-stage; >1 zooms in
    const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 });
    const [activePointKey, setActivePointKey] = useState(null);
    const [stageSize, setStageSize] = useState({ w: 640, h: 480 });
    const [fitBox, setFitBox] = useState({ w: 0, h: 0 }); // display size at zoom=1
    const [gridOn, setGridOn] = useState(function () { return loadGridPrefs().on; });
    const [gridSizePx, setGridSizePx] = useState(function () { return loadGridPrefs().sizePx; });
    const [status, setStatus] = useState("");
    const [selCount, setSelCount] = useState(0);
    const [labOpen, setLabOpen] = useState(false);
    const [labResults, setLabResults] = useState([]); // { label, values, url }
    const [labVaryOn, setLabVaryOn] = useState(null); // { [key]: bool } or null → adapter defaults
    const [labProgress, setLabProgress] = useState("");
    const [layerFrontId, setLayerFrontId] = useState(function () { return loadLayerPrefs().front; });
    const [layerBackId, setLayerBackId] = useState(function () { return loadLayerPrefs().back; });
    const [layerSwap, setLayerSwap] = useState(false);
    const [filterStack, setFilterStack] = useState(function () { return loadFilterStack(); });
    const [stackEditSlotId, setStackEditSlotId] = useState(null);
    const [stackTemplates, setStackTemplates] = useState(function () { return loadStackTemplates(); });
    const [templateName, setTemplateName] = useState("");
    const [renameTplId, setRenameTplId] = useState(null);
    const [renameDraft, setRenameDraft] = useState("");
    const [keepExif, setKeepExif] = useState(function () { return keepExifOn(); });
    const [bakeEntries, setBakeEntries] = useState([]);
    const [bakePhotoId, setBakePhotoId] = useState("");
    const [layerOffer, setLayerOffer] = useState(null);
    const [layersPresent, setLayersPresent] = useState(imageLayersActive);
    useEffect(function () {
      if (!api.variables || typeof api.variables.subscribe !== "function") return undefined;
      var offOffer = api.variables.subscribe(LAYERS_OFFER, function (snap) {
        var value = variableValue(snap);
        setLayerOffer(value && typeof value === "object" ? value : null);
      });
      var offAlive = api.variables.subscribe(LAYERS_ALIVE, function (snap) {
        setLayersPresent(variableValue(snap) === true);
      });
      return function () {
        if (typeof offOffer === "function") offOffer();
        if (typeof offAlive === "function") offAlive();
      };
    }, []);
    const filterStackRef = useRef(filterStack);
    const layerSelKeyRef = useRef("");
    const abortRef = useRef(null);
    const sourceUrlRef = useRef(null);
    const filterUrlRef = useRef(null);
    const previewImgRef = useRef(null);
    const previewStageRef = useRef(null);
    const previewKindRef = useRef("none");
    const previewGenRef = useRef(0);
    const previewDragRef = useRef(null); // { kind:'pan'|'point', ... }
    const lastSourceIdRef = useRef("");
    const bakeSrcRef = useRef("");
    const busyRef = useRef(false);
    /** Photo id locked for the whole Apply/batch — filmstrip cannot re-target import. */
    const applyLockRef = useRef("");
    const selectedRef = useRef(null);
    const valuesRef = useRef({});
    const autoTimerRef = useRef(null);
    const skipAutoOnceRef = useRef(false);
    const imgNatRef = useRef({ w: 0, h: 0 });

    // Active display URL: filter result when available & selected, else source.
    const previewUrl =
      previewKind === "filter" && filterUrl ? filterUrl : sourceUrl || filterUrl;
    const canCompare = !!(sourceUrl && filterUrl);

    function measureStage() {
      var el = previewStageRef.current;
      if (!el) return { w: Math.max(1, stageSize.w), h: Math.max(1, stageSize.h) };
      return { w: Math.max(1, el.clientWidth), h: Math.max(1, el.clientHeight) };
    }

    function applyFitLayout(natW, natH, stage) {
      var st = stage || measureStage();
      setStageSize(st);
      if (!(natW > 0) || !(natH > 0)) return;
      imgNatRef.current = { w: natW, h: natH };
      setFitBox(computeFitSize(natW, natH, st.w, st.h));
    }

    function resetPreviewView() {
      var img = previewImgRef.current;
      var nw = (img && img.naturalWidth) || imgNatRef.current.w;
      var nh = (img && img.naturalHeight) || imgNatRef.current.h;
      applyFitLayout(nw, nh, measureStage());
      setPreviewZoom(1);
      setPreviewPan({ x: 0, y: 0 });
    }

    function setZoomLevel(z) {
      var next = Math.max(1, Math.min(8, Math.round(Number(z) * 100) / 100));
      setPreviewZoom(next);
      if (next <= 1) setPreviewPan({ x: 0, y: 0 });
    }

    function bumpZoom(factor, pivot) {
      setPreviewZoom(function (z) {
        var next = Math.max(1, Math.min(8, Math.round(z * factor * 100) / 100));
        if (next <= 1) setPreviewPan({ x: 0, y: 0 });
        return next;
      });
      void pivot;
    }

    function setGridEnabled(on) {
      setGridOn(!!on);
      saveGridPrefs({ on: !!on, sizePx: gridSizePx });
    }

    function setGridSize(px) {
      var next = Math.max(GRID_PX_MIN, Math.min(GRID_PX_MAX, Math.round(Number(px) || GRID_PX_DEFAULT)));
      setGridSizePx(next);
      saveGridPrefs({ on: gridOn, sizePx: next });
    }

    function stopChromeEvent(e) {
      e.stopPropagation();
    }

    const selected = useMemo(function () {
      return filters.find(function (f) { return f.id === selectedId; }) || null;
    }, [filters, selectedId]);

    const labAdapter = useMemo(function () {
      return adapterForFilter(selected);
    }, [selected]);

    const pointParams = useMemo(function () {
      return pointParamsOf(selected);
    }, [selected]);

    selectedRef.current = selected;
    valuesRef.current = values || {};
    busyRef.current = busy;
    previewKindRef.current = previewKind;
    filterStackRef.current = filterStack;

    useEffect(function () {
      saveFilterStack(filterStack);
    }, [filterStack]);

    // Keep the active stack slot's param values in sync while editing that slot.
    // Never rewrite filter identity here — picking another filter clears stackEditSlotId.
    useEffect(function () {
      if (!stackEditSlotId || values == null) return;
      var snap = JSON.stringify(values);
      setFilterStack(function (prev) {
        var changed = false;
        var next = prev.map(function (step) {
          if (!step || step.slotId !== stackEditSlotId) return step;
          // Guard: only sync when the catalogue selection still matches this slot.
          if (selectedId && step.filterId && step.filterId !== selectedId) return step;
          if (JSON.stringify(step.values || {}) === snap) return step;
          changed = true;
          return Object.assign({}, step, { values: cloneValues(values) });
        });
        return changed ? next : prev;
      });
    }, [values, stackEditSlotId, selectedId]);

    // Reset Lab vary toggles when switching to another Lab-capable filter.
    useEffect(function () {
      setLabVaryOn(null);
      setLabResults(function (prev) {
        prev.forEach(function (r) {
          if (r && r.url) try { URL.revokeObjectURL(r.url); } catch (e) { /* ignore */ }
        });
        return [];
      });
      setLabProgress("");
    }, [selected && selected.id]);

    const favoriteSet = useMemo(function () {
      var s = Object.create(null);
      favoriteIds.forEach(function (id) { s[id] = true; });
      return s;
    }, [favoriteIds]);

    const newFilterSet = useMemo(function () {
      var s = Object.create(null);
      newFilterIds.forEach(function (id) { s[id] = true; });
      return s;
    }, [newFilterIds]);

    const categories = useMemo(function () {
      const set = new Set(filters.map(function (f) { return f.category || "Other"; }));
      // Favorites + New first, then All, then A–Z categories.
      return [FAVORITES_CAT, NEW_CAT, "All"].concat(Array.from(set).sort());
    }, [filters]);

    const visible = useMemo(function () {
      var list;
      var byId = Object.create(null);
      filters.forEach(function (f) { byId[f.id] = f; });
      if (category === FAVORITES_CAT) {
        list = favoriteIds.map(function (id) { return byId[id]; }).filter(Boolean);
      } else if (category === NEW_CAT) {
        list = newFilterIds.map(function (id) { return byId[id]; }).filter(Boolean);
      } else {
        list = filters;
        if (category !== "All") list = list.filter(function (f) { return f.category === category; });
      }
      if (search.trim()) {
        var q = search.trim().toLowerCase();
        list = list.filter(function (f) {
          return f.name.toLowerCase().indexOf(q) >= 0 ||
            f.id.toLowerCase().indexOf(q) >= 0 ||
            (f.command || "").toLowerCase().indexOf(q) >= 0;
        });
      }
      return list;
    }, [filters, category, search, favoriteIds, newFilterIds]);

    function toggleFavorite(filterId, e) {
      if (e) {
        e.stopPropagation();
        e.preventDefault();
      }
      if (!filterId) return;
      setFavoriteIds(function (prev) {
        var next;
        if (prev.indexOf(filterId) >= 0) {
          next = prev.filter(function (id) { return id !== filterId; });
        } else {
          next = [filterId].concat(prev);
        }
        saveFavorites(next);
        return next;
      });
    }

    function revokeUrl(ref, setter) {
      if (ref.current) {
        try { URL.revokeObjectURL(ref.current); } catch (e) { /* ignore */ }
        ref.current = null;
      }
      setter(null);
    }

    function setLayerUrl(which, blob) {
      var ref = which === "source" ? sourceUrlRef : filterUrlRef;
      var setter = which === "source" ? setSourceUrl : setFilterUrl;
      if (ref.current) {
        try { URL.revokeObjectURL(ref.current); } catch (e) { /* ignore */ }
      }
      var url = blob ? URL.createObjectURL(blob) : null;
      ref.current = url;
      setter(url);
      return url;
    }

    function showPreview(blob, kind, opts) {
      opts = opts || {};
      var k = kind || (blob ? "filter" : "none");
      if (k === "none" || !blob) {
        revokeUrl(sourceUrlRef, setSourceUrl);
        revokeUrl(filterUrlRef, setFilterUrl);
        setPreviewKind("none");
        previewKindRef.current = "none";
        if (opts.resetView) resetPreviewView();
        return;
      }
      if (k === "source") {
        setLayerUrl("source", blob);
        // New photo → drop old filter result so compare modes don't mix shots.
        if (opts.resetView) revokeUrl(filterUrlRef, setFilterUrl);
        // Keep showing filter if one is on screen and this is a background refresh.
        if (opts.resetView || previewKindRef.current !== "filter" || !filterUrlRef.current) {
          setPreviewKind("source");
          previewKindRef.current = "source";
        }
      } else {
        setLayerUrl("filter", blob);
        setPreviewKind("filter");
        previewKindRef.current = "filter";
      }
      // Don't reset zoom on every filter preview refresh — breaks point dragging.
      if (opts.resetView) resetPreviewView();
    }

    function setPreviewModeId(id) {
      var next = PREVIEW_MODES.some(function (m) { return m.id === id; }) ? id : "full";
      setPreviewMode(next);
      savePreviewMode(next);
    }

    async function loadSourcePreview() {
      if (busyRef.current) return;
      var ids = getSelectedPhotoIds();
      var photoId = ids[0] || "";
      if (!photoId) {
        lastSourceIdRef.current = "";
        if (previewKindRef.current === "source" || previewKindRef.current === "none") {
          showPreview(null, "none");
          setStatus("Select a photo in Library (or open one in Develop)");
        }
        return;
      }
      lastSourceIdRef.current = photoId;
      var gen = ++previewGenRef.current;
      try {
        var photo = photoRecordForId(photoId);
        var blob = null;
        // Fast path: thumbnail so the chosen photo is visible immediately.
        if (photo && photo.thumbnailUrl) {
          try {
            if (api.catalog && api.catalog.requestThumbnail) api.catalog.requestThumbnail(photoId);
            var th = await fetch(photo.thumbnailUrl);
            if (th.ok) blob = await th.blob();
          } catch (e) {}
        }
        if (!blob) {
          var edge = maxEdge("preview") || 1024;
          blob = await blobForPhotoId(photoId, edge);
        }
        if (gen !== previewGenRef.current) return;
        // Don't overwrite a fresher filter preview.
        if (previewKindRef.current === "filter" && busyRef.current) return;
        showPreview(blob, "source", { resetView: true });
        var label =
          (photo && (photo.filename || photo.name || photo.displayName)) ||
          String(photoId).slice(0, 10);
        setStatus("Selected photo · " + label);
      } catch (err) {
        if (gen !== previewGenRef.current) return;
        console.warn("[gmic-studio-api] loadSourcePreview", err);
        setStatus("Could not load selected photo: " + (err && err.message ? err.message : err));
      }
    }

    async function connect(force) {
      setBridge({ status: "checking", message: force ? "Reloading catalogue… (can take 1–2 min)" : "Connecting…" });
      var h = await checkBridge();
      if (!h.ok) {
        var setupHint = h.needsSetup || (h.error && /not set up|No gmic|allowed yet/i.test(h.error))
          ? " · use Find G'MIC below"
          : "";
        setBridge({ status: "error", message: (h.error || "G'MIC unavailable") + setupHint });
        return;
      }
      var ver = (h.gmic && h.gmic.version) || "";
      var base = h.gmic && h.gmic.available
        ? ("api.programs · gmic " + (ver || "ready"))
        : "api.programs · gmic not responding";
      setBridge({ status: h.gmic && h.gmic.available ? "ok" : "warn", message: base + " · loading filters…" });

      var cat = await loadFilters(force);
      setFilters(cat.filters);
      var markedNew = noteCatalogueFilters(cat.filters || []);
      setNewFilterIds(markedNew);
      if (cat.filters.length) {
        var mem = loadFilterMemory();
        var keep =
          (mem.lastFilterId && cat.filters.find(function (f) { return f.id === mem.lastFilterId; })) ||
          (selectedId && cat.filters.find(function (f) { return f.id === selectedId; })) ||
          cat.filters[0];
        skipAutoOnceRef.current = true; // restore shouldn't instantly fire a long G'MIC job
        // Restore category so the last filter is visible in the list.
        var catName = mem.lastCategory || FAVORITES_CAT;
        if (force && markedNew.length) {
          catName = NEW_CAT;
        } else if (catName === NEW_CAT && !markedNew.length) {
          catName = FAVORITES_CAT;
        } else if (catName !== "All" && catName !== FAVORITES_CAT && catName !== NEW_CAT) {
          var hasCat = cat.filters.some(function (f) { return f.category === catName; });
          if (!hasCat) catName = keep.category || "All";
        }
        setCategory(catName);
        setSelectedId(keep.id);
        setValues(valuesFor(keep));
        saveFilterMemory(keep.id, valuesFor(keep), catName);
      }
      if (cat.source === "error") {
        setBridge({ status: "error", message: base + " · filters failed: " + cat.warning });
      } else {
        var srcLabel =
          cat.source === "builtin" ? "built-in set"
          : cat.source === "update-file" ? "update file"
          : cat.source === "parse_gui" ? "parse_gui"
          : cat.source === "cache" ? "cached catalogue"
          : "live catalogue";
        var customN = (cat.userScripts && cat.userScripts.count) || 0;
        setBridge({
          status: cat.source === "builtin" ? "warn" : "ok",
          message:
            base +
            " · " +
            cat.count +
            " filters (" +
            srcLabel +
            ")" +
            (customN ? " · " + customN + " custom" : "") +
            (markedNew.length ? " · " + markedNew.length + " new" : ""),
        });
        if (cat.warning) console.warn("[gmic-studio-api]", cat.warning);
      }
    }

    useEffect(function () {
      connect(false);
      loadSourcePreview();
      return function () {
        if (abortRef.current) abortRef.current.abort();
        if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
        if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
        if (filterUrlRef.current) URL.revokeObjectURL(filterUrlRef.current);
        // Flush params on leave so remount doesn't restore a stale empty save.
        try {
          var id = selectedRef.current && selectedRef.current.id;
          var vals = valuesRef.current;
          if (id && vals && Object.keys(vals).length) {
            saveFilterMemory(id, vals, category);
          }
          saveLayerPrefs(layerFrontId, layerBackId);
        } catch (e) { /* ignore */ }
      };
    }, []);

    // Restore remembered params when switching filters (do not wipe the source preview).
    useEffect(function () {
      if (!selected) return;
      skipAutoOnceRef.current = true;
      setValues(valuesFor(selected));
      var pts = pointParamsOf(selected);
      setActivePointKey(pts.length ? pts[0].key : null);
      resetPreviewView();
    }, [selectedId]);

    // Keep fit size in sync with split-screen / window resizes.
    useEffect(function () {
      var el = previewStageRef.current;
      if (!el) return;
      function read() {
        var st = { w: Math.max(1, el.clientWidth), h: Math.max(1, el.clientHeight) };
        setStageSize(st);
        var nat = imgNatRef.current;
        if (nat.w > 0 && nat.h > 0) {
          setFitBox(computeFitSize(nat.w, nat.h, st.w, st.h));
        }
      }
      read();
      if (typeof ResizeObserver !== "function") return undefined;
      var ro = new ResizeObserver(read);
      ro.observe(el);
      return function () { ro.disconnect(); };
    }, [previewUrl]);

    // Persist filter + slider values + category (skip until hydrated — avoids wiping memory).
    useEffect(function () {
      if (!selectedId || values == null) return;
      saveFilterMemory(selectedId, values, category);
    }, [selectedId, values, category]);

    // Persist Other-Layer front/back across module leave/return.
    useEffect(function () {
      saveLayerPrefs(layerFrontId, layerBackId);
    }, [layerFrontId, layerBackId]);

    // Scroll the restored/selected filter into view.
    useEffect(function () {
      if (!selectedId || !filterListRef.current) return;
      var nodes = filterListRef.current.querySelectorAll("[data-filter-id]");
      var el = null;
      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i].getAttribute("data-filter-id") === selectedId) {
          el = nodes[i];
          break;
        }
      }
      if (el && typeof el.scrollIntoView === "function") {
        try { el.scrollIntoView({ block: "nearest" }); } catch (e2) { el.scrollIntoView(); }
      }
    }, [selectedId, filters, category]);

    async function importScriptFile(file) {
      setStatus("Custom script import is not available in this build yet.");
    }

    async function findGmicProgram() {
      if (!programsBackend) {
        setStatus("api.programs unavailable");
        return;
      }
      setBusy(true);
      setStatus("Looking for gmic…");
      try {
        var found = await programsBackend.locateGmic();
        if (!found) {
          setStatus("gmic not found / not allowed — try Choose…");
          setBridge({ status: "error", message: "gmic not found — Choose… the binary" });
          return;
        }
        setStatus("Allowed · " + (found.path || found.name || "gmic"));
        await connect(true);
      } catch (err) {
        setStatus("Find G'MIC failed: " + (err && err.message ? err.message : err));
      } finally {
        setBusy(false);
      }
    }

    async function chooseGmicProgram() {
      if (!programsBackend) {
        setStatus("api.programs unavailable");
        return;
      }
      setBusy(true);
      setStatus("Choose gmic…");
      try {
        var current = await programsBackend.getProgram();
        var picked = await programsBackend.pickGmic(current && current.token);
        if (!picked) {
          setStatus("Cancelled");
          return;
        }
        setStatus("Allowed · " + (picked.path || picked.name || "gmic"));
        await connect(true);
      } catch (err) {
        setStatus("Choose G'MIC failed: " + (err && err.message ? err.message : err));
      } finally {
        setBusy(false);
      }
    }

    async function updateGmicFilters() {
      if (!programsBackend) return;
      setBusy(true);
      setStatus("gmic update…");
      try {
        await programsBackend.updateFilters();
        await connect(true);
        setStatus("Filter list updated");
      } catch (err) {
        setStatus("Update failed: " + (err && err.message ? err.message : err));
      } finally {
        setBusy(false);
      }
    }

    /**
     * Front/back for G'MIC "Other Layer".
     * Source of truth: Library selection (1st + last). If the detached window
     * loses multi-select, fall back to the last remembered pair.
     */
    function resolveLayerIds() {
      var ids = getSelectedPhotoIds();
      var active = getActivePhotoId();
      var front = "";
      var back = "";
      var source = "none";

      if (ids.length >= 2) {
        front = ids[0];
        back = ids[ids.length - 1];
        if (back === front) {
          for (var i = 1; i < ids.length; i++) {
            if (ids[i] !== front) { back = ids[i]; break; }
          }
        }
        source = "selection";
      } else if (layerFrontId && layerBackId && layerFrontId !== layerBackId) {
        front = layerFrontId;
        back = layerBackId;
        source = "memory";
      } else if (ids.length === 1 && layerBackId && layerBackId !== ids[0]) {
        front = ids[0];
        back = layerBackId;
        source = "mixed";
      }

      if (layerSwap && front && back) {
        var tmp = front;
        front = back;
        back = tmp;
      }
      if (back && back === front) back = "";
      return { front: front, back: back, selected: ids, active: active, source: source };
    }

    function photoLabel(id) {
      return photoLabelQuick(id);
    }

    function photoThumbUrl(id) {
      var p = photoRecordForId(id);
      if (p && p.thumbnailUrl) {
        try {
          if (api.catalog && api.catalog.requestThumbnail) api.catalog.requestThumbnail(id);
        } catch (e) { /* ignore */ }
        return p.thumbnailUrl;
      }
      return "";
    }

    // Live Library selection: count + keep Other-Layer pair in sync.
    useEffect(function () {
      function tick() {
        try {
          var lockId = applyLockRef.current ? String(applyLockRef.current) : "";
          if (lockId) {
            var lockedIds = getSelectedPhotoIds();
            var activeLock = getActivePhotoId() || "";
            if (
              activeLock !== lockId ||
              lockedIds.length !== 1 ||
              String(lockedIds[0] || "") !== lockId
            ) {
              forceSelectPhoto(lockId);
              setStatus("Apply running — photo locked until done");
            }
            setSelCount(1);
            return;
          }
          var ids = getSelectedPhotoIds();
          setSelCount(ids.length);
          var id = ids[0] || "";
          if (id !== lastSourceIdRef.current) {
            void loadSourcePreview();
          }
          var bakeSrc = bakeHistoryPhotoId();
          if (bakeSrc !== bakeSrcRef.current) {
            bakeSrcRef.current = bakeSrc;
            setBakePhotoId(bakeSrc);
            // Clear immediately so photo B never keeps showing photo A's recipes.
            setBakeEntries([]);
            if (bakeSrc) {
              ensurePhotoStackVisible(bakeSrc);
              void bakeHistory.load(bakeSrc).then(function (doc) {
                if (bakeSrcRef.current !== bakeSrc) return;
                setBakeEntries((doc && doc.entries) || []);
              });
            }
          }
          var key = ids.join("|");
          if (key !== layerSelKeyRef.current) {
            layerSelKeyRef.current = key;
            setLayerSwap(false);
          }
          if (ids.length >= 2) {
            var f = ids[0];
            var b = ids[ids.length - 1];
            if (b === f) {
              for (var i = 1; i < ids.length; i++) {
                if (ids[i] !== f) { b = ids[i]; break; }
              }
            }
            if (f && b && f !== b) {
              setLayerFrontId(f);
              setLayerBackId(b);
            }
          }
        } catch (e) {
          setSelCount(0);
        }
      }
      tick();
      var t = setInterval(tick, 800);
      var unsub = null;
      try {
        var store = api.stores && api.stores.useCatalogStore;
        if (store && typeof store.subscribe === "function") {
          unsub = store.subscribe(function () { tick(); });
        }
      } catch (e) { /* ignore */ }
      return function () {
        clearInterval(t);
        if (typeof unsub === "function") unsub();
      };
    }, []);

    // Auto-preview after idle delay (settings; 0 = off).
    useEffect(function () {
      if (autoTimerRef.current) {
        clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      if (!selected || selected.unsupported || values == null) return;
      if (skipAutoOnceRef.current) {
        skipAutoOnceRef.current = false;
        return;
      }
      var delaySec = Number(setting("autoPreviewDelaySec", 10));
      if (!Number.isFinite(delaySec) || delaySec <= 0) return;
      autoTimerRef.current = setTimeout(function () {
        autoTimerRef.current = null;
        void run(false, { auto: true });
      }, Math.round(delaySec * 1000));
      return function () {
        if (autoTimerRef.current) {
          clearTimeout(autoTimerRef.current);
          autoTimerRef.current = null;
        }
      };
    }, [selectedId, values]);

    function setParam(key, v) {
      setValues(function (prev) {
        var next = Object.assign({}, prev || {});
        next[key] = v;
        return next;
      });
    }

    function stop() {
      if (autoTimerRef.current) {
        clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      if (abortRef.current) abortRef.current.abort();
      // Capture can't always be aborted — force UI unlock so Preview isn't stuck.
      applyLockRef.current = "";
      setBusy(false);
      busyRef.current = false;
      setStatus("Stopped");
      console.warn("[gmic-studio-api] stop — busy cleared");
    }

    function isAbort(err) {
      return err && (err.name === "AbortError" || /abort/i.test(String(err.message)));
    }

    function labOnlyKeys(adapter) {
      if (!adapter) return [];
      var on = labVaryOn;
      return (adapter.vary || [])
        .filter(function (spec) {
          if (on && Object.prototype.hasOwnProperty.call(on, spec.key)) return !!on[spec.key];
          return spec.enabled !== false && spec.mode !== "fixed";
        })
        .map(function (spec) { return spec.key; });
    }

    function clearLabResults() {
      setLabResults(function (prev) {
        prev.forEach(function (r) {
          if (r && r.url) try { URL.revokeObjectURL(r.url); } catch (e) { /* ignore */ }
        });
        return [];
      });
    }

    /**
     * Run Experiment Lab jobs through the existing bridge (validated command+args).
     * @param {'grid'|'random'} mode
     */
    async function runLabExperiment(mode) {
      var filter = selectedRef.current;
      var adapter = adapterForFilter(filter);
      if (!filter || !adapter) {
        setStatus("Experiment Lab: no adapter for this filter");
        return;
      }
      if (abortRef.current) abortRef.current.abort();
      var ac = new AbortController();
      abortRef.current = ac;
      setBusy(true);
      busyRef.current = true;
      clearLabResults();
      setLabOpen(true);

      var onlyKeys = labOnlyKeys(adapter);
      var built =
        mode === "random"
          ? buildRandomJobs(adapter, filter, { onlyKeys: onlyKeys, baseValues: valuesRef.current })
          : buildGridJobs(adapter, filter, { onlyKeys: onlyKeys, baseValues: valuesRef.current });
      var jobs = built.jobs || [];
      var limits = built.limits || resolveLimits(adapter.limits);

      if (!jobs.length) {
        setStatus("Lab: no valid combinations (check P/Q or enable more axes)");
        setBusy(false);
        busyRef.current = false;
        return;
      }

      setStatus(
        "Lab " + mode + " · " + jobs.length + " jobs" +
          (built.truncated ? " (truncated)" : "") +
          (built.skipped ? " · skipped " + built.skipped : "")
      );
      setLabProgress("0 / " + jobs.length);

      try {
        var edge = limits.previewMaxEdge || 512;
        var input = await getInputBlob(edge, { bitDepth: limits.previewBitDepth || 8 });
        if (ac.signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });

        var collected = [];
        for (var i = 0; i < jobs.length; i++) {
          if (ac.signal.aborted) break;
          setLabProgress(i + 1 + " / " + jobs.length);
          setStatus("Lab " + (i + 1) + "/" + jobs.length + " · " + (jobs[i].label || ""));
          var processed = await processBlobWithCommand(
            input,
            filter,
            jobs[i].values,
            ac.signal,
            null,
            { bitDepth: limits.previewBitDepth || 8, keepAll: false }
          );
          var blob = processed && processed.blobs ? processed.blobs[0] : processed;
          var url = URL.createObjectURL(blob);
          collected.push({
            label: jobs[i].label || "#" + (i + 1),
            values: jobs[i].values,
            url: url,
          });
          setLabResults(collected.slice());
        }

        if (collected[0]) {
          setLayerUrl("source", input);
          try {
            var firstBlob = await fetch(collected[0].url).then(function (r) { return r.blob(); });
            showPreview(firstBlob, "filter");
            setValues(Object.assign({}, collected[0].values));
          } catch (e) { /* ignore */ }
        }

        setStatus(
          "Lab done · " + collected.length + " results" +
            (ac.signal.aborted ? " (stopped)" : "") +
            (built.truncated ? " · combo cap " + limits.maxCombos : "")
        );
      } catch (err) {
        if (isAbort(err)) setStatus("Lab stopped");
        else {
          console.error("[gmic-studio-api] lab failed", err);
          setStatus("Lab error: " + (err && err.message ? err.message : err));
        }
      } finally {
        if (abortRef.current === ac) {
          abortRef.current = null;
          setBusy(false);
          busyRef.current = false;
        }
        setLabProgress("");
      }
    }

    function addCurrentToStack() {
      var filter = selectedRef.current;
      if (!filter) {
        setStatus("Pick a filter before adding to the stack");
        return;
      }
      if (filterStackRef.current.length >= STACK_MAX_STEPS) {
        setStatus("Stack is full (max " + STACK_MAX_STEPS + ")");
        return;
      }
      // Always fill a new empty slot — never mutate the currently edited step.
      setStackEditSlotId(null);
      var step = normalizeStackStep({
        slotId: newStackSlotId(),
        filterId: filter.id,
        command: filter.command,
        name: filter.name,
        values: cloneValues(valuesRef.current),
        enabled: true,
      });
      var slotNum = filterStackRef.current.length + 1;
      setFilterStack(function (prev) { return prev.concat([step]); });
      setStackEditSlotId(step.slotId);
      setStatus("Slot " + slotNum + " · " + (step.name || step.command));
    }

    function selectStackStep(slotId, stepOverride) {
      var step =
        stepOverride ||
        filterStackRef.current.find(function (s) { return s && s.slotId === slotId; });
      if (!step) return;
      var f = resolveStackFilter(step, filters);
      if (!f) {
        setStatus("Stack step not in catalogue: " + (step.name || step.command));
        return;
      }
      var nextValues = Object.assign({}, defaultsFor(f), cloneValues(step.values));
      setStackEditSlotId(step.slotId);
      setSelectedId(f.id);
      selectedRef.current = f;
      setValues(nextValues);
      valuesRef.current = nextValues;
      if (f.category) setCategory(f.category);
    }

    function saveCurrentStackAsTemplate() {
      var steps = filterStackRef.current.map(normalizeStackStep).filter(Boolean);
      if (!steps.length) {
        setStatus("Stack is empty — add filters first");
        return;
      }
      var name = String(templateName || "").trim() || stackFilterLabel(steps);
      name = name.slice(0, 80);
      var nameKey = name.toLowerCase();
      var existing = stackTemplates.find(function (t) {
        return t && String(t.name || "").toLowerCase() === nameKey;
      });
      var tpl = {
        id: existing ? existing.id : newStackSlotId(),
        name: name,
        savedAt: Date.now(),
        steps: steps,
      };
      setStackTemplates(function (prev) {
        var next = [tpl].concat(
          prev.filter(function (t) {
            return t && t.id !== tpl.id && String(t.name || "").toLowerCase() !== nameKey;
          })
        );
        saveStackTemplates(next);
        return next;
      });
      setTemplateName("");
      setStatus(
        (existing ? "Updated" : "Saved") + " G'MIC template · " + tpl.name
      );
    }

    function loadStackTemplate(tplId) {
      var tpl = stackTemplates.find(function (t) { return t && t.id === tplId; });
      if (!tpl) return;
      var steps = (tpl.steps || []).map(normalizeStackStep).filter(Boolean).slice(0, STACK_MAX_STEPS);
      filterStackRef.current = steps;
      setFilterStack(steps);
      if (steps[0]) selectStackStep(steps[0].slotId, steps[0]);
      else setStackEditSlotId(null);
      setStatus("Loaded template · " + tpl.name + " (" + steps.length + " steps)");
    }

    /**
     * Reload bake recipes for a photo. Only updates the panel when that photo
     * is the one the Library is focused on — never pin another photo's list.
     */
    function refreshBakeEntries(photoId) {
      var id = photoId != null ? String(photoId) : "";
      var viewing = bakeHistoryPhotoId();
      if (!id) {
        if (!viewing) {
          setBakeEntries([]);
          setBakePhotoId("");
          bakeSrcRef.current = "";
        }
        return;
      }
      // History was written on `id` (the bake source). Show it only if that
      // photo is focused — not when the bake result is selected.
      if (viewing && viewing !== id) {
        setBakePhotoId(viewing);
        bakeSrcRef.current = viewing;
        setBakeEntries([]);
        void bakeHistory.load(viewing).then(function (doc) {
          if (bakeSrcRef.current !== viewing) return;
          setBakeEntries((doc && doc.entries) || []);
        });
        return;
      }
      setBakePhotoId(id);
      bakeSrcRef.current = id;
      setBakeEntries([]);
      void bakeHistory.load(id).then(function (doc) {
        if (bakeSrcRef.current !== id) return;
        setBakeEntries((doc && doc.entries) || []);
      });
    }

    function loadBakeEntry(entry) {
      if (!entry) return;
      var steps = (entry.filterStack || []).map(normalizeStackStep).filter(Boolean).slice(0, STACK_MAX_STEPS);
      if (steps.length) {
        filterStackRef.current = steps;
        setFilterStack(steps);
        selectStackStep(steps[0].slotId, steps[0]);
        setStatus("Loaded bake · " + entry.label + " — adjust, then Apply for a new bake");
        ensurePhotoStackVisible(bakePhotoId || bakeHistoryPhotoId());
        return true;
      }
      if (!entry.single) {
        setStatus("That bake has no filter settings to load");
        return false;
      }
      var singleStep = normalizeStackStep({
        filterId: entry.single.filterId,
        command: entry.single.command,
        name: entry.single.name,
        values: entry.single.values,
        enabled: true,
      });
      var f = resolveStackFilter(singleStep, filters);
      if (!f) {
        setStatus("Bake filter not in catalogue: " + (entry.single.name || entry.single.command || "?"));
        return false;
      }
      var nextValues = Object.assign({}, defaultsFor(f), cloneValues(entry.single.values || {}));
      filterStackRef.current = [];
      setFilterStack([]);
      setStackEditSlotId(null);
      setSelectedId(f.id);
      selectedRef.current = f;
      setValues(nextValues);
      valuesRef.current = nextValues;
      if (f.category) setCategory(f.category);
      setStatus("Loaded bake · " + entry.label + " — adjust, then Apply for a new bake");
      ensurePhotoStackVisible(bakePhotoId || bakeHistoryPhotoId());
      return true;
    }

    function forgetBakeEntry(entryId) {
      var id = bakePhotoId || bakeHistoryPhotoId();
      var want = entryId != null ? String(entryId) : "";
      if (!id || !want) return;
      void bakeHistory.remove(id, want).then(function (ok) {
        if (!ok) return;
        refreshBakeEntries(id);
        setStatus("Removed bake from history");
      });
    }

    function deleteStackTemplate(tplId) {
      setStackTemplates(function (prev) {
        var next = prev.filter(function (t) { return t && t.id !== tplId; });
        saveStackTemplates(next);
        return next;
      });
    }

    function beginRenameStackTemplate(tpl) {
      if (!tpl || !tpl.id) return;
      setRenameTplId(tpl.id);
      setRenameDraft(tpl.name || "");
    }

    function cancelRenameStackTemplate() {
      setRenameTplId(null);
    }

    function commitRenameStackTemplate() {
      var tplId = renameTplId;
      var nextName = String(renameDraft || "").trim().slice(0, 80);
      if (!tplId) return;
      if (!nextName) {
        setStatus("Template name cannot be empty");
        return;
      }
      var nameKey = nextName.toLowerCase();
      var clash = stackTemplates.find(function (t) {
        return t && t.id !== tplId && String(t.name || "").toLowerCase() === nameKey;
      });
      if (clash) {
        setStatus("Name already used · pick another or overwrite via Save");
        return;
      }
      setStackTemplates(function (prev) {
        var next = prev.map(function (t) {
          if (!t || t.id !== tplId) return t;
          return Object.assign({}, t, { name: nextName, savedAt: Date.now() });
        });
        saveStackTemplates(next);
        return next;
      });
      setRenameTplId(null);
      setStatus("Renamed template · " + nextName);
    }

    /**
     * Run current filter OR active stack on one input blob.
     * Shared by Preview/Apply and batch so Apply always honors the stack.
     */
    async function processPipeline(inputBlob, inputBlob2, signal, pipeOpts) {
      pipeOpts = pipeOpts || {};
      var bitDepth = pipeOpts.bitDepth != null ? pipeOpts.bitDepth : 8;
      var keepAll = !!pipeOpts.keepAll;
      var statusPrefix = pipeOpts.statusPrefix || "";
      var filter = Object.prototype.hasOwnProperty.call(pipeOpts, "filter")
        ? pipeOpts.filter
        : selectedRef.current;
      var vals = pipeOpts.values != null ? pipeOpts.values : valuesRef.current;
      var stackSource = pipeOpts.filterStack != null ? pipeOpts.filterStack : filterStackRef.current;
      var stackSteps = enabledStackSteps(stackSource);
      var useStack = stackSteps.length >= 1;
      if (!useStack && !filter) {
        throw new Error("No filter or stack to run");
      }

      var blobs;
      var resultName = filter ? filter.name : "gmic";
      if (useStack) {
        var current = inputBlob;
        var lastBlobs = null;
        for (var si = 0; si < stackSteps.length; si++) {
          if (signal && signal.aborted) {
            throw Object.assign(new Error("Aborted"), { name: "AbortError" });
          }
          var step = stackSteps[si];
          var stepFilter = resolveStackFilter(step, filters);
          if (!stepFilter) {
            throw new Error("Stack step missing from catalogue: " + (step.name || step.command));
          }
          if (statusPrefix) {
            setStatus(
              statusPrefix +
                " stack " + (si + 1) + "/" + stackSteps.length +
                " · " + (step.name || stepFilter.name)
            );
          }
          var stepIn2 =
            si === 0 && wantsSecondLayer(stepFilter, step.values) ? inputBlob2 : null;
          var isLast = si === stackSteps.length - 1;
          var processedStep = await processBlobWithCommand(
            current,
            stepFilter,
            step.values || {},
            signal,
            stepIn2,
            { bitDepth: bitDepth, keepAll: !!(keepAll && isLast) }
          );
          lastBlobs = processedStep && processedStep.blobs ? processedStep.blobs : [processedStep];
          current = lastBlobs[0];
          if (!current || !current.size) {
            throw new Error("Stack step produced an empty image: " + (step.name || stepFilter.name));
          }
        }
        blobs = lastBlobs;
        resultName = stackFilterLabel(stackSteps);
      } else {
        var processed = await processBlobWithCommand(inputBlob, filter, vals, signal, inputBlob2, {
          bitDepth: bitDepth,
          keepAll: keepAll,
        });
        blobs = processed && processed.blobs ? processed.blobs : [processed];
      }
      return { blobs: blobs, resultName: resultName, usedStack: useStack, stackSteps: stackSteps };
    }

    function pipelineWantsSecondLayer() {
      var stackSteps = enabledStackSteps(filterStackRef.current);
      if (stackSteps.length >= 1) {
        var f0 = resolveStackFilter(stackSteps[0], filters);
        return wantsSecondLayer(f0, stackSteps[0].values || {});
      }
      return wantsSecondLayer(selectedRef.current, valuesRef.current);
    }

    async function run(andImport, opts) {
      opts = opts || {};
      var filter = selectedRef.current;
      var vals = valuesRef.current;
      var stackSteps = enabledStackSteps(filterStackRef.current);
      var useStack = stackSteps.length >= 1;
      if (!useStack && !filter) return;
      if (opts.auto && busyRef.current) return;
      if (autoTimerRef.current) {
        clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      // Abort any in-flight preview when starting a new one.
      if (abortRef.current) abortRef.current.abort();
      var ac = new AbortController();
      abortRef.current = ac;
      var gen = ++previewGenRef.current;
      setBusy(true);
      busyRef.current = true;
      // Freeze source before any await — filmstrip switch must not retarget import.
      var layers = resolveLayerIds();
      var firstFilter = useStack
        ? resolveStackFilter(stackSteps[0], filters) || filter
        : filter;
      var firstVals = useStack ? (stackSteps[0].values || {}) : vals;
      var lockedSourceId = "";
      if (andImport) {
        lockedSourceId =
          (wantsSecondLayer(firstFilter, firstVals) && layers.front) ||
          getSelectedPhotoIds()[0] ||
          getActivePhotoId() ||
          "";
        applyLockRef.current = lockedSourceId || "";
        if (lockedSourceId) forceSelectPhoto(lockedSourceId);
      } else {
        // Preview must not leave a cancelled Apply's filmstrip lock behind.
        applyLockRef.current = "";
      }
      setStatus(andImport ? "Applying…" : opts.auto ? "Auto-preview…" : "Previewing…");
      console.log(
        "[gmic-studio-api] run",
        andImport ? "apply" : opts.auto ? "auto-preview" : "preview",
        useStack
          ? ("stack×" + stackSteps.length + " · " + stackFilterLabel(stackSteps))
          : (filter.command || filter.name),
        andImport && lockedSourceId ? "lock=" + lockedSourceId.slice(0, 8) : ""
      );
      try {
        var edge = andImport ? maxEdge("apply") : maxEdge("preview");
        // Apply follows Output format (JPEG→8, PNG/TIFF→16). Preview stays 8-bit/fast.
        var bitDepth = andImport ? applyBitDepth() : 8;
        var keepAll = !!andImport;
        var pixelOpts = { bitDepth: bitDepth };
        var input = null;
        var input2 = null;
        if (wantsSecondLayer(firstFilter, firstVals)) {
          if (!layers.front || !layers.back) {
            throw new Error(
              "Other Layer needs two photos. Select 2 in Library (1st = front, last = back), then Preview."
            );
          }
          setStatus("Loading front · " + photoLabel(layers.front) + "…");
          input = await blobForPhotoId(layers.front, edge, pixelOpts);
          if (ac.signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
          setStatus("Loading back · " + photoLabel(layers.back) + "…");
          input2 = await blobForPhotoId(layers.back, edge || maxEdge("preview") || 1024, pixelOpts);
        } else if (andImport && lockedSourceId) {
          input = await blobForPhotoId(lockedSourceId, edge, pixelOpts);
        } else {
          input = await getInputBlob(edge, pixelOpts);
        }
        if (ac.signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
        console.log(
          "[gmic-studio-api] input",
          input.size,
          "bytes · type=",
          input.type,
          input2 ? "+ layer2" : "",
          "bitDepth=",
          bitDepth,
          "front=",
          layers.front || lockedSourceId || "?",
          "back=",
          layers.back || "—"
        );

        var pipe = await processPipeline(input, input2, ac.signal, {
          bitDepth: bitDepth,
          keepAll: keepAll,
          statusPrefix: andImport ? "Apply" : "Preview",
        });
        var blobs = pipe.blobs;
        var resultName = pipe.resultName;

        if (ac.signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
        if (gen !== previewGenRef.current) return;
        var blob = blobs[0];
        // Keep the exact input as "before" so View modes unlock after every Preview.
        setLayerUrl("source", input);
        showPreview(blob, "filter");
        console.log("[gmic-studio-api] preview URL set · outputs=", blobs.length, pipe.usedStack ? "(stack)" : "");

        if (andImport) {
          setStatus("Importing" + (blobs.length > 1 ? " " + blobs.length + " images…" : "…"));
          var importId = lockedSourceId || null;
          var outCfgApply = outputConfig();
          var recipeApply = snapshotBakeRecipe({
            filterStack: filterStackRef.current,
            filter: filter,
            values: vals,
            label: resultName,
          });
          var r = await importResults(
            blobs.map(function (b, i) {
              return {
                blob: b,
                photoId: importId,
                filterName: resultName,
                part: blobs.length > 1 ? i + 1 : undefined,
                ext: outCfgApply.ext,
                mime: outCfgApply.mime,
              };
            }),
            { open: true, recipe: recipeApply }
          );
          if (r.imported) {
            if (importId) refreshBakeEntries(importId);
            setStatus(
              "Imported " +
                r.imported +
                (r.via === "saveBeside" ? " (beside original)" : "") +
                (r.ids && r.ids[0] ? " · opened (" + r.ids[0].slice(0, 8) + "…)" : "") +
                " · bake saved on source"
            );
          } else if (r.downloaded) setStatus("Downloaded to your Downloads folder");
          else setStatus("Import produced no photo");
        } else {
          setStatus(
            (opts.auto ? "Auto-preview" : "Preview") +
              " ready (" +
              Math.round(blob.size / 1024) +
              " KB" +
              (blobs.length > 1 ? " · " + blobs.length + " outs" : "") +
              ")"
          );
        }
      } catch (err) {
        if (isAbort(err)) {
          // Newer run superseded this one — leave UI to the newer job.
          if (abortRef.current !== ac) return;
          setStatus("Stopped");
        } else {
          console.error("[gmic-studio-api] run failed", err);
          setStatus("Error: " + err.message);
        }
      } finally {
        if (abortRef.current === ac) {
          abortRef.current = null;
          applyLockRef.current = "";
          setBusy(false);
          busyRef.current = false;
        }
      }
    }

    function matchingLayerOffer() {
      var photoId = targetPhotoId();
      var offer = layerOffer;
      if (!photoId || !offer || typeof offer !== "object") return null;
      if (String(offer.photoId || "") !== photoId) return null;
      if (typeof offer.pngBase64 !== "string" || !offer.pngBase64) return null;
      return offer;
    }

    async function sendToImageLayers() {
      var filter = selectedRef.current;
      var vals = valuesRef.current;
      var stackSteps = enabledStackSteps(filterStackRef.current);
      var useStack = stackSteps.length >= 1;
      if (!useStack && !filter) return;
      var photoId = targetPhotoId();
      if (!photoId) {
        setStatus("Open the photo in Develop first. Image Layers only accepts a layer for that photo.");
        return;
      }
      if (!api.variables || typeof api.variables.set !== "function") {
        setStatus("Image Layers handoff needs Safelight shared variables (3.0.1+).");
        return;
      }
      if (abortRef.current) abortRef.current.abort();
      var ac = new AbortController();
      abortRef.current = ac;
      var gen = ++previewGenRef.current;
      setBusy(true);
      busyRef.current = true;
      var offer = matchingLayerOffer();
      var replace = !!(offer && typeof offer.layerId === "string" && offer.layerId);
      setStatus(replace ? "Sending replacement layer…" : "Sending layer to Image Layers…");
      try {
        var edge = LAYER_LONG_EDGE;
        var firstFilter = useStack
          ? resolveStackFilter(stackSteps[0], filters) || filter
          : filter;
        var firstVals = useStack ? (stackSteps[0].values || {}) : vals;
        if (wantsSecondLayer(firstFilter, firstVals)) {
          throw new Error("Other Layer needs two Library photos. Use Apply for that, or pick a single-image filter.");
        }
        var input = offer
          ? b64ToBlob(offer.pngBase64, "image/png")
          : await getInputBlob(edge, { bitDepth: 8 });
        if (ac.signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
        var pipe = await processPipeline(input, null, ac.signal, {
          bitDepth: 8,
          keepAll: false,
          statusPrefix: "Layer",
        });
        if (ac.signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
        if (gen !== previewGenRef.current) return;
        var blob = pipe.blobs && pipe.blobs[0];
        if (!blob) throw new Error("G'MIC left no image to send.");
        setLayerUrl("source", input);
        showPreview(blob, "filter");
        var resultName = pipe.resultName || "G'MIC Studio";
        var item = {
          id: "gmic-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
          action: replace ? "replace" : "add",
          photoId: photoId,
          pngBase64: await blobToPngBase64(blob),
          name: offer && offer.name ? String(offer.name) + " · " + resultName : String(resultName),
          opacity: 1,
          blend: 0,
          source: "gmic-studio",
          command: useStack ? stackFilterLabel(stackSteps) : commandPreview(filter, vals),
        };
        if (replace) item.targetLayerId = offer.layerId;
        pushLayerInbox(item);
        var queued = developPhotoId() !== photoId;
        setStatus(
          (replace ? "Replaced" : "Added") +
            " layer \"" + item.name + "\" in Image Layers." +
            (queued ? " Open that photo in Develop to see it." : "")
        );
      } catch (err) {
        if (isAbort(err)) {
          if (abortRef.current !== ac) return;
          setStatus("Stopped");
        } else {
          console.error("[gmic-studio-api] layer handoff failed", err);
          setStatus("Error: " + (err && err.message ? err.message : err));
        }
      } finally {
        if (abortRef.current === ac) {
          abortRef.current = null;
          setBusy(false);
          busyRef.current = false;
        }
      }
    }

    async function runBatch() {
      var stackSteps = enabledStackSteps(filterStackRef.current);
      var useStack = stackSteps.length >= 1;
      if (!useStack && !selected) return;
      var allIds = getSelectedPhotoIds();
      if (!allIds.length) {
        setStatus("No photos selected in Library");
        return;
      }
      var useLayer2 = pipelineWantsSecondLayer();
      var batchLayers = useLayer2 ? resolveLayerIds() : null;
      var backId = batchLayers && batchLayers.back ? batchLayers.back : "";
      // Other Layer back photo = input only, never an apply target.
      var ids = useLayer2 ? applyTargetIds(allIds, backId || (batchLayers && batchLayers.back)) : allIds.slice();
      if (useLayer2) {
        if (!backId) {
          setStatus("Other Layer needs a back photo (select 2 in Library: mains… + back last)");
          return;
        }
        if (!ids.length) {
          setStatus("No main photo to apply on (back-side photo is input only)");
          return;
        }
      }
      // Cancel any auto-preview / previous job so it cannot abort this batch mid-way.
      if (autoTimerRef.current) {
        clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      skipAutoOnceRef.current = true;
      if (abortRef.current) abortRef.current.abort();
      var ac = new AbortController();
      abortRef.current = ac;
      var edge = maxEdge("apply");
      var batchDepth = applyBitDepth();
      var batchPixel = { bitDepth: batchDepth };
      setBusy(true);
      busyRef.current = true;
      var ok = 0;
      var fail = 0;
      var missing = 0;
      var imported = 0;
      var importFailed = 0;
      var pendingImports = [];
      var lastOpenId = null;
      var label =
        useStack ? stackFilterLabel(stackSteps) : (selected && selected.name) || "gmic";
      var frozenValues = JSON.parse(JSON.stringify(valuesRef.current || {}));
      var frozenStack = JSON.parse(JSON.stringify(filterStackRef.current || []));
      var frozenFilter = selectedRef.current;
      // Keep filmstrip from wandering mid-batch (import targets are already frozen).
      applyLockRef.current = ids[0] || "";
      if (applyLockRef.current) forceSelectPhoto(applyLockRef.current);
      try {
        var sharedBack = null;
        if (useLayer2 && backId) {
          setStatus("Loading back layer…");
          sharedBack = await blobForPhotoId(backId, edge, batchPixel);
        }
        // Phase 1: process every photo fully (stack chain) — no Library navigation yet.
        for (var i = 0; i < ids.length; i++) {
          if (ac.signal.aborted) break;
          setStatus(
            "Batch " + (i + 1) + "/" + ids.length +
              (useStack ? " · " + label : "") +
              "…"
          );
          try {
            if (useLayer2 && ids[i] === backId) continue;
            var inputBlob = await blobForPhotoId(ids[i], edge, batchPixel);
            var inputBlob2 = useLayer2 ? sharedBack : null;
            if (useLayer2 && !inputBlob2) {
              throw new Error("Other Layer back photo failed to load");
            }
            var pipe = await processPipeline(inputBlob, inputBlob2, ac.signal, {
              bitDepth: batchDepth,
              keepAll: true,
              statusPrefix: "Batch " + (i + 1) + "/" + ids.length,
              values: frozenValues,
              filterStack: frozenStack,
              filter: frozenFilter,
            });
            var outBlobs = pipe.blobs || [];
            if (outBlobs[0]) showPreview(outBlobs[0], "filter");
            pendingImports.push({
              photoId: ids[i],
              seq: i + 1,
              filterName: pipe.resultName || label,
              blobs: outBlobs,
            });
            ok++;
          } catch (err) {
            if (isAbort(err)) break;
            if (/original file is missing/i.test(String(err && err.message || ""))) missing++;
            else fail++;
            console.warn("[gmic-studio-api] batch item failed", ids[i], err);
          }
        }

        if (ac.signal.aborted) {
          setStatus(
            "Batch stopped · " + ok + " rendered" +
              (fail ? ", " + fail + " failed" : "") +
              (missing ? ", " + missing + " skipped (original missing)" : "") +
              " · nothing imported yet"
          );
          return;
        }

        // Phase 2: import all results without opening Develop/Library between items.
        var outCfgBatch = outputConfig();
        for (var j = 0; j < pendingImports.length; j++) {
          if (ac.signal.aborted) break;
          var item = pendingImports[j];
          setStatus("Importing " + (j + 1) + "/" + pendingImports.length + "…");
          try {
            var recipeBatch = snapshotBakeRecipe({
              filterStack: frozenStack,
              filter: frozenFilter,
              values: frozenValues,
              label: item.filterName || label,
            });
            var r = await importResults(
              item.blobs.map(function (b, pi) {
                return {
                  blob: b,
                  photoId: item.photoId,
                  filterName: item.filterName,
                  seq: item.seq,
                  part: item.blobs.length > 1 ? pi + 1 : undefined,
                  ext: outCfgBatch.ext,
                  mime: outCfgBatch.mime,
                };
              }),
              { open: false, recipe: recipeBatch }
            );
            imported += r.imported || r.downloaded || 0;
            if (r.errors && r.errors.length) importFailed += r.errors.length;
            if (r.ids && r.ids[0]) lastOpenId = r.ids[0];
          } catch (err) {
            if (isAbort(err) || ac.signal.aborted) break;
            importFailed++;
            console.warn("[gmic-studio-api] batch import failed", item.photoId, err);
          }
        }

        // Phase 3: only now jump to Library/Develop (after the full batch).
        if (!ac.signal.aborted && lastOpenId) {
          setStatus("Opening result…");
          await openImportedPhoto(lastOpenId);
        }

        var stopped = ac.signal.aborted;
        setStatus(
          (stopped ? "Batch stopped · " : "Batch done · ") + ok + " ok" +
          (fail ? ", " + fail + " failed" : "") +
          (missing ? ", " + missing + " skipped (original missing)" : "") +
          (importFailed ? ", " + importFailed + " import failed" : "") +
          (imported ? " · imported " + imported : "") +
          (useStack ? " · stack" : "") +
          (useLayer2 ? " · back layer not applied" : "")
        );
      } catch (err) {
        setStatus("Batch error: " + err.message);
      } finally {
        if (abortRef.current === ac) abortRef.current = null;
        applyLockRef.current = "";
        setBusy(false);
        busyRef.current = false;
      }
    }

    var panelStyle = {
      display: "flex",
      height: "100%",
      background: T.surface0,
      color: T.text,
      fontFamily: "var(--font-ui, system-ui)",
      fontSize: T.textSm,
    };

    var cannotRun = !selected || selected.unsupported;

    // Native search — Safelight TextInput can paint over the filter title in detached windows.
    var searchField = React.createElement("input", {
      type: "search",
      placeholder: "Search filters…",
      value: search,
      onChange: function (e) { setSearch(e.target.value); },
      style: Object.assign({}, inputStyle, { margin: 0, width: "100%", boxSizing: "border-box" }),
    });

    var liveValues = values || {};
    var needOtherLayer = wantsSecondLayer(selected, liveValues);
    var layerIds = needOtherLayer ? resolveLayerIds() : null;
    var applyIds = needOtherLayer
      ? applyTargetIds(getSelectedPhotoIds(), layerIds && layerIds.back)
      : getSelectedPhotoIds();
    var applyCount = applyIds.length;
    var fitW = fitBox.w > 0 ? fitBox.w : Math.max(1, stageSize.w);
    var fitH = fitBox.h > 0 ? fitBox.h : Math.max(1, stageSize.h);

    return React.createElement(
      "div",
      { style: Object.assign({}, panelStyle, { overflow: "hidden", position: "relative" }) },

      // Left column
      React.createElement(
        "div",
        {
          style: {
            width: 260,
            minWidth: 220,
            borderRight: "1px solid " + T.border,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            flexShrink: 0,
            zIndex: 1,
            background: T.surface0,
          },
        },
        React.createElement(
          "div",
          {
            style: {
              padding: "10px 8px 6px",
              borderBottom: "1px solid " + T.border,
              flexShrink: 0,
            },
          },
          React.createElement(
            "div",
            { style: { fontSize: T.textSm, fontWeight: 600, color: T.textMuted, marginBottom: 6 } },
            "Filters"
          ),
          searchField
        ),
        React.createElement(
          "div",
          { style: { display: "flex", flexWrap: "wrap", gap: 4, padding: "0 8px 8px" } },
          categories.map(function (c) {
            var on = category === c;
            var label = c === FAVORITES_CAT
              ? (favoriteIds.length ? "Favorites (" + favoriteIds.length + ")" : "Favorites")
              : c === NEW_CAT
                ? (newFilterIds.length ? "New (" + newFilterIds.length + ")" : "New")
                : c;
            return React.createElement(
              "button",
              {
                key: c,
                type: "button",
                onClick: function () { setCategory(c); },
                style: chipStyle(on),
                title: c === FAVORITES_CAT
                  ? "Your starred filters (always first)"
                  : c === NEW_CAT
                    ? "Filters added since the last catalogue snapshot (after update / reload)"
                    : undefined,
              },
              label
            );
          })
        ),
        React.createElement(
          "div",
          {
            ref: filterListRef,
            style: { flex: 1, overflow: "auto", padding: "0 4px 8px" },
          },
          visible.map(function (f) {
            var isOn = f.id === selectedId;
            var isFav = !!favoriteSet[f.id];
            var isNew = !!newFilterSet[f.id];
            return React.createElement(
              "div",
              {
                key: f.id,
                "data-filter-id": f.id,
                onClick: function () {
                  var hadStack = filterStackRef.current.length > 0;
                  // Same filter with an empty stack: nothing to do.
                  if (f.id === selectedId && !hadStack) return;
                  // Always allow switching filters — abort in-flight preview/apply first.
                  if (autoTimerRef.current) {
                    clearTimeout(autoTimerRef.current);
                    autoTimerRef.current = null;
                  }
                  if (abortRef.current) abortRef.current.abort();
                  setBusy(false);
                  busyRef.current = false;
                  // Leave stack mode: list pick = single filter, not keep running the stack.
                  setStackEditSlotId(null);
                  if (hadStack) {
                    filterStackRef.current = [];
                    setFilterStack([]);
                  }
                  setSelectedId(f.id);
                },
                style: {
                  padding: "8px 10px",
                  borderRadius: 6,
                  cursor: "pointer",
                  background: isOn ? T.rowSelected : "transparent",
                  border: isOn ? "1px solid " + T.sliderFill : "1px solid transparent",
                  borderLeft: isOn
                    ? "4px solid " + T.sliderFill
                    : isNew
                      ? "4px solid " + T.accent
                      : "4px solid transparent",
                  opacity: f.unsupported ? 0.5 : 1,
                  display: "flex",
                  gap: 6,
                  alignItems: "flex-start",
                },
              },
              React.createElement(
                "button",
                {
                  type: "button",
                  title: isFav ? "Remove from Favorites" : "Add to Favorites",
                  onClick: function (e) { toggleFavorite(f.id, e); },
                  style: {
                    flexShrink: 0,
                    marginTop: 1,
                    width: 22,
                    height: 22,
                    padding: 0,
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                    color: isFav ? T.accent : T.textMuted,
                    fontSize: 15,
                    lineHeight: "22px",
                    textAlign: "center",
                  },
                },
                isFav ? "★" : "☆"
              ),
              React.createElement(
                "div",
                { style: { flex: 1, minWidth: 0 } },
                React.createElement(
                  "div",
                  {
                    style: {
                      fontWeight: isOn ? 700 : 500,
                      color: T.text,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      flexWrap: "wrap",
                    },
                  },
                  f.name,
                  isNew ? Mark("new", T.accent) : null,
                  f.userScript ? Mark("custom", T.sliderFill) : null
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      fontSize: T.textSm,
                      marginTop: 2,
                      color: T.textMuted,
                    },
                  },
                  f.path || f.category
                )
              )
            );
          }),
          !visible.length &&
            React.createElement(
              "div",
              {
                style: {
                  padding: 16,
                  color: "var(--color-text-muted)",
                  textAlign: "center",
                },
              },
              !filters.length
                ? "Loading filters…"
                : category === FAVORITES_CAT
                  ? "No favorites yet — tap ☆ on a filter"
                  : category === NEW_CAT
                    ? "No new filters — reload the catalogue after a G'MIC update"
                    : "No match"
            ),
          category === NEW_CAT && newFilterIds.length > 0
            ? React.createElement(
                "button",
                {
                  type: "button",
                  onClick: function () {
                    setNewFilterIds(clearNewFilterMarks());
                  },
                  style: {
                    display: "block",
                    width: "calc(100% - 16px)",
                    margin: "8px auto",
                    padding: "6px 10px",
                    fontSize: T.textSm,
                    borderRadius: 6,
                    border: "1px solid " + T.border,
                    background: T.surface1,
                    color: T.textMuted,
                    cursor: "pointer",
                  },
                  title: "Remove all “new” marks (keeps the filters themselves)",
                },
                "Clear new marks"
              )
            : null
        ),
        React.createElement("input", {
          ref: scriptFileRef,
          type: "file",
          accept: ".gmic,text/plain",
          style: { display: "none" },
          onChange: function (e) {
            var f = e.target.files && e.target.files[0];
            e.target.value = "";
            if (f) void importScriptFile(f);
          },
        }),
        React.createElement(
          "div",
          { style: { display: "flex", flexDirection: "column", gap: 6, margin: 8 } },
          React.createElement(
            UiButton,
            {
              onClick: function () { findGmicProgram(); },
              disabled: busy,
              title: "Locate gmic on PATH (Homebrew /usr/local, etc.) and allow it via api.programs",
            },
            "Find G'MIC"
          ),
          React.createElement(
            UiButton,
            {
              onClick: function () { chooseGmicProgram(); },
              disabled: busy,
              title: "Pick the gmic binary manually and allow it via api.programs",
            },
            "Choose gmic…"
          ),
          React.createElement(
            UiButton,
            {
              onClick: function () { updateGmicFilters(); },
              disabled: busy,
              title: "Run gmic update, then reload the filter catalogue",
            },
            "Update filters"
          ),
          React.createElement(
            UiButton,
            {
              onClick: function () { connect(true); },
              disabled: busy,
              title: "Re-read the G'MIC filter catalogue via api.programs",
            },
            "↻ Reload catalogue"
          )
        )
      ),

      // Right column
      React.createElement(
        "div",
        { style: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0 } },
        React.createElement(
          "div",
          {
            style: {
              padding: "10px 16px",
              borderBottom: "1px solid " + T.border,
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexShrink: 0,
              background: T.surface0,
              position: "relative",
              zIndex: 2,
            },
          },
          React.createElement(
            "div",
            {
              style: {
                fontWeight: 600,
                fontSize: 15,
                color: T.text,
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              },
            },
            selected ? selected.name : "G'MIC Studio"
          ),
          React.createElement(
            "div",
            {
              style: {
                marginLeft: "auto",
                fontSize: T.textSm,
                color: T.textMuted,
                display: "flex",
                alignItems: "center",
                gap: 6,
              },
            },
            React.createElement("span", {
              style: {
                width: 8,
                height: 8,
                borderRadius: "50%",
                background:
                  bridge.status === "ok"
                    ? "var(--color-label-green)"
                    : bridge.status === "warn" || bridge.status === "checking"
                      ? "var(--color-label-yellow)"
                      : "var(--color-label-red)",
              },
            }),
            bridge.message
          )
        ),

        React.createElement(
          "div",
          { style: { flex: 1, display: "flex", minHeight: 0 } },
          // Params (filter settings only)
          React.createElement(
            "div",
            {
              style: {
                width: 280,
                minWidth: 240,
                borderRight: "1px solid " + T.border,
                padding: 16,
                overflow: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 14,
              },
            },
            selected && selected.unsupported &&
              React.createElement("div", { style: { fontSize: T.textSm, color: "var(--color-label-yellow)" } },
                selected.needsDisplay
                  ? "This filter needs an interactive display (X11) and cannot run here."
                  : selected.command === "fx_heightfield_warp"
                    ? "Broken in G'MIC 4.0.7 (filter assigns 20 values to 21 variables). Waiting on an upstream fix."
                    : "This filter uses a parameter type G'MIC Studio cannot send yet; Apply is disabled."),
            selected && pointParams.length > 0 &&
              React.createElement(
                "div",
                {
                  style: {
                    fontSize: T.textSm,
                    color: T.textMuted,
                    lineHeight: 1.35,
                    padding: "6px 8px",
                    borderRadius: 6,
                    border: "1px dashed " + T.border,
                  },
                },
                pointParams.length === 1
                  ? "Select the marker, then drag it — clicking the photo does not move points."
                  : pointParams.length + " points — select one (list or marker), then drag that marker only."
              ),
            selected
              ? (selected.params || []).map(function (p) {
                  return React.createElement(ParamControl, {
                    key: p.key,
                    param: p,
                    value: liveValues[p.key] != null ? liveValues[p.key] : p.default,
                    active: p.type === "point" && p.key === activePointKey,
                    onActivate: p.type === "point"
                      ? function () { setActivePointKey(p.key); }
                      : undefined,
                    onChange: function (v) { setParam(p.key, v); },
                  });
                })
              : React.createElement(
                  "div",
                  { style: { color: T.textMuted } },
                  "Select a filter"
                ),
            needOtherLayer && layerIds
              ? React.createElement(
                  "div",
                  {
                    key: "layer-picker",
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      padding: 10,
                      borderRadius: 6,
                      border: "1px solid " + T.border,
                      background: T.surface1 || T.surface2,
                    },
                  },
                  React.createElement(
                    "div",
                    { style: { fontSize: T.textSm, fontWeight: 600, color: T.text } },
                    "Main + other layer"
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        fontSize: T.textSm,
                        color: layerIds.back ? T.textMuted : "var(--color-label-yellow)",
                        lineHeight: 1.35,
                      },
                    },
                    layerIds.source === "selection"
                      ? "Selection: mains first, other layer = last. Apply skips the other-layer photo."
                      : layerIds.source === "memory"
                        ? "Using last pair (multi-select not visible in this window)."
                        : layerIds.source === "mixed"
                          ? "Main from selection, other layer from memory."
                          : "Select main photo(s) + other layer last, then Preview."
                  ),
                  React.createElement(
                    "div",
                    {
                      style: {
                        display: "flex",
                        alignItems: "stretch",
                        gap: 8,
                      },
                    },
                    ["front", "back"].map(function (role) {
                      var pid = role === "front" ? layerIds.front : layerIds.back;
                      var thumb = pid ? photoThumbUrl(pid) : "";
                      return React.createElement(
                        "div",
                        {
                          key: role,
                          style: {
                            flex: 1,
                            minWidth: 0,
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                          },
                        },
                        React.createElement(
                          "div",
                          { style: { fontSize: T.textXs, color: T.textMuted, textTransform: T.headingCase, letterSpacing: T.headingTracking } },
                          role === "front" ? "Main" : "Other"
                        ),
                        React.createElement(
                          "div",
                          {
                            style: {
                              height: 56,
                              borderRadius: 4,
                              border: "1px solid " + T.border,
                              background: T.surface2 || T.surface3,
                              backgroundImage: thumb ? "url(" + thumb + ")" : "none",
                              backgroundSize: "cover",
                              backgroundPosition: "center",
                              opacity: pid ? 1 : 0.4,
                            },
                          }
                        ),
                        React.createElement(
                          "div",
                          {
                            title: pid ? photoLabel(pid) : "",
                            style: {
                              fontSize: T.textXs,
                              color: pid ? T.text : "var(--color-label-yellow)",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            },
                          },
                          pid ? photoLabel(pid) : "—"
                        )
                      );
                    })
                  ),
                  React.createElement(
                    "div",
                    { style: { display: "flex", flexWrap: "wrap", gap: 6 } },
                    React.createElement(
                      UiButton,
                      {
                        title: "Swap main ↔ other layer",
                        disabled: !(layerIds.front && layerIds.back),
                        onClick: function () {
                          setLayerFrontId(layerIds.back);
                          setLayerBackId(layerIds.front);
                          setLayerSwap(false);
                          setStatus("Swapped main ↔ other layer");
                        },
                        style: { padding: "2px 10px", fontSize: T.textSm },
                      },
                      "⇄ Swap"
                    )
                  )
                )
              : null,
            selected &&
              React.createElement(
                UiButton,
                {
                  onClick: function () {
                    var d = defaultsFor(selected);
                    setValues(d);
                    saveFilterMemory(selected.id, d);
                  },
                  disabled: busy,
                  style: { alignSelf: "flex-start" },
                },
                "Reset to defaults"
              ),
            labAdapter
              ? React.createElement(
                  "div",
                  {
                    key: "experiment-lab",
                    style: {
                      marginTop: 10,
                      padding: 10,
                      borderRadius: 8,
                      border: "1px solid " + T.border,
                      background: T.surface1,
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    },
                  },
                  React.createElement(
                    "div",
                    { style: { fontWeight: 600, fontSize: T.textSm } },
                    "Experiment Lab · " + labAdapter.name
                  ),
                  React.createElement(
                    "div",
                    { style: { fontSize: T.textSm, color: T.textMuted, lineHeight: 1.35 } },
                    labAdapter.description || "Vary parameters and compare results."
                  ),
                  React.createElement(
                    "div",
                    { style: { display: "flex", flexWrap: "wrap", gap: 4 } },
                    (labAdapter.vary || []).map(function (spec) {
                      if (spec.mode === "fixed") return null;
                      var param = ((selected && selected.params) || []).find(function (p) {
                        return p.key === spec.key;
                      });
                      var on =
                        labVaryOn && Object.prototype.hasOwnProperty.call(labVaryOn, spec.key)
                          ? !!labVaryOn[spec.key]
                          : spec.enabled !== false;
                      var label = (param && param.label) || spec.key;
                      return React.createElement(
                        "button",
                        {
                          key: spec.key,
                          type: "button",
                          disabled: busy,
                          onClick: function () {
                            setLabVaryOn(function (prev) {
                              var next = Object.assign({}, prev || {});
                              // Seed defaults once
                              if (!prev) {
                                (labAdapter.vary || []).forEach(function (s) {
                                  next[s.key] = s.enabled !== false && s.mode !== "fixed";
                                });
                              }
                              next[spec.key] = !on;
                              return next;
                            });
                          },
                          style: Object.assign({}, chipStyle(on), { fontSize: T.textXs }),
                          title: spec.key,
                        },
                        label
                      );
                    })
                  ),
                  React.createElement(
                    "div",
                    { style: { fontSize: T.textSm, color: T.textMuted } },
                    (function () {
                      var keys = labOnlyKeys(labAdapter);
                      var n = estimateGridCount(labAdapter, selected, keys);
                      var lim = resolveLimits(labAdapter.limits).maxCombos;
                      return "Grid ≈ " + n + " combo" + (n === 1 ? "" : "s") + (n > lim ? " → capped at " + lim : "");
                    })()
                  ),
                  React.createElement(
                    "div",
                    { style: { display: "flex", flexWrap: "wrap", gap: 6 } },
                    React.createElement(
                      UiButton,
                      {
                        disabled: busy || cannotRun,
                        onClick: function () { runLabExperiment("grid"); },
                        title: "Cartesian product of enabled axes (capped)",
                      },
                      "Run grid"
                    ),
                    React.createElement(
                      UiButton,
                      {
                        disabled: busy || cannotRun,
                        onClick: function () { runLabExperiment("random"); },
                        title: "Random samples within enabled axes",
                      },
                      "Run random"
                    ),
                    React.createElement(
                      UiButton,
                      {
                        disabled: !labResults.length,
                        onClick: function () {
                          clearLabResults();
                          setLabOpen(false);
                        },
                      },
                      "Clear"
                    )
                  ),
                  labProgress
                    ? React.createElement(
                        "div",
                        { style: { fontSize: T.textSm, color: T.accent } },
                        labProgress
                      )
                    : null
                )
              : null,
            selected &&
              React.createElement(
                "div",
                {
                  style: {
                    marginTop: "auto",
                    paddingTop: 12,
                    fontSize: T.textSm,
                    color: T.textMuted,
                    fontFamily: "var(--font-mono, monospace)",
                    wordBreak: "break-all",
                  },
                },
                commandPreview(selected, liveValues)
              )
          ),
          // Preview + point overlay (markers live in the same transform as the image → stay in sync)
          React.createElement(
            "div",
            {
              ref: previewStageRef,
              style: {
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: T.surface1,
                position: "relative",
                overflow: "hidden",
                cursor: previewUrl && previewZoom > 1 ? "grab" : "default",
              },
              onWheel: previewUrl
                ? function (e) {
                    e.preventDefault();
                    bumpZoom(e.deltaY < 0 ? 1.15 : 1 / 1.15);
                  }
                : undefined,
              onPointerDown: previewUrl
                ? function (e) {
                    if (e.button !== 0) return;
                    // Never move points by clicking the photo — only pan when zoomed.
                    if (previewZoom > 1) {
                      previewDragRef.current = {
                        kind: "pan",
                        x: e.clientX,
                        y: e.clientY,
                        panX: previewPan.x,
                        panY: previewPan.y,
                        pointerId: e.pointerId,
                      };
                      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
                    }
                  }
                : undefined,
              onPointerMove: function (e) {
                var d = previewDragRef.current;
                if (!d) return;
                if (d.kind === "point") {
                  var pct = clientToImagePercent(e.clientX, e.clientY, previewImgRef.current);
                  if (pct) setParam(d.key, formatPointXY(pct.x, pct.y));
                  return;
                }
                if (d.kind === "split") {
                  var sp = clientToImagePercent(e.clientX, e.clientY, previewImgRef.current);
                  if (!sp) return;
                  setSplitPos(d.axis === "v" ? sp.y : sp.x);
                  return;
                }
                if (d.kind === "pan") {
                  setPreviewPan({
                    x: d.panX + (e.clientX - d.x),
                    y: d.panY + (e.clientY - d.y),
                  });
                }
              },
              onPointerUp: function () { previewDragRef.current = null; },
              onPointerCancel: function () { previewDragRef.current = null; },
              onDoubleClick: previewUrl
                ? function () {
                    if (previewZoom > 1) resetPreviewView();
                    else bumpZoom(2);
                  }
                : undefined,
            },
            previewUrl
              ? [
                  React.createElement(
                    "div",
                    {
                      key: "preview-frame",
                      style: {
                        position: "relative",
                        display: "block",
                        lineHeight: 0,
                        width: fitW,
                        height: fitH,
                        transform:
                          "translate(" + previewPan.x + "px," + previewPan.y + "px) scale(" + previewZoom + ")",
                        transformOrigin: "center center",
                      },
                    },
                    (function () {
                      var mode = canCompare ? previewMode : "full";
                      var onImgLoad = function () {
                        var img = previewImgRef.current;
                        if (!img) return;
                        applyFitLayout(img.naturalWidth, img.naturalHeight, measureStage());
                      };
                      var baseImg = {
                        display: "block",
                        width: fitW,
                        height: fitH,
                        objectFit: "fill",
                        userSelect: "none",
                        pointerEvents: "none",
                      };
                      var absImg = Object.assign({}, baseImg, {
                        position: "absolute",
                        left: 0,
                        top: 0,
                      });

                      if (!canCompare || mode === "full") {
                        return React.createElement("img", {
                          key: "preview-img",
                          ref: previewImgRef,
                          src: previewUrl,
                          alt: previewKind === "source" ? "Selected photo" : "Filter preview",
                          draggable: false,
                          onLoad: onImgLoad,
                          style: baseImg,
                        });
                      }

                      if (isSplitMode(mode)) {
                        var axis = splitAxis(mode);
                        var pos = Math.max(0, Math.min(100, Number(splitPos) || 50));
                        // Compensate preview zoom so the grab hit-area stays ~12–14 CSS px.
                        var invZ = previewZoom > 0.01 ? 1 / previewZoom : 1;
                        var handleThick = Math.max(10, Math.round(14 * invZ));
                        var handleStyle =
                          axis === "h"
                            ? {
                                position: "absolute",
                                top: 0,
                                bottom: 0,
                                left: pos + "%",
                                width: handleThick,
                                marginLeft: -handleThick / 2,
                                cursor: "col-resize",
                                zIndex: 7,
                                pointerEvents: "auto",
                                touchAction: "none",
                              }
                            : {
                                position: "absolute",
                                left: 0,
                                right: 0,
                                top: pos + "%",
                                height: handleThick,
                                marginTop: -handleThick / 2,
                                cursor: "row-resize",
                                zIndex: 7,
                                pointerEvents: "auto",
                                touchAction: "none",
                              };
                        var lineStyle =
                          axis === "h"
                            ? {
                                position: "absolute",
                                top: 0,
                                bottom: 0,
                                left: "50%",
                                width: 2,
                                marginLeft: -1,
                                background: "rgba(255,255,255,0.92)",
                                boxShadow: "0 0 0 1px rgba(0,0,0,0.55)",
                                pointerEvents: "none",
                              }
                            : {
                                position: "absolute",
                                left: 0,
                                right: 0,
                                top: "50%",
                                height: 2,
                                marginTop: -1,
                                background: "rgba(255,255,255,0.92)",
                                boxShadow: "0 0 0 1px rgba(0,0,0,0.55)",
                                pointerEvents: "none",
                              };
                        var knobStyle = {
                          position: "absolute",
                          left: "50%",
                          top: "50%",
                          width: Math.max(18, Math.round(22 * invZ)),
                          height: Math.max(18, Math.round(22 * invZ)),
                          marginLeft: -Math.max(9, Math.round(11 * invZ)),
                          marginTop: -Math.max(9, Math.round(11 * invZ)),
                          borderRadius: "50%",
                          background: T.accent || "#5b9cff",
                          border: "2px solid #fff",
                          boxShadow: "0 1px 4px rgba(0,0,0,0.55)",
                          pointerEvents: "none",
                        };
                        return [
                          React.createElement("img", {
                            key: "before",
                            src: sourceUrl,
                            alt: "Before",
                            draggable: false,
                            style: Object.assign({}, absImg, {
                              clipPath: splitClip(mode, "before", pos),
                            }),
                          }),
                          React.createElement("img", {
                            key: "after",
                            ref: previewImgRef,
                            src: filterUrl,
                            alt: "After",
                            draggable: false,
                            onLoad: onImgLoad,
                            style: Object.assign({}, absImg, {
                              clipPath: splitClip(mode, "after", pos),
                            }),
                          }),
                          React.createElement(
                            "div",
                            {
                              key: "split-handle",
                              title: "Drag to compare before / after",
                              style: handleStyle,
                              onPointerDown: function (e) {
                                e.stopPropagation();
                                e.preventDefault();
                                previewDragRef.current = {
                                  kind: "split",
                                  axis: axis,
                                  pointerId: e.pointerId,
                                };
                                try {
                                  if (previewStageRef.current) {
                                    previewStageRef.current.setPointerCapture(e.pointerId);
                                  }
                                } catch (err) { /* ignore */ }
                              },
                            },
                            React.createElement("div", { style: lineStyle }),
                            React.createElement("div", { style: knobStyle })
                          ),
                        ];
                      }

                      if (isCheckMode(mode)) {
                        var mask = checkerMask(mode, gridSizePx);
                        return [
                          React.createElement("img", {
                            key: "before",
                            src: sourceUrl,
                            alt: "Before",
                            draggable: false,
                            style: absImg,
                          }),
                          React.createElement("img", {
                            key: "after",
                            ref: previewImgRef,
                            src: filterUrl,
                            alt: "After",
                            draggable: false,
                            onLoad: onImgLoad,
                            style: Object.assign({}, absImg, {
                              WebkitMaskImage: mask,
                              maskImage: mask,
                            }),
                          }),
                        ];
                      }

                      // Duplicate: each half shows a full image.
                      var horiz =
                        mode === "dup-left" ||
                        mode === "dup-right" ||
                        mode === "dup-h";
                      var order =
                        mode === "dup-top" || mode === "dup-left"
                          ? ["after", "before"]
                          : ["before", "after"];
                      var urls = { before: sourceUrl, after: filterUrl };
                      return React.createElement(
                        "div",
                        {
                          key: "dup",
                          style: {
                            position: "relative",
                            width: fitW,
                            height: fitH,
                            display: "flex",
                            flexDirection: horiz ? "row" : "column",
                          },
                        },
                        order.map(function (layer, i) {
                          return React.createElement(
                            "div",
                            {
                              key: layer + "-" + i,
                              style: {
                                flex: 1,
                                minWidth: 0,
                                minHeight: 0,
                                overflow: "hidden",
                                position: "relative",
                                background: T.surface1,
                              },
                            },
                            React.createElement("img", {
                              ref: layer === "after" ? previewImgRef : undefined,
                              src: urls[layer],
                              alt: layer === "after" ? "After" : "Before",
                              draggable: false,
                              onLoad: layer === "after" ? onImgLoad : undefined,
                              style: {
                                display: "block",
                                width: "100%",
                                height: "100%",
                                objectFit: "contain",
                                userSelect: "none",
                                pointerEvents: "none",
                              },
                            })
                          );
                        })
                      );
                    })(),
                    gridOn
                      ? React.createElement("div", {
                          key: "preview-grid",
                          style: Object.assign(
                            {
                              position: "absolute",
                              left: 0,
                              top: 0,
                              right: 0,
                              bottom: 0,
                              pointerEvents: "none",
                              zIndex: 1,
                            },
                            centerOriginGridStyle(gridSizePx)
                          ),
                        })
                      : null,
                    // Edge rulers — same center origin as the grid (50%/50%)
                    gridOn
                      ? [
                          React.createElement("div", {
                            key: "ruler-top",
                            style: Object.assign(
                              {
                                position: "absolute",
                                left: 0,
                                top: 0,
                                right: 0,
                                height: 14,
                                pointerEvents: "none",
                                zIndex: 3,
                                boxShadow: "inset 0 -1px 0 rgba(255,255,255,0.25)",
                              },
                              centerOriginRulerStyle("x", gridSizePx)
                            ),
                          }),
                          React.createElement("div", {
                            key: "ruler-left",
                            style: Object.assign(
                              {
                                position: "absolute",
                                left: 0,
                                top: 0,
                                bottom: 0,
                                width: 14,
                                pointerEvents: "none",
                                zIndex: 3,
                                boxShadow: "inset -1px 0 0 rgba(255,255,255,0.25)",
                              },
                              centerOriginRulerStyle("y", gridSizePx)
                            ),
                          }),
                        ]
                      : null,
                    // Guide lines through points (+ crosses when grid on)
                    pointParams.length
                      ? React.createElement(
                          "div",
                          {
                            style: {
                              position: "absolute",
                              left: 0,
                              top: 0,
                              right: 0,
                              bottom: 0,
                              pointerEvents: "none",
                              zIndex: 2,
                            },
                          },
                          pointParams.map(function (p, idx) {
                            var xy = parsePointXY(
                              liveValues[p.key] != null ? liveValues[p.key] : p.default
                            );
                            var isActive = p.key === activePointKey;
                            var inv = 1 / Math.max(previewZoom, 0.01);
                            var guideColor = isActive
                              ? "rgba(255, 180, 40, 0.85)"
                              : "rgba(255,255,255,0.35)";
                            var crossSize = isActive ? 22 : 18;
                            var arm = isActive ? 2 : 1.5;
                            return React.createElement(
                              "div",
                              { key: p.key },
                              gridOn
                                ? [
                                    React.createElement("div", {
                                      key: "h",
                                      style: {
                                        position: "absolute",
                                        left: 0,
                                        right: 0,
                                        top: xy.y + "%",
                                        height: 0,
                                        borderTop: "1px " + (isActive ? "solid " : "dashed ") + guideColor,
                                        transform: "translateY(-0.5px)",
                                        opacity: isActive ? 1 : 0.7,
                                      },
                                    }),
                                    React.createElement("div", {
                                      key: "v",
                                      style: {
                                        position: "absolute",
                                        top: 0,
                                        bottom: 0,
                                        left: xy.x + "%",
                                        width: 0,
                                        borderLeft: "1px " + (isActive ? "solid " : "dashed ") + guideColor,
                                        transform: "translateX(-0.5px)",
                                        opacity: isActive ? 1 : 0.7,
                                      },
                                    }),
                                  ]
                                : null,
                              React.createElement(
                                "div",
                                {
                                  title: p.label || ("Point " + (idx + 1)),
                                  onPointerDown: function (e) {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    setActivePointKey(p.key);
                                    previewDragRef.current = {
                                      kind: "point",
                                      key: p.key,
                                      pointerId: e.pointerId,
                                    };
                                    try {
                                      if (previewStageRef.current) {
                                        previewStageRef.current.setPointerCapture(e.pointerId);
                                      }
                                    } catch (err) { /* ignore */ }
                                  },
                                  style: {
                                    position: "absolute",
                                    left: xy.x + "%",
                                    top: xy.y + "%",
                                    width: crossSize,
                                    height: crossSize,
                                    marginLeft: -crossSize / 2,
                                    marginTop: -crossSize / 2,
                                    cursor: "grab",
                                    zIndex: isActive ? 6 : 4,
                                    pointerEvents: "auto",
                                    transform: "scale(" + inv + ")",
                                    transformOrigin: "center center",
                                    userSelect: "none",
                                  },
                                },
                                gridOn
                                  ? [
                                      React.createElement("div", {
                                        key: "cx",
                                        style: {
                                          position: "absolute",
                                          left: "50%",
                                          top: "50%",
                                          width: crossSize,
                                          height: arm,
                                          marginLeft: -crossSize / 2,
                                          marginTop: -arm / 2,
                                          background: isActive ? T.accent : "#fff",
                                          boxShadow: "0 0 0 1px rgba(0,0,0,0.65)",
                                        },
                                      }),
                                      React.createElement("div", {
                                        key: "cy",
                                        style: {
                                          position: "absolute",
                                          left: "50%",
                                          top: "50%",
                                          width: arm,
                                          height: crossSize,
                                          marginLeft: -arm / 2,
                                          marginTop: -crossSize / 2,
                                          background: isActive ? T.accent : "#fff",
                                          boxShadow: "0 0 0 1px rgba(0,0,0,0.65)",
                                        },
                                      }),
                                      pointParams.length > 1
                                        ? React.createElement(
                                            "span",
                                            {
                                              key: "n",
                                              style: {
                                                position: "absolute",
                                                left: crossSize - 2,
                                                top: -2,
                                                fontSize: T.textSm,
                                                fontWeight: 700,
                                                color: "#fff",
                                                textShadow: "0 0 3px #000, 0 1px 2px #000",
                                                lineHeight: 1,
                                              },
                                            },
                                            String(idx + 1)
                                          )
                                        : null,
                                    ]
                                  : React.createElement(
                                      "div",
                                      {
                                        style: {
                                          width: "100%",
                                          height: "100%",
                                          borderRadius: "50%",
                                          boxSizing: "border-box",
                                          background: isActive ? T.accent : T.sliderFill,
                                          border: "2px solid " + (isActive ? "#fff" : T.surface0),
                                          boxShadow: "0 0 0 1px " + T.border + ", 0 1px 4px rgba(0,0,0,0.45)",
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          fontSize: T.textSm,
                                          fontWeight: 700,
                                          color: isActive ? "#000" : T.text,
                                        },
                                      },
                                      pointParams.length > 1 ? String(idx + 1) : "•"
                                    )
                              )
                            );
                          })
                        )
                      : null
                  ),
                  // Bottom-left: Grid + View (one bar — View used to cover Grid)
                  React.createElement(
                    "div",
                    {
                      key: "grid-view-controls",
                      onPointerDown: stopChromeEvent,
                      onWheel: stopChromeEvent,
                      style: {
                        position: "absolute",
                        left: 10,
                        bottom: 10,
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 8,
                        alignItems: "center",
                        padding: "6px 8px",
                        borderRadius: 6,
                        background: T.surface3,
                        border: "1px solid " + T.border,
                        zIndex: 8,
                        maxWidth: "58%",
                      },
                    },
                    React.createElement(UiButton, {
                      title: gridOn ? "Hide grid / guides / rulers" : "Show grid / guides / rulers",
                      onClick: function () { setGridEnabled(!gridOn); },
                      style: Object.assign(
                        { padding: "2px 10px" },
                        gridOn ? { borderColor: T.accent, color: T.accent } : {}
                      ),
                    }, "Grid"),
                    gridOn
                      ? React.createElement(
                          "label",
                          {
                            key: "grid-slider-wrap",
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: T.textSm,
                              color: T.textMuted,
                            },
                          },
                          React.createElement("span", { style: { whiteSpace: "nowrap" } }, "Size"),
                          React.createElement("input", {
                            type: "range",
                            min: GRID_PX_MIN,
                            max: GRID_PX_MAX,
                            step: 1,
                            value: gridSizePx,
                            onChange: function (e) { setGridSize(e.target.value); },
                            style: { width: 72 },
                            title: "Grid cell size in pixels",
                          }),
                          React.createElement(
                            "span",
                            {
                              style: {
                                fontVariantNumeric: "tabular-nums",
                                color: T.text,
                                minWidth: 34,
                              },
                            },
                            gridSizePx + "px"
                          )
                        )
                      : null,
                    React.createElement(
                      "label",
                      {
                        key: "view-mode",
                        title: canCompare
                          ? "Before / after preview layout (G'MIC-Qt style)"
                          : "Run Preview once to unlock before/after modes",
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: T.textSm,
                          color: T.textMuted,
                          opacity: canCompare ? 1 : 0.65,
                        },
                      },
                      React.createElement("span", { style: { whiteSpace: "nowrap" } }, "View"),
                      React.createElement(
                        "select",
                        {
                          value: canCompare ? previewMode : "full",
                          disabled: !canCompare,
                          onChange: function (e) { setPreviewModeId(e.target.value); },
                          style: {
                            fontSize: T.textSm,
                            maxWidth: 150,
                            background: T.surface2 || T.surface1,
                            color: T.text,
                            border: "1px solid " + T.border,
                            borderRadius: 4,
                            padding: "2px 4px",
                          },
                        },
                        PREVIEW_MODES.map(function (m) {
                          return React.createElement(
                            "option",
                            { key: m.id, value: m.id },
                            m.label
                          );
                        })
                      )
                    )
                  ),
                  React.createElement(
                    "div",
                    {
                      key: "zoom-controls",
                      onPointerDown: stopChromeEvent,
                      onWheel: stopChromeEvent,
                      style: {
                        position: "absolute",
                        right: 10,
                        bottom: 10,
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                        padding: "6px 8px",
                        borderRadius: 6,
                        background: T.surface3,
                        border: "1px solid " + T.border,
                        zIndex: 8,
                        maxWidth: "40%",
                      },
                    },
                    React.createElement(UiButton, {
                      title: "Fit image to the preview pane (re-measures after split-screen)",
                      onClick: resetPreviewView,
                      style: Object.assign(
                        { padding: "2px 10px" },
                        previewZoom <= 1 ? { borderColor: T.accent, color: T.accent } : {}
                      ),
                    }, "Fit"),
                    React.createElement(
                      "label",
                      {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: T.textSm,
                          color: T.textMuted,
                          minWidth: 0,
                          flex: 1,
                        },
                      },
                      React.createElement("span", { style: { whiteSpace: "nowrap" } }, "Zoom"),
                      React.createElement("input", {
                        type: "range",
                        min: 1,
                        max: 8,
                        step: 0.05,
                        value: previewZoom,
                        onChange: function (e) { setZoomLevel(e.target.value); },
                        style: { width: 90, maxWidth: "100%" },
                        title: "Zoom (1 = fit to pane)",
                      }),
                      React.createElement(
                        "span",
                        {
                          style: {
                            fontVariantNumeric: "tabular-nums",
                            color: T.text,
                            minWidth: 36,
                          },
                        },
                        previewZoom <= 1.01 ? "Fit" : Math.round(previewZoom * 100) + "%"
                      )
                    )
                  ),
                  labOpen && labResults.length
                    ? React.createElement(
                        "div",
                        {
                          key: "lab-sheet",
                          onPointerDown: stopChromeEvent,
                          onWheel: stopChromeEvent,
                          style: {
                            position: "absolute",
                            left: 10,
                            right: 10,
                            top: 10,
                            maxHeight: "42%",
                            overflow: "auto",
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 6,
                            padding: 8,
                            borderRadius: 8,
                            background: "rgba(0,0,0,0.55)",
                            border: "1px solid " + T.border,
                            zIndex: 9,
                          },
                        },
                        labResults.map(function (r, i) {
                          return React.createElement(
                            "button",
                            {
                              key: "lab-" + i,
                              type: "button",
                              title: r.label,
                              onClick: function () {
                                setValues(Object.assign({}, r.values));
                                fetch(r.url)
                                  .then(function (res) { return res.blob(); })
                                  .then(function (b) { showPreview(b, "filter"); })
                                  .catch(function () { /* ignore */ });
                                setStatus("Lab pick · " + r.label);
                              },
                              style: {
                                width: 72,
                                padding: 0,
                                border: "1px solid " + T.border,
                                borderRadius: 4,
                                overflow: "hidden",
                                background: T.surface2 || T.surface1,
                                cursor: "pointer",
                              },
                            },
                            React.createElement("img", {
                              src: r.url,
                              alt: r.label,
                              style: { display: "block", width: "100%", height: 54, objectFit: "cover" },
                            }),
                            React.createElement(
                              "div",
                              {
                                style: {
                                  fontSize: T.text2xs,
                                  padding: "2px 3px",
                                  color: T.text,
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                },
                              },
                              r.label
                            )
                          );
                        })
                      )
                    : null,
                ]
              : React.createElement(
                  "div",
                  {
                    style: {
                      color: T.textMuted,
                      textAlign: "center",
                      padding: 24,
                    },
                  },
                  "Select a photo in Library — it appears here. Adjust a filter to preview."
                )
          ),

          // Filter stack (right rail — independent of filter params)
          React.createElement(
            "div",
            {
              style: {
                width: 260,
                minWidth: 220,
                borderLeft: "1px solid " + T.border,
                padding: 14,
                overflow: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 10,
                background: T.surface0,
              },
            },
            React.createElement(
              "div",
              { style: { fontWeight: 600, fontSize: T.textSm } },
              "Stack" +
                (enabledStackSteps(filterStack).length
                  ? " · " + enabledStackSteps(filterStack).length + " active"
                  : "")
            ),
            React.createElement(
              "div",
              { style: { fontSize: T.textSm, color: T.textMuted, lineHeight: 1.35 } },
              "Chain filters top→bottom (e.g. Frame → Page Curl). Add fills the next empty slot."
            ),
            React.createElement(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: 4 } },
              filterStack.map(function (step, idx) {
                var active = step.slotId === stackEditSlotId;
                return React.createElement(
                  "div",
                  {
                    key: step.slotId,
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "5px 6px",
                      borderRadius: 4,
                      border: active ? "1px solid var(--color-accent)" : "1px solid " + T.border,
                      background: active ? (T.surface2 || T.surface1) : "transparent",
                      opacity: step.enabled === false ? 0.45 : 1,
                    },
                  },
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      title: step.enabled === false ? "Enable step" : "Disable step",
                      disabled: busy,
                      onClick: function () {
                        setFilterStack(function (prev) {
                          return prev.map(function (s) {
                            if (s.slotId !== step.slotId) return s;
                            return Object.assign({}, s, { enabled: s.enabled === false });
                          });
                        });
                      },
                      style: {
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        color: T.text,
                        padding: 0,
                        width: 18,
                      },
                    },
                    step.enabled === false ? "○" : "●"
                  ),
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      disabled: busy,
                      onClick: function () { selectStackStep(step.slotId, step); },
                      style: {
                        flex: 1,
                        border: "none",
                        background: "transparent",
                        textAlign: "left",
                        cursor: "pointer",
                        color: T.text,
                        fontSize: T.textSm,
                        padding: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      },
                      title: (step.command || "") + " — click to edit params",
                    },
                    idx + 1 + ". " + (step.name || step.command || "?")
                  ),
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      disabled: busy || idx === 0,
                      title: "Move up",
                      onClick: function () {
                        setFilterStack(function (prev) {
                          if (idx <= 0) return prev;
                          var next = prev.slice();
                          var tmp = next[idx - 1];
                          next[idx - 1] = next[idx];
                          next[idx] = tmp;
                          return next;
                        });
                      },
                      style: { border: "none", background: "transparent", cursor: "pointer", color: T.textMuted, padding: 0 },
                    },
                    "↑"
                  ),
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      disabled: busy || idx >= filterStack.length - 1,
                      title: "Move down",
                      onClick: function () {
                        setFilterStack(function (prev) {
                          if (idx >= prev.length - 1) return prev;
                          var next = prev.slice();
                          var tmp = next[idx + 1];
                          next[idx + 1] = next[idx];
                          next[idx] = tmp;
                          return next;
                        });
                      },
                      style: { border: "none", background: "transparent", cursor: "pointer", color: T.textMuted, padding: 0 },
                    },
                    "↓"
                  ),
                  React.createElement(
                    "button",
                    {
                      type: "button",
                      disabled: busy,
                      title: "Remove from stack",
                      onClick: function () {
                        setFilterStack(function (prev) {
                          return prev.filter(function (s) { return s.slotId !== step.slotId; });
                        });
                        if (stackEditSlotId === step.slotId) setStackEditSlotId(null);
                      },
                      style: { border: "none", background: "transparent", cursor: "pointer", color: T.textMuted, padding: 0 },
                    },
                    "×"
                  )
                );
              }),
              filterStack.length < STACK_MAX_STEPS
                ? React.createElement(
                    "div",
                    {
                      key: "empty-slot",
                      style: {
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "6px 8px",
                        borderRadius: 4,
                        border: "1px dashed " + T.border,
                        color: T.textMuted,
                        fontSize: T.textSm,
                      },
                    },
                    React.createElement(
                      "span",
                      { style: { opacity: 0.7 } },
                      filterStack.length + 1 + "."
                    ),
                    React.createElement(
                      "span",
                      { style: { flex: 1, fontStyle: "italic" } },
                      "empty slot"
                    )
                  )
                : null
            ),
            React.createElement(
              UiButton,
              {
                onClick: addCurrentToStack,
                disabled: busy || !selected || filterStack.length >= STACK_MAX_STEPS,
                title: "Put the current filter + settings into the next empty slot (does not overwrite existing slots)",
              },
              filterStack.length >= STACK_MAX_STEPS
                ? "Stack full"
                : "+ Add to empty slot"
            ),
            filterStack.length
              ? React.createElement(
                  UiButton,
                  {
                    onClick: function () {
                      setFilterStack([]);
                      setStackEditSlotId(null);
                      setStatus("Stack cleared");
                    },
                    disabled: busy,
                  },
                  "Clear stack"
                )
              : null,
            React.createElement("hr", {
              style: { border: "none", borderTop: "1px solid " + T.border, margin: "4px 0" },
            }),
            React.createElement(
              "div",
              { style: { fontSize: T.textSm, fontWeight: 600, color: T.textMuted } },
              "G'MIC templates"
            ),
            React.createElement(
              "div",
              { style: { display: "flex", gap: 6 } },
              React.createElement("input", {
                type: "text",
                value: templateName,
                placeholder: "Template name…",
                disabled: busy || !filterStack.length,
                onChange: function (e) { setTemplateName(e.target.value); },
                style: {
                  flex: 1,
                  minWidth: 0,
                  fontSize: T.textSm,
                  padding: "4px 8px",
                  borderRadius: 4,
                  border: "1px solid " + T.border,
                  background: T.surface1 || T.surface0,
                  color: T.text,
                },
              }),
              React.createElement(
                UiButton,
                {
                  onClick: saveCurrentStackAsTemplate,
                  disabled: busy || !filterStack.length,
                  title: "Save stack as template. Same name overwrites the existing template.",
                },
                "Save"
              )
            ),
            React.createElement(
              "div",
              { style: { fontSize: T.textXs, color: T.textMuted, lineHeight: 1.3 } },
              "Same name → overwrites."
            ),
            stackTemplates.length
              ? React.createElement(
                  "div",
                  { style: { display: "flex", flexDirection: "column", gap: 3, maxHeight: 160, overflow: "auto" } },
                  stackTemplates.map(function (tpl) {
                    return React.createElement(
                      "div",
                      {
                        key: tpl.id,
                        style: { display: "flex", alignItems: "center", gap: 4 },
                      },
                      renameTplId === tpl.id
                        ? React.createElement("input", {
                            value: renameDraft,
                            autoFocus: true,
                            disabled: busy,
                            onChange: function (e) { setRenameDraft(e.target.value); },
                            onKeyDown: function (e) {
                              if (e.key === "Enter") { e.preventDefault(); commitRenameStackTemplate(); }
                              if (e.key === "Escape") { e.preventDefault(); cancelRenameStackTemplate(); }
                            },
                            style: { flex: 1, minWidth: 0, fontSize: T.textSm },
                          })
                        : React.createElement(
                        "button",
                        {
                          type: "button",
                          disabled: busy,
                          onClick: function () { loadStackTemplate(tpl.id); },
                          style: {
                            flex: 1,
                            border: "none",
                            background: "transparent",
                            textAlign: "left",
                            cursor: "pointer",
                            color: T.text,
                            fontSize: T.textSm,
                            padding: "2px 0",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          },
                          title: (tpl.steps || []).map(function (s) { return s.name; }).join(" → "),
                        },
                        tpl.name + " (" + ((tpl.steps && tpl.steps.length) || 0) + ")"
                      ),
                      renameTplId === tpl.id
                        ? React.createElement(
                          "button",
                          {
                            type: "button",
                            disabled: busy,
                            onClick: commitRenameStackTemplate,
                            style: { border: "none", background: "transparent", cursor: "pointer", color: T.text, padding: 0, fontSize: T.textSm },
                          },
                          "Save"
                        )
                        : React.createElement(
                        "button",
                        {
                          type: "button",
                          disabled: busy,
                          title: "Rename template",
                          onClick: function () { beginRenameStackTemplate(tpl); },
                          style: { border: "none", background: "transparent", cursor: "pointer", color: T.textMuted, padding: 0, fontSize: T.textSm },
                        },
                        "✎"
                      ),
                      renameTplId === tpl.id
                        ? React.createElement(
                          "button",
                          {
                            type: "button",
                            disabled: busy,
                            onClick: cancelRenameStackTemplate,
                            style: { border: "none", background: "transparent", cursor: "pointer", color: T.textMuted, padding: 0, fontSize: T.textSm },
                          },
                          "Cancel"
                        )
                        : null,
                      React.createElement(
                        "button",
                        {
                          type: "button",
                          disabled: busy,
                          title: "Delete template",
                          onClick: function () { deleteStackTemplate(tpl.id); },
                          style: { border: "none", background: "transparent", cursor: "pointer", color: T.textMuted, padding: 0, fontSize: T.textSm },
                        },
                        "×"
                      )
                    );
                  })
                )
              : React.createElement(
                  "div",
                  { style: { fontSize: T.textSm, color: T.textMuted } },
                  "No saved templates yet."
                ),
            React.createElement("hr", {
              style: { border: "none", borderTop: "1px solid " + T.border, margin: "4px 0" },
            }),
            React.createElement(
              "div",
              { style: { fontSize: T.textSm, fontWeight: 600, color: T.textMuted } },
              "Bakes on this photo" +
                (bakeEntries.length ? " · " + bakeEntries.length : "")
            ),
            React.createElement(
              "div",
              { style: { fontSize: T.textXs, color: T.textMuted, lineHeight: 1.35 } },
              bakePhotoId
                ? "Photo: " + (photoLabelQuick(bakePhotoId) || bakePhotoId.slice(0, 8) + "…")
                : "No photo focused."
            ),
            React.createElement(
              "div",
              { style: { fontSize: T.textXs, color: T.textMuted, lineHeight: 1.35 } },
              bakeHistory.canStore()
                ? "Recipes for the focused Library photo only. A bake result stays empty until you bake from it."
                : "Needs Safelight photo data (develop.getPhotoData) to remember bakes."
            ),
            bakePhotoId && bakeEntries.length
              ? React.createElement(
                  "div",
                  { style: { display: "flex", flexDirection: "column", gap: 4, maxHeight: 200, overflow: "auto" } },
                  bakeEntries.map(function (entry) {
                    return React.createElement(
                      "div",
                      {
                        key: entry.id,
                        style: {
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                          padding: "6px 8px",
                          borderRadius: 4,
                          border: "1px solid " + T.border,
                          background: T.surface1 || T.surface0,
                        },
                      },
                      React.createElement(
                        "div",
                        { style: { fontSize: T.textSm, fontWeight: 600, lineHeight: 1.3 } },
                        entry.label
                      ),
                      React.createElement(
                        "div",
                        { style: { fontSize: T.textXs, color: T.textMuted } },
                        bakeHistory.formatWhen(entry.at) +
                          (entry.resultIds && entry.resultIds.length
                            ? " · " + entry.resultIds.length + " result" + (entry.resultIds.length === 1 ? "" : "s")
                            : "")
                      ),
                      React.createElement(
                        "div",
                        { style: { display: "flex", gap: 6 } },
                        React.createElement(
                          UiButton,
                          {
                            onClick: function () { loadBakeEntry(entry); },
                            disabled: busy,
                            title: "Put this bake's filters back into Studio",
                          },
                          "Load"
                        ),
                        React.createElement(
                          UiButton,
                          {
                            onClick: function () {
                              loadBakeEntry(entry);
                              setTimeout(function () { run(true); }, 40);
                            },
                            disabled: busy,
                            title: "Load this bake and Apply again (new file in the stack)",
                          },
                          "Bake again"
                        ),
                        React.createElement(
                          "button",
                          {
                            type: "button",
                            disabled: busy,
                            title: "Remove from this photo's history (does not delete the baked file)",
                            onClick: function () { forgetBakeEntry(entry.id); },
                            style: {
                              border: "none",
                              background: "transparent",
                              cursor: "pointer",
                              color: T.textMuted,
                              padding: 0,
                              fontSize: T.textSm,
                              marginLeft: "auto",
                            },
                          },
                          "×"
                        )
                      )
                    );
                  })
                )
              : React.createElement(
                  "div",
                  { style: { fontSize: T.textSm, color: T.textMuted } },
                  bakePhotoId
                    ? "Nothing stored on this photo. Apply from it to add a recipe here."
                    : "Open a photo to see recipes stored on it."
                )
          )
        ),

        // Footer
        React.createElement(
          "div",
          {
            style: {
              padding: "10px 16px",
              borderTop: "1px solid " + T.border,
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
            },
          },
          React.createElement(
            UiButton,
            {
              onClick: function () { run(false); },
              disabled: busy || (cannotRun && !enabledStackSteps(filterStack).length),
              title: enabledStackSteps(filterStack).length
                ? "Preview stack: " + stackFilterLabel(filterStack)
                : "Preview current filter",
            },
            enabledStackSteps(filterStack).length > 1
              ? "Preview stack (" + enabledStackSteps(filterStack).length + ")"
              : "Preview"
          ),
          React.createElement(
            UiButton,
            {
              variant: "primary",
              onClick: function () { run(true); },
              disabled: busy || (cannotRun && !enabledStackSteps(filterStack).length),
              title: enabledStackSteps(filterStack).length
                ? "Apply stack: " + stackFilterLabel(filterStack)
                : "Apply current filter",
            },
            enabledStackSteps(filterStack).length > 1
              ? "Apply stack (" + enabledStackSteps(filterStack).length + ")"
              : "Apply to photo"
          ),
          layersPresent
            ? React.createElement(
                UiButton,
                {
                  onClick: function () { sendToImageLayers(); },
                  disabled: busy || (cannotRun && !enabledStackSteps(filterStack).length),
                  title: "Run this filter and send the PNG into Image Layers. If Image Layers offered a layer for this photo, those pixels are replaced and the mask stays.",
                },
                (function () {
                  var photoId = targetPhotoId();
                  var offer = layerOffer;
                  var replace =
                    photoId &&
                    offer &&
                    String(offer.photoId || "") === photoId &&
                    typeof offer.layerId === "string" &&
                    offer.layerId;
                  return replace ? "Replace layer" : "To layers";
                })()
              )
            : null,
          React.createElement(
            UiButton,
            {
              onClick: function () { runBatch(); },
              disabled:
                busy ||
                applyCount < 1 ||
                (cannotRun && !enabledStackSteps(filterStack).length),
              title: applyCount < 1
                ? "Select one or more main photos in the Library first"
                : enabledStackSteps(filterStack).length
                  ? "Run stack on each selected photo. Opens Library only when the full batch is done."
                  : needOtherLayer
                    ? "Apply on main photo(s) only — the other-layer photo is input, not a target"
                    : "Run this filter on each selected Library photo. Opens Library only when done.",
              style: { opacity: applyCount < 1 ? 0.5 : 1 },
            },
            applyCount > 0
              ? (enabledStackSteps(filterStack).length
                  ? "Apply stack to selection (" + applyCount + ")"
                  : needOtherLayer
                    ? "Apply to main (" + applyCount + ")"
                    : "Apply to selection (" + applyCount + ")")
              : "Apply to selection"
          ),
          kit.Checkbox
            ? React.createElement(kit.Checkbox, {
                checked: keepExif,
                label: "Keep EXIF",
                title: "Copy the source photo's camera, lens, exposure and captured time onto the new photo.",
                onChange: function (on) {
                  setKeepExif(on);
                  saveKeepExif(on);
                },
              })
            : React.createElement(
                "label",
                {
                  title: "Copy the source photo's camera, lens, exposure and captured time onto the new photo.",
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: T.textSm,
                    color: T.text,
                    userSelect: "none",
                  },
                },
                React.createElement("input", {
                  type: "checkbox",
                  checked: keepExif,
                  onChange: function (e) {
                    var on = !!e.target.checked;
                    setKeepExif(on);
                    saveKeepExif(on);
                  },
                }),
                "Keep EXIF"
              ),
          React.createElement(
            UiButton,
            {
              variant: busy ? "danger" : undefined,
              onClick: stop,
              disabled: !busy,
              title: "Stop the running preview / apply / batch (also stops gmic)",
              style: { opacity: busy ? 1 : 0.55 },
            },
            "■ Stop"
          ),
          React.createElement(
            "span",
            {
              style: {
                marginLeft: 8,
                fontSize: T.textSm,
                color: T.textMuted,
              },
            },
            status
          )
        )
      )
    );
  }

  api.registerModule({
    id: "gmic-studio-api",
    label: "G'MIC Studio",
    order: 81,
    component: GmicStudioView,
  });

  if (api.registerPanel) {
    api.registerPanel({
      id: "com.gmic.studio.api.panel",
      title: "G'MIC Studio",
      modules: ["library", "develop", "gmic-studio-api"],
      component: function GmicPanel() {
        return React.createElement(
          "div",
          { style: { padding: 12 } },
          React.createElement(
            "p",
            { style: { marginTop: 0, fontSize: T.textSm, lineHeight: 1.4 } },
            "Open G'MIC Studio."
          ),
          React.createElement(
            (api.ui && api.ui.Button) || "button",
            {
              onClick: function () { if (api.navigation) api.navigation.goTo("gmic-studio-api"); },
              style: { padding: "6px 12px", fontWeight: 600 },
            },
            "Open G'MIC Studio"
          )
        );
      },
      modules: ["library", "develop", "gmic-studio-api"],
      defaultDock: { module: "develop", direction: "right", width: 240 },
    });
  }

  // Terminal verb for this API build — never steal Anthony's `gmic` or bridge `gmic-studio`.
  if (api.commands && typeof api.commands.register === "function") {
    api.commands.register({
      name: "gmic-studio-api",
      summary: "G'MIC Studio: status / filter list via api.programs",
      usage: ["gmic-studio-api" + " status", "gmic-studio-api" + " filters [search]"],
      examples: ["gmic-studio-api" + " status", "gmic-studio-api" + " filters sharpen"],
      subcommands: [
        { name: "status", summary: "gmic program and catalogue" },
        { name: "filters", summary: "List catalogue filters (optional search words)" },
      ],
      async run(ctx) {
        var words = (ctx.words || []).map(function (w) { return String(w); });
        var sub = (words[0] || "status").toLowerCase();
        if (sub === "help" || sub === "--help" || sub === "-h") {
          if (ctx.print) ctx.print("gmic-studio-api" + " status | " + "gmic-studio-api" + " filters [search]");
          return;
        }
        if (sub === "status") {
          var h = await checkBridge();
          var line = h.ok
            ? "api.programs OK · gmic " +
              ((h.gmic && h.gmic.version) || (h.gmic && h.gmic.available ? "available" : "missing"))
            : "G'MIC not ready · " + (h.error || "unavailable");
          if (ctx.print) ctx.print(line);
          if (ctx.result) ctx.result(h);
          return;
        }
        if (sub === "filters") {
          var search = words.slice(1).join(" ").trim().toLowerCase();
          var cat = await loadFilters(false);
          var filters = (cat && cat.filters) || [];
          var shown = 0;
          for (var i = 0; i < filters.length; i++) {
            var f = filters[i];
            var hay = ((f.category || "") + " " + (f.name || "") + " " + (f.command || "")).toLowerCase();
            if (search && hay.indexOf(search) < 0) continue;
            if (ctx.print) {
              ctx.print((f.category || "?") + " › " + (f.name || f.command) + "   " + (f.command || ""));
            }
            shown++;
            if (shown >= 200) {
              if (ctx.print) ctx.print("… truncated at 200");
              break;
            }
          }
          if (!shown && ctx.info) {
            ctx.info(search ? 'No filter matches "' + search + '".' : "No filters in catalogue.");
          }
          if (ctx.result) ctx.result({ count: shown, search: search || null });
          return;
        }
        if (ctx.print) {
          ctx.print(
            "Unknown subcommand. Use the G'MIC Studio module to Apply. " +
              "Use this Studio module to Apply, or anthonyreimche/GMIC's `gmic` verb."
          );
        }
      },
    });
    console.log("[gmic-studio-api] Terminal command registered:", "gmic-studio-api");
  } else {
    console.log("[gmic-studio-api] Terminal: api.commands missing");
  }
}

export function deactivate() {}
