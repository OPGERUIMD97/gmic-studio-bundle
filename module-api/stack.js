/**
 * Filter stack and named templates. Same steps as before: at most 8,
 * the built-in Folds and Frame template is refreshed on load, and the
 * active stack is never overwritten by that refresh.
 */

const STACK_MAX_STEPS = 8;
const BUILTIN_4FOLD_ID = "builtin_4_vouwen_sym";
const BUILTIN_FRAME_BLUR_ID = "builtin_frame_blur";

function newStackSlotId() {
  return "s" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
}

function cloneValues(values) {
  try {
    return JSON.parse(JSON.stringify(values || {}));
  } catch (e) {
    return Object.assign({}, values || {});
  }
}

function normalizeStackStep(raw) {
  if (!raw || typeof raw !== "object") return null;
  var filterId = raw.filterId != null ? String(raw.filterId) : "";
  var command = raw.command != null ? String(raw.command) : "";
  if (!filterId && !command) return null;
  return {
    slotId: raw.slotId ? String(raw.slotId) : newStackSlotId(),
    filterId: filterId,
    command: command,
    name: raw.name ? String(raw.name) : command || filterId || "Filter",
    values: cloneValues(raw.values),
    enabled: raw.enabled !== false,
  };
}

function pageCurlCornerStep(corner, x, y, radius) {
  return normalizeStackStep({
    filterId: "Deformations/Page Curl",
    command: "fx_page_curl",
    name: "Page Curl",
    values: {
      corner_2: corner,
      fold_corner_position_3: Number(x).toFixed(2) + "," + Number(y).toFixed(2),
      curl_radius_4: radius,
      back_side_6: 0,
      swap_layers_7: false,
      back_side_tint_color_opacity_8: "246,241,229,89",
      shading_10: 100,
      shadow_opacity_11: 60,
      shadow_softness_12: 60,
      light_azimuth_deg_13: 30,
      light_elevation_deg_14: 50,
      background_color_16: "255,255,255,0",
    },
    enabled: true,
  });
}

function builtinFourFoldStack(inset, radius) {
  var d = inset == null ? 30 : Number(inset);
  var r = radius == null ? 18 : Number(radius);
  if (!(d > 0) || d >= 50) d = 30;
  if (!(r > 0)) r = 18;
  var x2 = 100 - d;
  var y2 = 100 - d;
  return [
    pageCurlCornerStep(0, d, d, r),
    pageCurlCornerStep(1, x2, d, r),
    pageCurlCornerStep(2, d, y2, r),
    pageCurlCornerStep(3, x2, y2, r),
  ].filter(Boolean);
}

function frameBlurStep() {
  return normalizeStackStep({
    filterId: "Frames/Frame [Blur]",
    command: "fx_frame_blur",
    name: "Frame [Blur]",
    values: {
      horizontal_size_2: 30,
      vertical_size_3: 30,
      crop_5: 0,
      blur_6: 5,
      roundness_7: 0,
      apply_color_balance_8: false,
      balance_color_9: "128,128,128",
      normalization_10: 0,
      outline_size_12: 5,
      outline_color_13: "255,255,255",
      x_shadow_14: 2,
      y_shadow_15: 2,
      shadow_smoothness_16: 1,
      shadow_contrast_17: 0,
      x_centering_18: 0.5,
      y_centering_19: 0.5,
      angle_20: 0,
    },
    enabled: true,
  });
}

function upsertBuiltinTemplate(templates, id, name, steps) {
  var idx = templates.findIndex(function (t) {
    return t && (t.id === id || String(t.name || "") === name);
  });
  var entry = {
    id: id,
    name: name,
    savedAt: Date.now(),
    steps: steps.map(function (s) {
      return normalizeStackStep(Object.assign({}, s, { slotId: newStackSlotId() }));
    }),
  };
  if (idx >= 0) templates[idx] = entry;
  else templates.unshift(entry);
}

export function createStack(persist) {
  function readTemplates() {
    return persist.loadJsonList(persist.templatesKey, persist.templatesLegacy) || [];
  }

  function ensureBuiltinFourFold() {
    var steps = builtinFourFoldStack(30, 18);
    try {
      var templates = readTemplates().filter(function (t) {
        return t && t.id !== BUILTIN_4FOLD_ID && String(t.name || "") !== "4 vouwen (sym)";
      });
      upsertBuiltinTemplate(
        templates,
        BUILTIN_FRAME_BLUR_ID,
        "Folds and Frame",
        steps.concat([frameBlurStep()])
      );
      persist.saveJson(persist.templatesKey, persist.templatesLegacy, templates);
    } catch (e) { /* ignore */ }
  }

  function loadFilterStack() {
    ensureBuiltinFourFold();
    var parsed = persist.loadJsonList(persist.stackKey, persist.stackLegacy);
    if (!parsed) return [];
    return parsed.map(normalizeStackStep).filter(Boolean).slice(0, STACK_MAX_STEPS);
  }

  function saveFilterStack(steps) {
    var list = (Array.isArray(steps) ? steps : [])
      .map(normalizeStackStep)
      .filter(Boolean)
      .slice(0, STACK_MAX_STEPS);
    persist.saveJson(persist.stackKey, persist.stackLegacy, list);
  }

  function loadStackTemplates() {
    ensureBuiltinFourFold();
    var parsed = readTemplates();
    return parsed
      .map(function (t) {
        if (!t || typeof t !== "object") return null;
        var steps = Array.isArray(t.steps)
          ? t.steps.map(normalizeStackStep).filter(Boolean)
          : [];
        if (!steps.length) return null;
        return {
          id: t.id ? String(t.id) : newStackSlotId(),
          name: t.name ? String(t.name) : "Untitled",
          savedAt: Number(t.savedAt) || Date.now(),
          steps: steps,
        };
      })
      .filter(Boolean);
  }

  function saveStackTemplates(list) {
    persist.saveJson(
      persist.templatesKey,
      persist.templatesLegacy,
      Array.isArray(list) ? list : []
    );
  }

  function resolveStackFilter(step, filters) {
    if (!step) return null;
    var list = Array.isArray(filters) ? filters : [];
    if (step.filterId) {
      var byId = list.find(function (f) { return f && f.id === step.filterId; });
      if (byId) return byId;
    }
    if (step.command) {
      var byCmd = list.find(function (f) { return f && f.command === step.command; });
      if (byCmd) return byCmd;
    }
    return null;
  }

  function enabledStackSteps(steps) {
    return (Array.isArray(steps) ? steps : []).filter(function (s) {
      return s && s.enabled !== false;
    });
  }

  function stackFilterLabel(steps) {
    var en = enabledStackSteps(steps);
    if (!en.length) return "gmic";
    if (en.length === 1) return en[0].name || en[0].command || "gmic";
    return en.map(function (s) { return s.name || s.command || "?"; }).join(" + ");
  }

  return {
    STACK_MAX_STEPS: STACK_MAX_STEPS,
    newStackSlotId: newStackSlotId,
    normalizeStackStep: normalizeStackStep,
    loadFilterStack: loadFilterStack,
    saveFilterStack: saveFilterStack,
    loadStackTemplates: loadStackTemplates,
    saveStackTemplates: saveStackTemplates,
    resolveStackFilter: resolveStackFilter,
    enabledStackSteps: enabledStackSteps,
    stackFilterLabel: stackFilterLabel,
  };
}
