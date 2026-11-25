/**
 * Universal Experiment Engine (v1)
 * Builds validated value maps from an adapter + catalogue filter.
 * Does not call G'MIC — Studio runs each job through the existing bridge.
 */

import {
  applyFixed,
  catalogueDefaults,
  effectiveRange,
  paramOf,
  resolveLimits,
} from "./contract.js";

function clamp(n, lo, hi) {
  var x = Number(n);
  if (!Number.isFinite(x)) return lo;
  if (Number.isFinite(lo) && x < lo) return lo;
  if (Number.isFinite(hi) && x > hi) return hi;
  return x;
}

function coerceValue(param, raw) {
  if (!param) return raw;
  if (param.type === "bool") return !!raw && raw !== 0 && raw !== "0" && raw !== "false";
  if (param.type === "int") return Math.round(Number(raw));
  if (param.type === "float") return Number(raw);
  if (param.type === "choice") return Math.round(Number(raw));
  return raw;
}

/**
 * Expand one VarySpec into a list of values.
 * @param {import('./contract.js').VarySpec} spec
 * @param {object} filter
 */
export function expandVaryValues(spec, filter) {
  if (!spec || spec.enabled === false || spec.mode === "fixed") return null;
  var param = paramOf(filter, spec.key);
  if (!param || !(param.arity > 0)) return null;

  if (Array.isArray(spec.values) && spec.values.length) {
    return spec.values.map(function (v) { return coerceValue(param, v); });
  }

  if (param.type === "bool") return [false, true];
  if (param.type === "choice" && param.choices && param.choices.length) {
    return param.choices.map(function (_c, i) { return i; });
  }

  var range = effectiveRange(spec, param);
  if (!Number.isFinite(range.min) || !Number.isFinite(range.max) || !(range.step > 0)) {
    return [coerceValue(param, param.default)];
  }

  var out = [];
  // Avoid float drift
  var steps = Math.floor((range.max - range.min) / range.step + 1e-9);
  for (var i = 0; i <= steps; i++) {
    var v = range.min + i * range.step;
    if (v > range.max + 1e-9) break;
    out.push(coerceValue(param, param.type === "float" ? Math.round(v * 1000) / 1000 : v));
  }
  if (!out.length) out.push(coerceValue(param, param.default));
  return out;
}

/**
 * Cartesian product of enabled vary axes, capped by limits.maxCombos.
 * Skips combinations that fail adapter.validate.
 *
 * @param {import('./contract.js').FilterAdapter} adapter
 * @param {object} filter catalogue filter
 * @param {object} [opts]
 * @param {string[]} [opts.onlyKeys]  subset of vary keys (user selection)
 * @param {Record<string,*>} [opts.baseValues]  starting values (defaults + UI)
 * @returns {{ jobs: object[], truncated: boolean, skipped: number }}
 */
export function buildGridJobs(adapter, filter, opts) {
  opts = opts || {};
  var limits = resolveLimits(adapter.limits);
  var base = applyFixed(adapter, Object.assign({}, catalogueDefaults(filter), opts.baseValues || {}));
  var only = opts.onlyKeys ? new Set(opts.onlyKeys) : null;

  var axes = [];
  (adapter.vary || []).forEach(function (spec) {
    if (only && !only.has(spec.key)) return;
    if (spec.enabled === false) return;
    var vals = expandVaryValues(spec, filter);
    if (!vals || vals.length < 1) return;
    // Single-value axis is just a fixed override for this run
    axes.push({ key: spec.key, values: vals });
  });

  if (!axes.length) {
    var err0 = adapter.validate ? adapter.validate(base, { filter: filter }) : null;
    return {
      jobs: err0 ? [] : [{ values: base, label: "default" }],
      truncated: false,
      skipped: err0 ? 1 : 0,
    };
  }

  var jobs = [];
  var skipped = 0;
  var truncated = false;

  function walk(i, acc) {
    if (truncated) return;
    if (i >= axes.length) {
      var values = applyFixed(adapter, Object.assign({}, base, acc));
      var err = adapter.validate ? adapter.validate(values, { filter: filter }) : null;
      if (err) {
        skipped++;
        return;
      }
      if (jobs.length >= limits.maxCombos) {
        truncated = true;
        return;
      }
      var label = axes
        .map(function (a) { return a.key.replace(/_\d+$/, "") + "=" + acc[a.key]; })
        .join(" · ");
      jobs.push({ values: values, label: label });
      return;
    }
    var axis = axes[i];
    for (var v = 0; v < axis.values.length; v++) {
      if (truncated) return;
      acc[axis.key] = axis.values[v];
      walk(i + 1, acc);
    }
  }

  walk(0, {});
  return { jobs: jobs, truncated: truncated, skipped: skipped, axes: axes, limits: limits };
}

