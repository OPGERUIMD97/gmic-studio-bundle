/**
 * Experiment Lab — adapter contract (v1)
 *
 * One reusable engine + thin per-filter adapters.
 * Adapters never run G'MIC themselves; they describe parameters and limits.
 * The engine builds validated value maps; Studio/bridge call known commands only.
 */

/** @typedef {'int'|'float'|'bool'|'choice'|'color'|'point'|'text'|'note'|'separator'|'hidden'|'unsupported'} ParamType */

/**
 * @typedef {object} CatalogueParam
 * @property {string} key
 * @property {ParamType} type
 * @property {string} [label]
 * @property {*} [default]
 * @property {number} [min]
 * @property {number} [max]
 * @property {number} [step]
 * @property {string[]} [choices]
 * @property {number} [arity]
 */

/**
 * @typedef {object} VarySpec
 * How one parameter may be explored by the engine.
 * @property {string} key                 catalogue param key
 * @property {boolean} [enabled=true]     included in Lab UI by default
 * @property {number} [min]               override catalogue min
 * @property {number} [max]               override catalogue max
 * @property {number} [step]              override step for grid sweeps
 * @property {'grid'|'random'|'fixed'} [mode='grid']
 * @property {number[]} [values]          explicit list (grid); skips min/max/step
 * @property {number} [weight=1]          random sampling weight
 */

/**
 * @typedef {object} AdapterLimits
 * @property {number} [maxCombos=48]       hard cap on cartesian products
 * @property {number} [maxRandom=24]       cap on random batches
 * @property {number} [previewMaxEdge=512]
 * @property {number} [applyMaxEdge=0]     0 = full
 * @property {number} [previewBitDepth=8]
 * @property {number} [applyBitDepth=16]
 * @property {boolean} [keepAll=false]
 */

/**
 * @typedef {object} FilterAdapter
 * @property {string} id                  stable id, e.g. "poincare-disk"
 * @property {string} name                display name
 * @property {string} command             G'MIC command (must exist in catalogue)
 * @property {string} [catalogueId]       optional exact catalogue filter id
 * @property {string[]} [matchNames]      fallback name matchers (case-insensitive)
 * @property {string} [description]
 * @property {VarySpec[]} vary            parameters the Lab may explore
 * @property {Record<string, *>} [fixed]  keys forced for every run (on top of defaults)
 * @property {AdapterLimits} [limits]
 * @property {(values: Record<string,*>, ctx: {filter: object}) => string|null} [validate]
 *   return error message or null
 * @property {(catalogueFilter: object) => object} [enrichFilter]
 *   optional: nicer labels / hide notes — must keep arity order intact
 */

export const CONTRACT_VERSION = 1;

export const DEFAULT_LIMITS = {
  maxCombos: 48,
  maxRandom: 24,
  previewMaxEdge: 512,
  applyMaxEdge: 0,
  previewBitDepth: 8,
  applyBitDepth: 16,
  keepAll: false,
};

/**
 * Merge adapter limits with defaults.
 * @param {AdapterLimits} [limits]
 */
export function resolveLimits(limits) {
  return Object.assign({}, DEFAULT_LIMITS, limits || {});
}

/**
 * Find the catalogue filter this adapter targets.
 * @param {FilterAdapter} adapter
 * @param {object[]} filters
 */
export function resolveCatalogueFilter(adapter, filters) {
  var list = Array.isArray(filters) ? filters : [];
  if (adapter.catalogueId) {
    var byId = list.find(function (f) { return f && f.id === adapter.catalogueId; });
    if (byId) return byId;
  }
  var byCmd = list.find(function (f) { return f && f.command === adapter.command && !f.unsupported; });
  if (byCmd) return byCmd;
  var names = (adapter.matchNames || [adapter.name || ""]).map(function (n) {
    return String(n).toLowerCase();
  });
  return (
    list.find(function (f) {
      if (!f || f.unsupported) return false;
      if (f.command !== adapter.command) return false;
      var nm = String(f.name || "").toLowerCase();
      return names.some(function (n) { return n && nm.indexOf(n) >= 0; });
    }) ||
    byCmd ||
    null
  );
}

/**
 * Catalogue defaults → plain values object (arity > 0 only).
 * @param {object} filter
 */
export function catalogueDefaults(filter) {
  var out = {};
  (filter && filter.params ? filter.params : []).forEach(function (p) {
    if (!p || !(p.arity > 0)) return;
    out[p.key] = p.default;
  });
  return out;
}

/**
 * Apply adapter.fixed over base values.
 * @param {FilterAdapter} adapter
 * @param {Record<string,*>} values
 */
export function applyFixed(adapter, values) {
  return Object.assign({}, values || {}, (adapter && adapter.fixed) || {});
}

/**
 * Param meta for a vary key from the catalogue filter.
 * @param {object} filter
 * @param {string} key
 */
export function paramOf(filter, key) {
  return ((filter && filter.params) || []).find(function (p) { return p.key === key; }) || null;
}

/**
 * Effective numeric range for a VarySpec.
 * @param {VarySpec} spec
 * @param {CatalogueParam} param
 */
export function effectiveRange(spec, param) {
  var min = spec.min != null ? Number(spec.min) : param && param.min != null ? Number(param.min) : null;
  var max = spec.max != null ? Number(spec.max) : param && param.max != null ? Number(param.max) : null;
  var step =
    spec.step != null
      ? Number(spec.step)
      : param && param.step != null
        ? Number(param.step)
        : param && param.type === "int"
          ? 1
          : 0.5;
  return { min: min, max: max, step: step };
}
