/**
 * Theme colours and the text sizes that grow with Larger text.
 * Falls back to the same CSS variables on a Safelight that has no tokens yet,
 * so minAppVersion can stay 3.2.6.
 */

export function createTheme(api) {
  const React = api.react;
  const ui = api.ui || {};
  const tokens = ui.tokens || {};

  var T = {
    text: tokens.textPrimary || "var(--color-text-primary)",
    textSecondary: tokens.textSecondary || "var(--color-text-secondary)",
    textMuted: tokens.textMuted || "var(--color-text-muted)",
    surface0: tokens.surface0 || "var(--color-surface-0)",
    surface1: tokens.surface1 || "var(--color-surface-1)",
    surface2: tokens.surface2 || "var(--color-surface-2)",
    surface3: tokens.surface3 || "var(--color-surface-3)",
    border: tokens.border || "var(--color-border)",
    accent: tokens.accent || "var(--color-accent)",
    sliderFill: tokens.sliderFill || "var(--color-slider-fill)",
    danger: tokens.danger || tokens.labelRed || "var(--color-danger, var(--color-label-red))",
    warning: tokens.warning || tokens.labelYellow || "var(--color-warning, var(--color-label-yellow))",
    white: tokens.white || "var(--color-white, #fff)",
    text2xs: tokens.text2xs || "var(--sl-text-2xs, 9px)",
    textXs: tokens.textXs || "var(--sl-text-xs, 10px)",
    textSm: tokens.textSm || "var(--sl-text-sm, 11px)",
    rowSelected: tokens.rowSelected || "color-mix(in srgb, var(--color-accent) 20%, transparent)",
    headingCase: tokens.headingCase || "var(--sl-heading-case, uppercase)",
    headingTracking: tokens.headingTracking || "var(--sl-heading-tracking, 0.04em)",
  };

  var inputStyle = {
    boxSizing: "border-box",
    width: "calc(100% - 16px)",
    margin: 8,
    padding: "6px 10px",
    borderRadius: 6,
    border: "1px solid " + T.border,
    background: T.surface1,
    color: T.text,
    appearance: "none",
    WebkitAppearance: "none",
    outline: "none",
    font: "inherit",
  };

  var rawBtnReset = {
    appearance: "none",
    WebkitAppearance: "none",
    font: "inherit",
    lineHeight: 1.2,
    cursor: "pointer",
  };

  function chipStyle(on) {
    return Object.assign({}, rawBtnReset, {
      fontSize: T.textSm,
      padding: "3px 10px",
      borderRadius: 6,
      border: "1px solid " + (on ? T.sliderFill : T.border),
      background: on ? T.sliderFill : T.surface2,
      color: on ? T.white : T.text,
      fontWeight: on ? 700 : 500,
    });
  }

  function UiButton(props) {
    if (ui.Button) return React.createElement(ui.Button, props);
    var style = Object.assign({}, rawBtnReset, {
      padding: "6px 12px",
      borderRadius: 6,
      border: "1px solid " + T.border,
      background: T.surface2,
      color: T.text,
      fontSize: T.textSm,
    }, props.style || {});
    return React.createElement(
      "button",
      {
        type: "button",
        onClick: props.onClick,
        disabled: props.disabled,
        title: props.title,
        style: style,
      },
      props.children
    );
  }

  function Labeled(label, child, opts) {
    opts = opts || {};
    if (ui.Field && !opts.onClick && !opts.style) {
      return React.createElement(ui.Field, { label: label }, child);
    }
    return React.createElement(
      "div",
      {
        style: Object.assign({
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }, opts.style || {}),
        onClick: opts.onClick,
      },
      React.createElement(
        "label",
        { style: { fontSize: T.textSm, color: T.textSecondary } },
        label
      ),
      child
    );
  }

  function Mark(text, color) {
    if (ui.Badge) return React.createElement(ui.Badge, { color: color }, text);
    return React.createElement(
      "span",
      {
        style: {
          fontSize: T.text2xs,
          fontWeight: 700,
          padding: "1px 5px",
          borderRadius: 3,
          background: color,
          color: T.white,
        },
      },
      text
    );
  }

  return { T: T, inputStyle: inputStyle, chipStyle: chipStyle, UiButton: UiButton, Labeled: Labeled, Mark: Mark, ui: ui };
}
