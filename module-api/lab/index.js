/**
 * Experiment Lab public API for G'MIC Studio.
 */

export { CONTRACT_VERSION, DEFAULT_LIMITS, resolveLimits, resolveCatalogueFilter } from "./contract.js";
export { ADAPTERS, listAdapters, getAdapter, adapterForFilter, bindAdapter } from "./registry.js";
export {
  expandVaryValues,
  buildGridJobs,
  buildRandomJobs,
  estimateGridCount,
} from "./engine.js";
export { poincareDiskAdapter } from "./adapters/poincare-disk.js";
export { stereographicAdapter } from "./adapters/stereographic.js";