/**
 * Random samples within enabled vary ranges.
 * @param {import('./contract.js').FilterAdapter} adapter
 * @param {object} filter
 * @param {object} [opts]
 * @param {number} [opts.count]
 * @param {string[]} [opts.onlyKeys]
 * @param {Record<string,*>} [opts.baseValues]
 * @param {() => number} [opts.rng]  Math.random-compatible
 */
export function buildRandomJobs(adapter, filter, opts) {
  opts = opts || {};
  var limits = resolveLimits(adapter.limits);
  var count = Math.max(1, Math.min(limits.maxRandom, Number(opts.count) || limits.maxRandom));
  var rng = typeof opts.rng === "function" ? opts.rng : Math.random;
  var base = applyFixed(adapter, Object.assign({}, catalogueDefaults(filter), opts.baseValues || {}));
  var only = opts.onlyKeys ? new Set(opts.onlyKeys) : null;

  var specs = (adapter.vary || []).filter(function (spec) {
    if (only && !only.has(spec.key)) return false;
    if (spec.enabled === false) return false;
    var vals = expandVaryValues(spec, filter);
    return vals && vals.length > 0;
  });

  var jobs = [];
  var skipped = 0;
  var guard = 0;
  while (jobs.length < count && guard < count * 8) {
    guard++;
    var acc = {};
    specs.forEach(function (spec) {
      var vals = expandVaryValues(spec, filter);
      if (!vals || !vals.length) return;
      acc[spec.key] = vals[Math.floor(rng() * vals.length)];
    });
    var values = applyFixed(adapter, Object.assign({}, base, acc));
    var err = adapter.validate ? adapter.validate(values, { filter: filter }) : null;
    if (err) {
      skipped++;
      continue;
    }
    // De-dupe identical value maps
    var sig = JSON.stringify(values);
    if (jobs.some(function (j) { return j._sig === sig; })) continue;
    jobs.push({
      values: values,
      label: "rand " + (jobs.length + 1),
      _sig: sig,
    });
  }

  jobs.forEach(function (j) { delete j._sig; });
  return { jobs: jobs, truncated: false, skipped: skipped, limits: limits };
}

/**
 * Estimate combo count before building (for UI warnings).
 */
export function estimateGridCount(adapter, filter, onlyKeys) {
  var only = onlyKeys ? new Set(onlyKeys) : null;
  var n = 1;
  var any = false;
  (adapter.vary || []).forEach(function (spec) {
    if (only && !only.has(spec.key)) return;
    if (spec.enabled === false) return;
    var vals = expandVaryValues(spec, filter);
    if (!vals || vals.length < 1) return;
    any = true;
    n *= vals.length;
  });
  return any ? n : 1;
}

export function clampToParam(param, value) {
  if (!param) return value;
  if (param.type === "int" || param.type === "float" || param.type === "choice") {
    var lo = param.min != null ? Number(param.min) : null;
    var hi = param.max != null ? Number(param.max) : null;
    if (param.type === "choice" && param.choices) {
      lo = 0;
      hi = param.choices.length - 1;
    }
    return clamp(value, lo, hi);
  }
  return value;
}
