/**
 * Poincaré Disk adapter — wraps catalogue filter `fx_poincare_disk`.
 * Does not reimplement the filter; only describes what the Experiment Lab may vary.
 */

/** @type {import('../contract.js').FilterAdapter} */
export const poincareDiskAdapter = {
  id: "poincare-disk",
  name: "Poincaré Disk",
  command: "fx_poincare_disk",
  catalogueId: "Deformations/Poincaré Disk",
  matchNames: ["poincaré disk", "poincare disk"],
  description:
    "Maps the image onto a Poincaré disk (hyperbolic geometry). " +
    "Explore p/q tiling, size, iterations, angles and zoom without rewriting the filter.",

  // Sensible experiment defaults: keep Image filling so the photo stays visible.
  fixed: {
    filling_10: 1, // Image
    antialiasing_8: true,
  },

  vary: [
    {
      key: "p_value_2",
      enabled: true,
      mode: "grid",
      // Tight default set → ~32 hyperbolic combos with q×tiling (under maxCombos).
      values: [4, 5, 6, 7],
    },
    {
      key: "q_value_3",
      enabled: true,
      mode: "grid",
      values: [4, 5, 6, 8],
    },
    {
      key: "size_4",
      enabled: false,
      mode: "grid",
      values: [60, 100, 140],
    },
    {
      key: "iterations_5",
      enabled: false,
      mode: "grid",
      // Keep preview snappy when enabled; full apply can raise this later.
      values: [8, 16, 24],
    },
    {
      key: "angle_deg_6",
      enabled: false,
      mode: "grid",
      values: [-30, 0, 30],
    },
    {
      key: "tiling_7",
      enabled: true,
      mode: "grid",
      values: [0, 1], // Triangular / Polygonal
    },
    {
      key: "zoom_12",
      enabled: false,
      mode: "grid",
      values: [-2, 0, 2],
    },
    {
      key: "angle_deg_13",
      enabled: false,
      mode: "grid",
      values: [0, 45, 90],
    },
    {
      key: "outline_px_14",
      enabled: false,
      mode: "fixed",
    },
    {
      key: "shift_11",
      enabled: false,
      mode: "fixed",
    },
  ],

  limits: {
    maxCombos: 36,
    maxRandom: 18,
    previewMaxEdge: 512,
    applyMaxEdge: 0,
    previewBitDepth: 8,
    applyBitDepth: 16,
  },

  validate: function (values) {
    var p = Number(values && values.p_value_2);
    var q = Number(values && values.q_value_3);
    if (!Number.isFinite(p) || !Number.isFinite(q)) return "P and Q must be numbers";
    // Hyperbolic tiling needs (p-2)*(q-2) > 4 for the classic Poincaré disk look.
    if ((p - 2) * (q - 2) <= 4) {
      return "P/Q combo is not hyperbolic ((p-2)×(q-2) must be > 4). Try e.g. 5/4, 5/5, 6/4…";
    }
    return null;
  },
};

export default poincareDiskAdapter;
