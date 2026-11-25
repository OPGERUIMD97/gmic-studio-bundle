/**
 * Adapter registry — add new filters here without touching the engine.
 */

import { resolveCatalogueFilter } from "./contract.js";
import { poincareDiskAdapter } from "./adapters/poincare-disk.js";
import { stereographicAdapter } from "./adapters/stereographic.js";

/** @type {import('./contract.js').FilterAdapter[]} */
export const ADAPTERS = [poincareDiskAdapter, stereographicAdapter];

export function listAdapters() {
  return ADAPTERS.slice();
}

export function getAdapter(id) {
  return ADAPTERS.find(function (a) { return a.id === id; }) || null;
}

/**
 * Find an adapter for a catalogue filter (by command / id / name).
 * @param {object} filter
 */
export function adapterForFilter(filter) {
  if (!filter) return null;
  return (
    ADAPTERS.find(function (a) {
      if (a.command && filter.command && a.command === filter.command) return true;
      if (a.catalogueId && filter.id === a.catalogueId) return true;
      return false;
    }) || null
  );
}

/**
 * Bind adapter → live catalogue filter.
 * @param {string} adapterId
 * @param {object[]} filters
 */
export function bindAdapter(adapterId, filters) {
  var adapter = getAdapter(adapterId);
  if (!adapter) return null;
  var filter = resolveCatalogueFilter(adapter, filters);
  if (!filter) return { adapter: adapter, filter: null, error: "Catalogue filter not found for " + adapter.command };
  return { adapter: adapter, filter: filter, error: null };
}
