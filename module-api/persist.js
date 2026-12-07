/**
 * Studio state in api.settings.
 * The first read of each key copies the old com.gmic.studio.* localStorage
 * value across and then drops it, so an existing stack, favorites and the
 * Preferences fields survive the move.
 * The G'MIC catalogue cache stays in localStorage: it is a dump of the
 * filter list, not a setting.
 */

const LEGACY = {
  filterMemory: "com.gmic.studio.filterMemory",
  previewGrid: "com.gmic.studio.previewGrid",
  previewMode: "com.gmic.studio.previewMode",
  layerPhotos: "com.gmic.studio.layerPhotos",
  favorites: "com.gmic.studio.favorites",
  knownFilterIds: "com.gmic.studio.knownFilterIds",
  newFilterIds: "com.gmic.studio.newFilterIds",
  filterStack: "com.gmic.studio.filterStack",
  stackTemplates: "com.gmic.studio.stackTemplates",
  prefs: "com.gmic.studio.prefs",
  keepExif: "com.gmic.studio.keepExif",
};

const PREF_KEYS = [
  "outputFormat",
  "outputQuality",
  "outputNameTemplate",
  "outputLocation",
  "outputSubfolderName",
  "importKeywords",
  "autoStackResults",
  "previewMaxEdge",
  "applyMaxEdge",
  "autoPreviewDelaySec",
];

const GRID_PX_MIN = 8;
const GRID_PX_MAX = 80;
const GRID_PX_DEFAULT = 32;
const MEMORY_MAX_FILTERS = 80;

function parseJson(raw) {
  return JSON.parse(raw);
}

