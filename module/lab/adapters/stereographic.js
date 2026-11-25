/**
 * Stereographic Projection adapter — wraps catalogue filter `fx_project_stereographic`.
 * Natural companion to Poincaré Disk: circular conformal projection (little-planet / inverse).
 * Does not reimplement the filter; only describes what the Experiment Lab may vary.
 */

/** @type {import('../contract.js').FilterAdapter} */
export const stereographicAdapter = {
  id: "stereographic",
  name: "Stereographic Projection",
  command: "fx_project_stereographic",
  catalogueId: "Deformations/Stereographic Projection",
  matchNames: ["stereographic projection", "stereographic"],
  description:
    "Direct / inverse stereographic projection (little-planet style). " +
    "Explore transform direction, dilation and mirrors beside Poincaré Disk.",

  fixed: {
    // Keep center / radius-angle at catalogue defaults unless the user moves them in Studio.
    left_right_blur_6: 0,
    boundary_9: 3, // Mirror — usually cleanest for photo tiles
  },

  vary: [
    {
      key: "transform_2",
      enabled: true,
      mode: "grid",
      values: [0, 1], // Direct / Inverse
    },
    {
      key: "dilation_7",
      enabled: true,
      mode: "grid",
      values: [-1, 0, 1],
    },
    {
      key: "mirror_8",
      enabled: true,
      mode: "grid",
      values: [0, 1, 3], // None / X-Axis / XY-Axis
    },
    {
      key: "horizon_leveling_deg_5",
      enabled: false,
      mode: "grid",
      values: [-5, 0, 5],
    },
    {
      key: "left_right_blur_6",
      enabled: false,
      mode: "grid",
      values: [0, 4, 10],
    },
    {
      key: "boundary_9",
      enabled: false,
      mode: "grid",
      values: [0, 2, 3], // Transparent / Periodic / Mirror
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
};

export default stereographicAdapter;
