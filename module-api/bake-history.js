/**
 * Bake recipes on the source photo (api.develop photo data).
 * Each Apply that lands in the catalogue appends an entry so you can
 * load the same stack/settings again and bake a new result beside it.
 */

const HISTORY_KEY = "gmic-studio.bake-history";
const HISTORY_VERSION = 1;
const HISTORY_MAX = 40;

function cloneJson(value) {
  try {
    return JSON.parse(JSON.stringify(value == null ? null : value));
  } catch (e) {
    return null;
  }
}

function newBakeId() {
  return "b" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
}

function encodeHistory(doc) {
  return new TextEncoder().encode(JSON.stringify(doc));
}

function decodeHistory(raw) {
  if (raw == null) return emptyHistory();
  try {
    var text =
      typeof raw === "string"
        ? raw
        : raw instanceof ArrayBuffer
          ? new TextDecoder().decode(new Uint8Array(raw))
          : ArrayBuffer.isView(raw)
            ? new TextDecoder().decode(raw)
            : "";
    if (!text) return emptyHistory();
    var parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") return emptyHistory();
    var entries = Array.isArray(parsed.entries) ? parsed.entries.map(normalizeEntry).filter(Boolean) : [];
    return { version: HISTORY_VERSION, entries: entries };
  } catch (e) {
    return emptyHistory();
  }
}

function emptyHistory() {
  return { version: HISTORY_VERSION, entries: [] };
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  var stack = Array.isArray(raw.filterStack) ? cloneJson(raw.filterStack) || [] : [];
  var single = raw.single && typeof raw.single === "object" ? cloneJson(raw.single) : null;
  if (!stack.length && !single) return null;
  var resultIds = Array.isArray(raw.resultIds)
    ? raw.resultIds.map(function (id) { return id != null ? String(id) : ""; }).filter(Boolean)
    : [];
  return {
    id: raw.id ? String(raw.id) : newBakeId(),
    at: typeof raw.at === "number" && Number.isFinite(raw.at) ? raw.at : Date.now(),
    label: raw.label ? String(raw.label) : "G'MIC bake",
    resultIds: resultIds,
    filterStack: stack,
    single: single,
    outputFormat: raw.outputFormat != null ? String(raw.outputFormat) : "",
    applyMaxEdge: typeof raw.applyMaxEdge === "number" ? raw.applyMaxEdge : null,
  };
}

function formatWhen(at) {
  try {
    return new Date(at).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (e) {
    return "";
  }
}

export function createBakeHistory(api) {
  function canStore() {
    return !!(api.develop && typeof api.develop.getPhotoData === "function" && typeof api.develop.putPhotoData === "function");
  }

  async function load(photoId) {
    var id = photoId != null ? String(photoId) : "";
    if (!id || !canStore()) return emptyHistory();
    try {
      var raw = await api.develop.getPhotoData(HISTORY_KEY, id);
      return decodeHistory(raw);
    } catch (e) {
      console.warn("[gmic-studio-api] bake history read failed", e);
      return emptyHistory();
    }
  }

  async function save(photoId, doc) {
    var id = photoId != null ? String(photoId) : "";
    if (!id || !canStore()) return false;
    var next = {
      version: HISTORY_VERSION,
      entries: (doc && Array.isArray(doc.entries) ? doc.entries : []).map(normalizeEntry).filter(Boolean).slice(0, HISTORY_MAX),
    };
    try {
      api.develop.putPhotoData(HISTORY_KEY, encodeHistory(next), id);
      return true;
    } catch (e) {
      console.warn("[gmic-studio-api] bake history write failed", e);
      return false;
    }
  }

  /**
   * Snapshot for a successful Apply on one source photo.
   * @param {{ filterStack?: array, single?: object|null, label?: string, resultIds?: string[], outputFormat?: string, applyMaxEdge?: number|null }} recipe
   */
  async function record(photoId, recipe) {
    var id = photoId != null ? String(photoId) : "";
    if (!id || !recipe) return null;
    var entry = normalizeEntry({
      id: newBakeId(),
      at: Date.now(),
      label: recipe.label,
      resultIds: recipe.resultIds,
      filterStack: recipe.filterStack,
      single: recipe.single,
      outputFormat: recipe.outputFormat,
      applyMaxEdge: recipe.applyMaxEdge,
    });
    if (!entry) return null;
    var doc = await load(id);
    doc.entries = [entry].concat(doc.entries.filter(function (e) { return e.id !== entry.id; })).slice(0, HISTORY_MAX);
    var ok = await save(id, doc);
    if (ok) console.log("[gmic-studio-api] bake history +1 on", id.slice(0, 8) + "… ·", entry.label);
    return ok ? entry : null;
  }

  async function remove(photoId, entryId) {
    var id = photoId != null ? String(photoId) : "";
    var want = entryId != null ? String(entryId) : "";
    if (!id || !want) return false;
    var doc = await load(id);
    var before = doc.entries.length;
    doc.entries = doc.entries.filter(function (e) { return e.id !== want; });
    if (doc.entries.length === before) return false;
    return save(id, doc);
  }

  return {
    key: HISTORY_KEY,
    canStore: canStore,
    load: load,
    record: record,
    remove: remove,
    formatWhen: formatWhen,
    empty: emptyHistory,
  };
}
