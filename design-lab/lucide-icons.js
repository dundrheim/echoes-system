/* ==========================================================================
   ECHOES DESIGN LAB — Registro Centralizado de Ícones Oficiais Lucide (ISC)
   Gerado diretamente dos SVGs locais em design-lab/assets/icons/lucide/
   Zero CDN / zero redesenho manual · currentColor + outline original
   ========================================================================== */

window.ECHOES_LUCIDE = (function () {
  "use strict";

  const SVG_PATHS = {
  "hammer": "<path d=\"m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9\" /> <path d=\"m18 15 4-4\" /> <path d=\"m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5\" />",
  "swords": "<path d=\"m13 19 6-6\" /> <path d=\"M14.5 17.5 3.586 6.586A2 2 0 0 1 3 5.172V3h2.172a2 2 0 0 1 1.414.586L17.5 14.5\" /> <path d=\"m14.828 6.172 2.586-2.586A2 2 0 0 1 18.828 3H21v2.172a2 2 0 0 1-.586 1.414l-2.586 2.586\" /> <path d=\"m16 16 4 4\" /> <path d=\"m19 21 2-2\" /> <path d=\"m5 14 4 4\" /> <path d=\"m5 21-2-2\" /> <path d=\"M7.5 16.5 4 20\" />",
  "arrow-up-right": "<path d=\"M7 7h10v10\" /> <path d=\"M7 17 17 7\" />",
  "crosshair": "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <line x1=\"22\" x2=\"18\" y1=\"12\" y2=\"12\" /> <line x1=\"6\" x2=\"2\" y1=\"12\" y2=\"12\" /> <line x1=\"12\" x2=\"12\" y1=\"6\" y2=\"2\" /> <line x1=\"12\" x2=\"12\" y1=\"22\" y2=\"18\" />",
  "flame": "<path d=\"M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4\" />",
  "snowflake": "<path d=\"m10 20-1.25-2.5L6 18\" /> <path d=\"M10 4 8.75 6.5 6 6\" /> <path d=\"m14 20 1.25-2.5L18 18\" /> <path d=\"m14 4 1.25 2.5L18 6\" /> <path d=\"m17 21-3-6h-4\" /> <path d=\"m17 3-3 6 1.5 3\" /> <path d=\"M2 12h6.5L10 9\" /> <path d=\"m20 10-1.5 2 1.5 2\" /> <path d=\"M22 12h-6.5L14 15\" /> <path d=\"m4 10 1.5 2L4 14\" /> <path d=\"m7 21 3-6-1.5-3\" /> <path d=\"m7 3 3 6h4\" />",
  "zap": "<path d=\"M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z\" />",
  "flask-conical": "<path d=\"M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2\" /> <path d=\"M6.453 15h11.094\" /> <path d=\"M8.5 2h7\" />",
  "skull": "<path d=\"m12.5 17-.5-1-.5 1z\" /> <path d=\"M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z\" /> <circle cx=\"15\" cy=\"12\" r=\"1\" /> <circle cx=\"9\" cy=\"12\" r=\"1\" />",
  "audio-lines": "<path d=\"M2 10v3\" /> <path d=\"M6 6v11\" /> <path d=\"M10 3v18\" /> <path d=\"M14 8v7\" /> <path d=\"M18 5v13\" /> <path d=\"M22 10v3\" />",
  "brain": "<path d=\"M12 18V5\" /> <path d=\"M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4\" /> <path d=\"M17.707 6.294A3 3 0 1 0 12 5a3 3 0 1 0-5.707 1.294\" /> <path d=\"M17.996 5.125a4 4 0 0 1 2.526 5.77\" /> <path d=\"M18 18a4 4 0 0 0 2-7.465\" /> <path d=\"M19.967 17.482a4 4 0 1 1-7.967.517 4 4 0 1 1-7.967-.517\" /> <path d=\"M6 18a4 4 0 0 1-2-7.465\" /> <path d=\"M6.004 5.125a4 4 0 0 0-2.526 5.77\" />",
  "ghost": "<path d=\"M15 10v1\" /> <path d=\"M7.528 20.472a1.6 1.6 0 0 1 2.277 0l1.057 1.056a1.6 1.6 0 0 0 2.276 0l1.057-1.056a1.6 1.6 0 0 1 2.277 0l1.114 1.114a1.4 1.4 0 0 0 2.414-1V10a8 8 0 0 0-16 0v10.586a1.4 1.4 0 0 0 2.414 1z\" /> <path d=\"M9 10v1\" />",
  "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\" /> <path d=\"M12 2v2\" /> <path d=\"M12 20v2\" /> <path d=\"m4.93 4.93 1.41 1.41\" /> <path d=\"m17.66 17.66 1.41 1.41\" /> <path d=\"M2 12h2\" /> <path d=\"M20 12h2\" /> <path d=\"m6.34 17.66-1.41 1.41\" /> <path d=\"m19.07 4.93-1.41 1.41\" />",
  "bone": "<path d=\"M17 10c.7-.7 1.69 0 2.5 0a2.5 2.5 0 1 0 0-5 .5.5 0 0 1-.5-.5 2.5 2.5 0 1 0-5 0c0 .81.7 1.8 0 2.5l-7 7c-.7.7-1.69 0-2.5 0a2.5 2.5 0 0 0 0 5c.28 0 .5.22.5.5a2.5 2.5 0 1 0 5 0c0-.81-.7-1.8 0-2.5Z\" />",
  "radiation": "<path d=\"M12 12h.01\" /> <path d=\"M14 15.464a4 4 0 0 1-4 0l-2.472 4.282a1 1 0 0 0 .465 1.416 10 10 0 0 0 8.014 0 1 1 0 0 0 .465-1.416z\" /> <path d=\"M16 12a4 4 0 0 0-2-3.464l2.472-4.282a1 1 0 0 1 1.46-.305 10 10 0 0 1 4.006 6.94A1 1 0 0 1 21 12z\" /> <path d=\"M8 12a4 4 0 0 1 2-3.464L7.528 4.254a1 1 0 0 0-1.46-.305 10 10 0 0 0-4.006 6.94A1 1 0 0 0 3 12z\" />",
  "shield-check": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" /> <path d=\"m9 12 2 2 4-4\" />",
  "shield-off": "<path d=\"m2 2 20 20\" /> <path d=\"M5 5a1 1 0 0 0-1 1v7c0 5 3.5 7.5 7.67 8.94a1 1 0 0 0 .67.01c2.35-.82 4.48-1.97 5.9-3.71\" /> <path d=\"M9.309 3.652A12.3 12.3 0 0 0 11.24 2.28a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1v7a10 10 0 0 1-.08 1.264\" />",
  "shield": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" />",
  "refresh-cw": "<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\" /> <path d=\"M21 3v5h-5\" /> <path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\" /> <path d=\"M8 16H3v5\" />",
  "shield-plus": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" /> <path d=\"M9 12h6\" /> <path d=\"M12 9v6\" />",
  "shield-alert": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" /> <path d=\"M12 8v4\" /> <path d=\"M12 16h.01\" />",
  "heart-pulse": "<path d=\"M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5\" /> <path d=\"M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27\" />",
  "activity": "<path d=\"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2\" />",
  "brain-circuit": "<path d=\"M12 13h4\" /> <path d=\"M12 18h6a2 2 0 0 1 2 2v1\" /> <path d=\"M12 8h8\" /> <path d=\"M12 9a4.17 4.17 0 0 1-3 4\" /> <path d=\"M16 8V5a2 2 0 0 1 2-2\" /> <path d=\"M6 18a4 4 0 0 1-2-7.465\" /> <path d=\"M6.004 5.125a4 4 0 0 0-2.526 5.77\" /> <path d=\"M6.294 6.294A3 3 0 1 1 12 5v13a4 4 0 1 1-7.967-.518\" /> <circle cx=\"16\" cy=\"13\" r=\".5\" fill=\"currentColor\" /> <circle cx=\"18\" cy=\"3\" r=\".5\" fill=\"currentColor\" /> <circle cx=\"20\" cy=\"21\" r=\".5\" fill=\"currentColor\" /> <circle cx=\"20\" cy=\"8\" r=\".5\" fill=\"currentColor\" />",
  "bandage": "<path d=\"M10 10.01h.01\" /> <path d=\"M10 14.01h.01\" /> <path d=\"M14 10.01h.01\" /> <path d=\"M14 14.01h.01\" /> <path d=\"M18 6v12\" /> <path d=\"M6 6v12\" /> <rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"2\" />"
};

  const DAMAGE_TYPES = Object.freeze([
  {
    "code": "CT",
    "label": "Contundente",
    "icon": "hammer",
    "color": "#C1B6A5"
  },
  {
    "code": "CO",
    "label": "Cortante",
    "icon": "swords",
    "color": "#B2C2D1"
  },
  {
    "code": "PE",
    "label": "Perfurante",
    "icon": "arrow-up-right",
    "color": "#C4C8D0"
  },
  {
    "code": "BA",
    "label": "Balístico",
    "icon": "crosshair",
    "color": "#D7B57B"
  },
  {
    "code": "IG",
    "label": "Ígneo",
    "icon": "flame",
    "color": "#ED9562"
  },
  {
    "code": "CR",
    "label": "Criogênico",
    "icon": "snowflake",
    "color": "#87C6EF"
  },
  {
    "code": "EL",
    "label": "Elétrico",
    "icon": "zap",
    "color": "#E7CF71"
  },
  {
    "code": "AC",
    "label": "Corrosivo",
    "icon": "flask-conical",
    "color": "#B6CE7E"
  },
  {
    "code": "TO",
    "label": "Tóxico",
    "icon": "skull",
    "color": "#9EBC74"
  },
  {
    "code": "SO",
    "label": "Sônico",
    "icon": "audio-lines",
    "color": "#72BDBF"
  },
  {
    "code": "PS",
    "label": "Psíquico",
    "icon": "brain",
    "color": "#BD93DF"
  },
  {
    "code": "ES",
    "label": "Espiritual",
    "icon": "ghost",
    "color": "#A3B7EF"
  },
  {
    "code": "RA",
    "label": "Radiante",
    "icon": "sun",
    "color": "#EBD79B"
  },
  {
    "code": "NE",
    "label": "Necrótico",
    "icon": "bone",
    "color": "#AF87B9"
  },
  {
    "code": "EC",
    "label": "Radiação Eco",
    "icon": "radiation",
    "color": "#E77986"
  }
]);
  const DAMAGE_TYPE_BY_CODE = Object.freeze(
    Object.fromEntries(DAMAGE_TYPES.map((dt) => [dt.code, dt]))
  );

  const ELEMENT_ICONS = Object.freeze({
  "guardHigh": "shield-check",
  "guardOpen": "shield-off",
  "guardUnbreakable": "shield",
  "protections": "shield-plus",
  "vulnerabilities": "shield-alert",
  "immunities": "shield-check",
  "vitality": "heart-pulse",
  "lucidity": "brain",
  "health": "activity",
  "sequelaPhysical": "bone",
  "sequelaMental": "brain-circuit",
  "scars": "bandage",
  "reload": "refresh-cw"
});

  function escapeAttr(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function renderIcon(name, { size = 14, className = "", color = null, title = "", strokeWidth = 2 } = {}) {
    const paths = SVG_PATHS[name];
    if (!paths) return "";
    const cls = ["ec-lucide", className].filter(Boolean).join(" ");
    const style = color ? ` style="color:${escapeAttr(color)}"` : "";
    const titleAttr = title ? ` aria-label="${escapeAttr(title)}"` : ` aria-hidden="true"`;
    const titleTag = title ? `<title>${escapeAttr(title)}</title>` : "";
    return `<svg class="${escapeAttr(cls)}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${style}${titleAttr}>${titleTag}${paths}</svg>`;
  }

  function renderDamageIcon(code, opts = {}) {
    const dt = DAMAGE_TYPE_BY_CODE[code];
    if (!dt) return "";
    return renderIcon(dt.icon, {
      size: opts.size ?? 13,
      className: ["ec-dmg-icon", opts.className].filter(Boolean).join(" "),
      color: opts.color ?? dt.color,
      title: opts.title ?? `${dt.label} (${dt.code})`
    });
  }

  function renderElementIcon(elementKey, opts = {}) {
    const iconName = ELEMENT_ICONS[elementKey];
    if (!iconName) return "";
    return renderIcon(iconName, opts);
  }

  return {
    SVG_PATHS,
    DAMAGE_TYPES,
    DAMAGE_TYPE_BY_CODE,
    ELEMENT_ICONS,
    renderIcon,
    renderDamageIcon,
    renderElementIcon
  };
})();