export function createPersist(api) {
  function settingsGet(key) {
    try {
      if (!api.settings || typeof api.settings.get !== "function") return undefined;
      return api.settings.get(key);
    } catch (e) {
      return undefined;
    }
  }

  function settingsSet(key, value) {
    try {
      if (!api.settings || typeof api.settings.set !== "function") return false;
      api.settings.set(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function legacyRaw(legacyKey) {
    try {
      return localStorage.getItem(legacyKey);
    } catch (e) {
      return null;
    }
  }

  function dropLegacy(legacyKey) {
    try { localStorage.removeItem(legacyKey); } catch (e) { /* ignore */ }
  }

  function read(key, legacyKey, parse) {
    var host = settingsGet(key);
    if (host !== undefined && host !== null) return host;
    var raw = legacyRaw(legacyKey);
    if (raw == null || raw === "") return undefined;
    var value;
    try {
      value = parse ? parse(raw) : raw;
    } catch (e) {
      return undefined;
    }
    if (value === undefined) return undefined;
    if (settingsSet(key, value)) dropLegacy(legacyKey);
    return value;
  }

  function write(key, legacyKey, value) {
    if (settingsSet(key, value)) {
      dropLegacy(legacyKey);
      return;
    }
    try { localStorage.setItem(legacyKey, typeof value === "string" ? value : JSON.stringify(value)); }
    catch (e) { /* ignore */ }
  }

  function migrateSharedPrefs() {
    var raw = legacyRaw(LEGACY.prefs);
    if (raw == null || raw === "") return;
    var prefs;
    try { prefs = JSON.parse(raw); } catch (e) { return; }
    if (!prefs || typeof prefs !== "object") return;
    PREF_KEYS.forEach(function (key) {
      if (!Object.prototype.hasOwnProperty.call(prefs, key)) return;
      settingsSet(key, prefs[key]);
    });
    dropLegacy(LEGACY.prefs);
  }

  function dedupeIds(list) {
    var out = [];
    var seen = Object.create(null);
    (Array.isArray(list) ? list : []).forEach(function (id) {
      var s = String(id || "");
      if (!s || seen[s]) return;
      seen[s] = true;
      out.push(s);
    });
    return out;
  }

  function loadPreviewMode(modes) {
    var id = read("previewMode", LEGACY.previewMode, function (raw) { return String(raw); });
    id = String(id || "full");
    var ok = (modes || []).some(function (m) { return m.id === id; });
    return ok ? id : "full";
  }

  function savePreviewMode(id) {
    write("previewMode", LEGACY.previewMode, String(id || "full"));
  }

  function loadGridPrefs() {
    var p = read("previewGrid", LEGACY.previewGrid, parseJson);
    if (!p || typeof p !== "object") return { on: false, sizePx: GRID_PX_DEFAULT };
    var size = Number(p.sizePx != null ? p.sizePx : p.sizePct);
    if (p.sizePx == null && p.sizePct != null) size = GRID_PX_DEFAULT;
    if (!Number.isFinite(size)) size = GRID_PX_DEFAULT;
    return {
      on: !!p.on,
      sizePx: Math.max(GRID_PX_MIN, Math.min(GRID_PX_MAX, Math.round(size))),
    };
  }

  function saveGridPrefs(prefs) {
    write("previewGrid", LEGACY.previewGrid, {
      on: !!(prefs && prefs.on),
      sizePx: Math.max(
        GRID_PX_MIN,
        Math.min(GRID_PX_MAX, Math.round(Number(prefs && prefs.sizePx) || GRID_PX_DEFAULT))
      ),
    });
  }

  function loadLayerPrefs() {
    var p = read("layerPhotos", LEGACY.layerPhotos, parseJson);
    if (!p || typeof p !== "object") return { front: "", back: "" };
    return {
      front: p.front ? String(p.front) : "",
      back: p.back ? String(p.back) : "",
    };
  }

  function saveLayerPrefs(front, back) {
    write("layerPhotos", LEGACY.layerPhotos, {
      front: front ? String(front) : "",
      back: back ? String(back) : "",
    });
  }

  function loadIdList(key, legacyKey) {
    var parsed = read(key, legacyKey, parseJson);
    return dedupeIds(parsed);
  }

  function saveIdList(key, legacyKey, ids) {
    write(key, legacyKey, dedupeIds(ids));
  }

  function loadFavorites() {
    return loadIdList("favorites", LEGACY.favorites);
  }

  function saveFavorites(ids) {
    saveIdList("favorites", LEGACY.favorites, ids);
  }

  function loadKnownFilterIds() {
    return loadIdList("knownFilterIds", LEGACY.knownFilterIds);
  }

  function saveKnownFilterIds(ids) {
    saveIdList("knownFilterIds", LEGACY.knownFilterIds, ids);
  }

  function loadNewFilterIds() {
    return loadIdList("newFilterIds", LEGACY.newFilterIds);
  }

  function saveNewFilterIds(ids) {
    saveIdList("newFilterIds", LEGACY.newFilterIds, ids);
  }

  function loadFilterMemory() {
    var parsed = read("filterMemory", LEGACY.filterMemory, parseJson);
    if (!parsed || typeof parsed !== "object") {
      return { lastFilterId: null, lastCategory: "All", byId: {} };
    }
    return {
      lastFilterId: parsed.lastFilterId ? String(parsed.lastFilterId) : null,
      lastCategory: parsed.lastCategory ? String(parsed.lastCategory) : "All",
      byId: parsed.byId && typeof parsed.byId === "object" ? parsed.byId : {},
    };
  }

  function saveFilterMemory(filterId, values, category) {
    if (!filterId) return;
    try {
      var mem = loadFilterMemory();
      mem.lastFilterId = filterId;
      if (category) mem.lastCategory = category;
      mem.byId = mem.byId || {};
      mem.byId[filterId] = { values: values || {}, savedAt: Date.now() };
      var entries = Object.keys(mem.byId).map(function (id) {
        return { id: id, savedAt: (mem.byId[id] && mem.byId[id].savedAt) || 0 };
      });
      if (entries.length > MEMORY_MAX_FILTERS) {
        entries.sort(function (a, b) { return a.savedAt - b.savedAt; });
        entries.slice(0, entries.length - MEMORY_MAX_FILTERS).forEach(function (e) {
          delete mem.byId[e.id];
        });
      }
      write("filterMemory", LEGACY.filterMemory, mem);
    } catch (e) {
      console.warn("[gmic-studio-api] saveFilterMemory", e);
    }
  }

  function loadKeepExif() {
    var host = settingsGet("keepExif");
    if (typeof host === "boolean") return host;
    var raw = legacyRaw(LEGACY.keepExif);
    if (raw == null || raw === "") return true;
    var on = raw === "1" || raw === "true";
    if (settingsSet("keepExif", on)) dropLegacy(LEGACY.keepExif);
    return on;
  }

  function saveKeepExif(on) {
    write("keepExif", LEGACY.keepExif, !!on);
  }

  function loadJsonList(key, legacyKey) {
    var parsed = read(key, legacyKey, parseJson);
    return Array.isArray(parsed) ? parsed : null;
  }

  function saveJson(key, legacyKey, value) {
    write(key, legacyKey, value);
  }

  migrateSharedPrefs();

  return {
    loadPreviewMode: loadPreviewMode,
    savePreviewMode: savePreviewMode,
    loadGridPrefs: loadGridPrefs,
    saveGridPrefs: saveGridPrefs,
    loadLayerPrefs: loadLayerPrefs,
    saveLayerPrefs: saveLayerPrefs,
    loadFavorites: loadFavorites,
    saveFavorites: saveFavorites,
    loadKnownFilterIds: loadKnownFilterIds,
    saveKnownFilterIds: saveKnownFilterIds,
    loadNewFilterIds: loadNewFilterIds,
    saveNewFilterIds: saveNewFilterIds,
    loadFilterMemory: loadFilterMemory,
    saveFilterMemory: saveFilterMemory,
    loadKeepExif: loadKeepExif,
    saveKeepExif: saveKeepExif,
    loadJsonList: loadJsonList,
    saveJson: saveJson,
    stackKey: "filterStack",
    stackLegacy: LEGACY.filterStack,
    templatesKey: "stackTemplates",
    templatesLegacy: LEGACY.stackTemplates,
  };
}
