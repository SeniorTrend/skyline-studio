// @ts-check
// Architectural facade color palettes (separated from domain & rendering logic
// so future night-mode / lighting themes can plug in cleanly).

export const DAYTIME_TONES = Object.freeze([
  // Architectural Daylight Blues
  {
    key: 'ice-blue',
    label: 'Ice Glass',
    fill: '#dceaf4',
    sideShade: '#cadfeb',
    stroke: '#58748f',
    floorLine: 'rgba(40, 66, 94, 0.34)',
    lobbyFill: '#90aec8',
    lobbyLine: '#3d5a76',
    mechFill: '#8aa7c0',
    mechLine: '#37526c',
    mechBarFill: '#476582',
  },
  {
    key: 'curtain-blue',
    label: 'Daylight Glass',
    fill: '#cedde9',
    sideShade: '#bcd0e0',
    stroke: '#526a82',
    floorLine: 'rgba(37, 58, 82, 0.38)',
    lobbyFill: '#839eb8',
    lobbyLine: '#385069',
    mechFill: '#7b90a6',
    mechLine: '#34495e',
    mechBarFill: '#3f5973',
  },
  {
    key: 'sky-curtain',
    label: 'Sky Curtain Blue',
    fill: '#bad4ea',
    sideShade: '#a4c5e2',
    stroke: '#466484',
    floorLine: 'rgba(30, 56, 86, 0.38)',
    lobbyFill: '#7294b8',
    lobbyLine: '#2e4a69',
    mechFill: '#6d8ead',
    mechLine: '#2a4562',
    mechBarFill: '#355678',
  },
  {
    key: 'cerulean',
    label: 'Cerulean Glass',
    fill: '#a4c5e2',
    sideShade: '#8eb4d6',
    stroke: '#3c5b7c',
    floorLine: 'rgba(24, 49, 78, 0.40)',
    lobbyFill: '#6086ac',
    lobbyLine: '#264261',
    mechFill: '#5d81a4',
    mechLine: '#243f5c',
    mechBarFill: '#2c4d6e',
  },
  {
    key: 'steel-blue',
    label: 'Steel Blue',
    fill: '#9eb6cc',
    sideShade: '#8aa4be',
    stroke: '#3f5368',
    floorLine: 'rgba(28, 45, 64, 0.40)',
    lobbyFill: '#617a94',
    lobbyLine: '#2b3e52',
    mechFill: '#5f7790',
    mechLine: '#273a4d',
    mechBarFill: '#31485f',
  },
  {
    key: 'harbor-teal',
    label: 'Harbor Blue-Teal',
    fill: '#b5d1d8',
    sideShade: '#9fc1ca',
    stroke: '#44656e',
    floorLine: 'rgba(28, 58, 66, 0.38)',
    lobbyFill: '#6f96a0',
    lobbyLine: '#2c4c55',
    mechFill: '#6a8f99',
    mechLine: '#294850',
    mechBarFill: '#335862',
  },
  {
    key: 'deep-cobalt',
    label: 'Deep Cobalt Glass',
    fill: '#8baac9',
    sideShade: '#7698ba',
    stroke: '#344f6e',
    floorLine: 'rgba(20, 41, 66, 0.42)',
    lobbyFill: '#517194',
    lobbyLine: '#203752',
    mechFill: '#4e6d8f',
    mechLine: '#1d344d',
    mechBarFill: '#24405e',
  },
  {
    key: 'midnight-blue',
    label: 'Midnight Navy Glass',
    fill: '#536f8f',
    sideShade: '#435d7a',
    stroke: '#23354a',
    floorLine: 'rgba(216, 232, 248, 0.30)',
    lobbyFill: '#354c66',
    lobbyLine: '#182738',
    mechFill: '#30455e',
    mechLine: '#152333',
    mechBarFill: '#1c2f45',
  },
  {
    key: 'prussian-blue',
    label: 'Dark Prussian Glass',
    fill: '#3b516b',
    sideShade: '#2e4157',
    stroke: '#192636',
    floorLine: 'rgba(214, 230, 248, 0.30)',
    lobbyFill: '#27384d',
    lobbyLine: '#121d2b',
    mechFill: '#233347',
    mechLine: '#101a26',
    mechBarFill: '#152232',
  },

  // Architectural Blue-Green Curtain Glass
  {
    key: 'aqua-curtain',
    label: 'Aqua Curtain Glass',
    fill: '#b0d6dc',
    sideShade: '#98c3ca',
    stroke: '#3a626b',
    floorLine: 'rgba(20, 56, 66, 0.36)',
    lobbyFill: '#67949e',
    lobbyLine: '#264952',
    mechFill: '#5d8a94',
    mechLine: '#22414a',
    mechBarFill: '#2c535e',
  },
  {
    key: 'glacier-cyan',
    label: 'Glacier Cyan Glass',
    fill: '#9ac8d1',
    sideShade: '#83b6c0',
    stroke: '#325a63',
    floorLine: 'rgba(18, 52, 62, 0.38)',
    lobbyFill: '#588994',
    lobbyLine: '#1f424a',
    mechFill: '#507f8a',
    mechLine: '#1b3a42',
    mechBarFill: '#244b54',
  },
  {
    key: 'deep-lagoon',
    label: 'Deep Lagoon Teal',
    fill: '#5c949e',
    sideShade: '#4a808a',
    stroke: '#21474f',
    floorLine: 'rgba(220, 242, 248, 0.30)',
    lobbyFill: '#3b6a73',
    lobbyLine: '#16343b',
    mechFill: '#346069',
    mechLine: '#132d33',
    mechBarFill: '#1b3e47',
  },
  {
    key: 'baltic-petrol',
    label: 'Baltic Petrol Glass',
    fill: '#3d6873',
    sideShade: '#305660',
    stroke: '#17323a',
    floorLine: 'rgba(218, 240, 246, 0.30)',
    lobbyFill: '#294b54',
    lobbyLine: '#10242a',
    mechFill: '#24434b',
    mechLine: '#0d1f24',
    mechBarFill: '#142f36',
  },

  // Architectural Green Curtain Glass
  {
    key: 'jade-glass',
    label: 'Jade Curtain Glass',
    fill: '#b7d5cc',
    sideShade: '#a1c4ba',
    stroke: '#42665c',
    floorLine: 'rgba(26, 60, 50, 0.38)',
    lobbyFill: '#70998d',
    lobbyLine: '#2a4d43',
    mechFill: '#6a9186',
    mechLine: '#25453c',
    mechBarFill: '#30574c',
  },
  {
    key: 'sage-glass',
    label: 'Sage Green Glass',
    fill: '#bfd1c2',
    sideShade: '#abc1af',
    stroke: '#49634e',
    floorLine: 'rgba(32, 56, 38, 0.36)',
    lobbyFill: '#79947e',
    lobbyLine: '#304a35',
    mechFill: '#708a75',
    mechLine: '#2b4230',
    mechBarFill: '#39543e',
  },
  {
    key: 'emerald-glass',
    label: 'Deep Viridian Glass',
    fill: '#7fa699',
    sideShade: '#6a9486',
    stroke: '#305247',
    floorLine: 'rgba(18, 44, 36, 0.42)',
    lobbyFill: '#4c7366',
    lobbyLine: '#1e3c32',
    mechFill: '#476c60',
    mechLine: '#1a362d',
    mechBarFill: '#24473b',
  },

  // Architectural Masonry, Concrete & Metallic Neutrals
  {
    key: 'chalk',
    label: 'Bright Travertine',
    fill: '#eef0f2',
    sideShade: '#e0e4e8',
    stroke: '#6d7a88',
    floorLine: 'rgba(56, 70, 88, 0.32)',
    lobbyFill: '#a1b2c2',
    lobbyLine: '#4c5f73',
    mechFill: '#8f9ba8',
    mechLine: '#435161',
    mechBarFill: '#526170',
  },
  {
    key: 'concrete',
    label: 'Architectural Concrete',
    fill: '#dce2e8',
    sideShade: '#cdd5de',
    stroke: '#617082',
    floorLine: 'rgba(46, 61, 80, 0.36)',
    lobbyFill: '#95a8bc',
    lobbyLine: '#42556b',
    mechFill: '#8694a4',
    mechLine: '#3b4a5a',
    mechBarFill: '#495a6c',
  },
  {
    key: 'limestone',
    label: 'Warm Limestone',
    fill: '#e6e2d8',
    sideShade: '#d9d3c7',
    stroke: '#6c7785',
    floorLine: 'rgba(54, 68, 86, 0.34)',
    lobbyFill: '#9fb0c2',
    lobbyLine: '#4a5c70',
    mechFill: '#8d99a6',
    mechLine: '#404e5e',
    mechBarFill: '#545e69',
  },
  {
    key: 'sandstone',
    label: 'Pale Sandstone',
    fill: '#eae1d3',
    sideShade: '#ded2c0',
    stroke: '#756e64',
    floorLine: 'rgba(78, 69, 58, 0.34)',
    lobbyFill: '#a7a59d',
    lobbyLine: '#57524b',
    mechFill: '#989187',
    mechLine: '#4c463f',
    mechBarFill: '#5f584f',
  },
  {
    key: 'champagne',
    label: 'Champagne Aluminum',
    fill: '#e3ddd2',
    sideShade: '#d4ccc0',
    stroke: '#6e6a62',
    floorLine: 'rgba(66, 61, 54, 0.36)',
    lobbyFill: '#9e9b93',
    lobbyLine: '#504d46',
    mechFill: '#8f8b83',
    mechLine: '#46433c',
    mechBarFill: '#58544c',
  },
  {
    key: 'slate',
    label: 'Cool Slate',
    fill: '#c9d2dc',
    sideShade: '#b8c4d0',
    stroke: '#556270',
    floorLine: 'rgba(42, 54, 68, 0.38)',
    lobbyFill: '#8495a6',
    lobbyLine: '#3e4d5d',
    mechFill: '#7a8896',
    mechLine: '#354250',
    mechBarFill: '#435160',
  },
  {
    key: 'warm-bronze',
    label: 'Bronze Pewter',
    fill: '#cfc8be',
    sideShade: '#bfb7ab',
    stroke: '#625b52',
    floorLine: 'rgba(58, 52, 46, 0.38)',
    lobbyFill: '#8e877e',
    lobbyLine: '#47423b',
    mechFill: '#827b72',
    mechLine: '#3f3932',
    mechBarFill: '#4f4840',
  },

  // Dark Architectural Steel & Charcoal
  {
    key: 'graphite-charcoal',
    label: 'Graphite Charcoal',
    fill: '#48505a',
    sideShade: '#39404a',
    stroke: '#1d2228',
    floorLine: 'rgba(220, 230, 242, 0.28)',
    lobbyFill: '#2f353d',
    lobbyLine: '#14181d',
    mechFill: '#2a3038',
    mechLine: '#12151a',
    mechBarFill: '#1a1f26',
  },
  {
    key: 'obsidian-black',
    label: 'Obsidian Black Steel',
    fill: '#2c3138',
    sideShade: '#21252b',
    stroke: '#111418',
    floorLine: 'rgba(212, 224, 240, 0.28)',
    lobbyFill: '#1c2026',
    lobbyLine: '#0b0d10',
    mechFill: '#181c22',
    mechLine: '#090b0e',
    mechBarFill: '#0e1116',
  },
]);

const TONE_MAP = new Map(DAYTIME_TONES.map((t) => [t.key, t]));
/** @type {Map<string, (typeof DAYTIME_TONES)[number]>} */
const CUSTOM_TONE_CACHE = new Map();

export const ARCHITECTURAL_COLOR_LIMITS = Object.freeze({
  MAX_SATURATION: 0.48,
  MIN_LIGHTNESS: 0.16,
  MAX_LIGHTNESS: 0.92,
});

/** @param {string} toneKey */
export function isCustomHexTone(toneKey) {
  return typeof toneKey === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(toneKey.trim());
}

/** @param {string} hex */
function normalizeHex6(hex) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#cedde9';
  return `#${full.toLowerCase()}`;
}

/** @param {number} r @param {number} g @param {number} b */
function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

/** @param {number} h @param {number} s @param {number} l */
function hslToHex(h, s, l) {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(1, s));
  const ln = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r;
  let g;
  let b;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  /** @param {number} v */
  const toHex = (v) =>
    Math.round(Math.max(0, Math.min(255, (v + m) * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Auto-clamps an arbitrary picked hex color into realistic architectural elevation bounds:
 * - Saturation <= 48% (no neon/garish tints)
 * - Lightness in [16%, 92%] (readable outlines on dark steel & daylight sky)
 */
/** @param {string} hex */
export function clampArchitecturalColor(hex) {
  const norm = normalizeHex6(hex);
  const [r, g, b] = hexToRgb(norm);
  const [h, s, l] = rgbToHsl(r, g, b);
  const cs = Math.min(ARCHITECTURAL_COLOR_LIMITS.MAX_SATURATION, s);
  const cl = Math.max(
    ARCHITECTURAL_COLOR_LIMITS.MIN_LIGHTNESS,
    Math.min(ARCHITECTURAL_COLOR_LIMITS.MAX_LIGHTNESS, l)
  );
  const clampedHex = hslToHex(h, cs, cl);
  return {
    hex: clampedHex,
    clamped: clampedHex !== norm,
  };
}

/** @param {string} rawHex */
export function deriveToneFromHex(rawHex) {
  const { hex } = clampArchitecturalColor(rawHex);
  const existing = CUSTOM_TONE_CACHE.get(hex);
  if (existing) return existing;
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const isDark = l < 0.42;

  const tone = Object.freeze({
    key: hex,
    label: `Custom (${hex.toUpperCase()})`,
    fill: hex,
    sideShade: hslToHex(h, s, Math.max(0.08, l - 0.06)),
    stroke: hslToHex(h, Math.min(0.42, s + 0.04), isDark ? Math.max(0.06, l - 0.14) : Math.max(0.18, l - 0.34)),
    floorLine: isDark
      ? 'rgba(218, 230, 244, 0.30)'
      : `rgba(${Math.round(r * 0.25)}, ${Math.round(g * 0.28)}, ${Math.round(b * 0.32)}, 0.38)`,
    lobbyFill: hslToHex(h, Math.min(0.45, s + 0.04), Math.max(0.09, l - (isDark ? 0.08 : 0.22))),
    lobbyLine: hslToHex(h, Math.min(0.45, s + 0.05), Math.max(0.05, l - (isDark ? 0.16 : 0.42))),
    mechFill: hslToHex(h, Math.min(0.42, s + 0.02), Math.max(0.08, l - (isDark ? 0.10 : 0.25))),
    mechLine: hslToHex(h, Math.min(0.45, s + 0.04), Math.max(0.04, l - (isDark ? 0.18 : 0.45))),
    mechBarFill: hslToHex(h, Math.min(0.45, s + 0.04), Math.max(0.05, l - (isDark ? 0.14 : 0.36))),
  });
  CUSTOM_TONE_CACHE.set(hex, tone);
  return tone;
}

/** @param {string} toneKey */
export function getTone(toneKey) {
  const existing = TONE_MAP.get(toneKey);
  if (existing) return existing;
  if (isCustomHexTone(toneKey)) return deriveToneFromHex(toneKey);
  return DAYTIME_TONES[0];
}

// WCAG 2.2 AAA High Contrast accent colors:
// Light: #0038a8 on #ffffff = 10.3:1; Dark: #60c8ff on #000000 = 11.5:1
export const HIGH_CONTRAST_ACCENTS = Object.freeze({
  light: '#0038a8',
  dark: '#60c8ff',
});

/** @param {string} hex */
function hexToRgb(hex) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return [0, 0, 0];
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

/** @param {string} hex */
function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @param {string} hexA @param {string} hexB */
export function computeContrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// 4 distinguishable WCAG-verified High Contrast architectural material families
const HC_FAMILIES_LIGHT = Object.freeze({
  glass: {
    fill: '#e6f2ff',
    sideShade: '#cde4ff',
    stroke: '#000000',
    floorLine: '#002b7a',
    lobbyFill: '#b8d7ff',
    lobbyLine: '#000000',
    mechFill: '#002b7a',
    mechLine: '#000000',
    mechBarFill: '#000000',
    divider: '#000000',
    bulkheadFill: '#cde4ff',
  },
  deepGlass: {
    fill: '#d6e9ff',
    sideShade: '#bddaff',
    stroke: '#000000',
    floorLine: '#002266',
    lobbyFill: '#a6ccff',
    lobbyLine: '#000000',
    mechFill: '#001c54',
    mechLine: '#000000',
    mechBarFill: '#000000',
    divider: '#000000',
    bulkheadFill: '#bddaff',
  },
  stone: {
    fill: '#fff9e6',
    sideShade: '#f5e9c6',
    stroke: '#000000',
    floorLine: '#3d2c00',
    lobbyFill: '#ebd9a4',
    lobbyLine: '#000000',
    mechFill: '#3d2c00',
    mechLine: '#000000',
    mechBarFill: '#000000',
    divider: '#000000',
    bulkheadFill: '#f5e9c6',
  },
  concrete: {
    fill: '#ffffff',
    sideShade: '#e5e7eb',
    stroke: '#000000',
    floorLine: '#1f2937',
    lobbyFill: '#d1d5db',
    lobbyLine: '#000000',
    mechFill: '#111827',
    mechLine: '#000000',
    mechBarFill: '#000000',
    divider: '#000000',
    bulkheadFill: '#e5e7eb',
  },
  bronze: {
    fill: '#f5ebe0',
    sideShade: '#e6d5c3',
    stroke: '#000000',
    floorLine: '#3b1f00',
    lobbyFill: '#d9c2ab',
    lobbyLine: '#000000',
    mechFill: '#3b1f00',
    mechLine: '#000000',
    mechBarFill: '#000000',
    divider: '#000000',
    bulkheadFill: '#e6d5c3',
  },
});

const HC_FAMILIES_DARK = Object.freeze({
  glass: {
    fill: '#071a33',
    sideShade: '#0d2a4d',
    stroke: '#ffffff',
    floorLine: '#7dd3fc',
    lobbyFill: '#123966',
    lobbyLine: '#ffffff',
    mechFill: '#facc15',
    mechLine: '#ffffff',
    mechBarFill: '#facc15',
    divider: '#ffffff',
    bulkheadFill: '#0d2a4d',
  },
  deepGlass: {
    fill: '#08232c',
    sideShade: '#0f3642',
    stroke: '#ffffff',
    floorLine: '#67e8f9',
    lobbyFill: '#164b5c',
    lobbyLine: '#ffffff',
    mechFill: '#facc15',
    mechLine: '#ffffff',
    mechBarFill: '#facc15',
    divider: '#ffffff',
    bulkheadFill: '#0f3642',
  },
  stone: {
    fill: '#241b08',
    sideShade: '#36280d',
    stroke: '#ffffff',
    floorLine: '#fde047',
    lobbyFill: '#4a3813',
    lobbyLine: '#ffffff',
    mechFill: '#facc15',
    mechLine: '#ffffff',
    mechBarFill: '#facc15',
    divider: '#ffffff',
    bulkheadFill: '#36280d',
  },
  concrete: {
    fill: '#0b1120',
    sideShade: '#1e293b',
    stroke: '#ffffff',
    floorLine: '#e2e8f0',
    lobbyFill: '#334155',
    lobbyLine: '#ffffff',
    mechFill: '#facc15',
    mechLine: '#ffffff',
    mechBarFill: '#facc15',
    divider: '#ffffff',
    bulkheadFill: '#1e293b',
  },
  bronze: {
    fill: '#26140c',
    sideShade: '#3a2014',
    stroke: '#ffffff',
    floorLine: '#fdba74',
    lobbyFill: '#4f2c1c',
    lobbyLine: '#ffffff',
    mechFill: '#facc15',
    mechLine: '#ffffff',
    mechBarFill: '#facc15',
    divider: '#ffffff',
    bulkheadFill: '#3a2014',
  },
});

/** @type {Readonly<Partial<Record<string, keyof typeof HC_FAMILIES_LIGHT>>>} */
const TONE_TO_HC_FAMILY = Object.freeze({
  'ice-blue': 'glass',
  'curtain-blue': 'glass',
  'sky-curtain': 'glass',
  cerulean: 'deepGlass',
  'steel-blue': 'deepGlass',
  'harbor-teal': 'deepGlass',
  'deep-cobalt': 'deepGlass',
  'midnight-blue': 'deepGlass',
  'prussian-blue': 'deepGlass',
  'aqua-curtain': 'glass',
  'glacier-cyan': 'glass',
  'deep-lagoon': 'deepGlass',
  'baltic-petrol': 'deepGlass',
  'jade-glass': 'glass',
  'sage-glass': 'glass',
  'emerald-glass': 'deepGlass',
  chalk: 'concrete',
  concrete: 'concrete',
  slate: 'concrete',
  'graphite-charcoal': 'concrete',
  'obsidian-black': 'concrete',
  limestone: 'stone',
  sandstone: 'stone',
  champagne: 'stone',
  'warm-bronze': 'bronze',
});

/** @param {string} toneKey */
export function resolveHighContrastTone(toneKey, { isDusk = false } = {}) {
  let familyKey = TONE_TO_HC_FAMILY[toneKey];
  if (!familyKey && isCustomHexTone(toneKey)) {
    const { hex } = clampArchitecturalColor(toneKey);
    const [r, g, b] = hexToRgb(hex);
    const [, , l] = rgbToHsl(r, g, b);
    familyKey = l < 0.42 ? 'deepGlass' : 'glass';
  }
  const palette = isDusk ? HC_FAMILIES_DARK : HC_FAMILIES_LIGHT;
  return palette[familyKey || 'concrete'] || palette.concrete;
}
