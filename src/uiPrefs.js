// @ts-check
/** @import {PreferencePatch, Panel} from './types/studio.js' */
// Autosaved UI preferences, theme state, defaults, experimental flags, and global last-zone memory.

import { MECH_STYLES, ZONE_POSITION_MODES } from './constants.js';

export const UI_PREFS_STORAGE_KEY = 'skyline-canvas-ui-prefs-v1';
export const COLOR_SCHEME_STORAGE_KEY = 'color-scheme';

export const INTERFACE_SCALES = Object.freeze([90, 100, 110, 125, 150]);

export const PANEL_SIZE_LIMITS = Object.freeze({
  MIN_WIDTH: 240,
  MAX_WIDTH: 540,
  MIN_HEIGHT: 260,
  MAX_HEIGHT: 960,
});

/** @param {{ width?: number | null, height?: number | null }} [size] */
export function clampPanelSize({ width = null, height = null } = {}) {
  /** @param {number | null} val @param {number} min @param {number} max */
  const clampDim = (val, min, max) => {
    if (val === null || !Number.isFinite(Number(val))) return null;
    return Math.round(Math.min(max, Math.max(min, Number(val))));
  };
  return {
    width: clampDim(width, PANEL_SIZE_LIMITS.MIN_WIDTH, PANEL_SIZE_LIMITS.MAX_WIDTH),
    height: clampDim(height, PANEL_SIZE_LIMITS.MIN_HEIGHT, PANEL_SIZE_LIMITS.MAX_HEIGHT),
  };
}

/** @returns {import('./types/studio.js').UiPreferences} */
export function createDefaultUiPrefs() {
  return {
    hierarchyOpen: false,
    hierarchySide: 'left',
    diagnosticsPosition: null,
    interfaceScale: 100,
    theme: 'system', // 'system' | 'light' | 'dark'
    canvasBackdrop: 'auto', // 'auto' | 'dusk' | 'daylight'
    compassFacing: 'north', // 'north' (W left -> E right) | 'south' (E left -> W right)
    layoutMode: 'docked', // legacy mirror of windows.sidebar.mode
    sidebarOpen: true,
    sidebarTab: 'buildings', // 'buildings' | 'files' | 'generate'
    windows: {
      sidebar: { open: true, mode: 'docked', x: null, y: null, width: null, height: null },
      editor: { open: false, mode: 'docked', x: null, y: null, width: null, height: null },
    },
    onboardingDone: false,
    hideReminderSeen: false,
    layerFilter: 'all', // 'all' | 'foreground' | 'background'
    allViewMode: 'tree', // 'tree' | 'divided'
    subtreeOpen: {
      foreground: true,
      background: true,
    },
    defaults: {
      occupiedFloorHeight: 3.8,
      occupiedFloors: 10,
      mechFloorHeight: 5.5,
      mechFloors: 1,
      mechStyle: 'barcode',
      inheritLastZone: true,
      inheritSetbacks: true,
      inheritTapering: true,
      allowInheritedOverhangs: false,
      zonePositionMode: 'align', // 'align' | 'offset' | 'both'
    },
    accessibility: {
      highContrast: false,
      focusMode: false,
    },
    experimental: {
      crispFloorLines: false,
      hoverCallouts: false,
      showFps: false,
    },
    lastZoneGlobal: {
      occupied: null,
      mechanical: null,
    },
  };
}

/**
 * @template {string} T
 * @param {T | undefined} value
 * @param {readonly string[]} choices
 * @param {T} fallback
 * @returns {T}
 */
function choice(value, choices, fallback) {
  return value && choices.includes(value) ? value : fallback;
}

/** @param {PreferencePatch} raw @returns {import('./types/studio.js').UiPreferences} */
function sanitizePrefs(raw) {
  const base = createDefaultUiPrefs();
  if (!raw || typeof raw !== 'object') return base;

  const theme = choice(raw.theme, ['system', 'light', 'dark'], base.theme);
  const canvasBackdrop = choice(raw.canvasBackdrop, ['auto', 'dusk', 'daylight'], base.canvasBackdrop);
  const compassFacing = raw.compassFacing === 'south' ? 'south' : 'north';
  const layoutMode = raw.layoutMode === 'floating' ? 'floating' : 'docked';
  const sidebarOpen = typeof raw.sidebarOpen === 'boolean' ? raw.sidebarOpen : base.sidebarOpen;
  const sidebarTab = choice(raw.sidebarTab, ['buildings', 'files', 'generate'], base.sidebarTab);
  const rawWin = raw.windows || {};
  /** @param {Partial<Panel> | undefined} w @param {Omit<Panel, "width" | "height">} fallback @returns {Panel} */
  const sanitizeWin = (w, fallback) => {
    const sz = clampPanelSize({ width: w?.width, height: w?.height });
    return {
      open: typeof w?.open === 'boolean' ? w.open : fallback.open,
      mode: w?.mode === 'floating' ? 'floating' : 'docked',
      x: Number.isFinite(Number(w?.x)) && w?.x !== null ? Math.round(Number(w?.x)) : null,
      y: Number.isFinite(Number(w?.y)) && w?.y !== null ? Math.round(Number(w?.y)) : null,
      width: sz.width,
      height: sz.height,
    };
  };
  const windows = {
    sidebar: sanitizeWin(rawWin.sidebar, {
      open: sidebarOpen,
      mode: layoutMode,
      x: null,
      y: null,
    }),
    editor: sanitizeWin(rawWin.editor, {
      open: false,
      mode: layoutMode,
      x: null,
      y: null,
    }),
  };
  const onboardingDone = Boolean(raw.onboardingDone);
  const hideReminderSeen = Boolean(raw.hideReminderSeen);
  const layerFilter = choice(raw.layerFilter, ['all', 'foreground', 'background'], base.layerFilter);
  const allViewMode = raw.allViewMode === 'divided' ? 'divided' : 'tree';
  const subtreeOpen = {
    foreground: raw.subtreeOpen?.foreground !== false,
    background: raw.subtreeOpen?.background !== false,
  };

  const d = raw.defaults || {};
  const defaults = {
    occupiedFloorHeight: Math.min(12, Math.max(3.5, Number(d.occupiedFloorHeight) || base.defaults.occupiedFloorHeight)),
    occupiedFloors: Math.min(60, Math.max(1, Math.round(Number(d.occupiedFloors) || base.defaults.occupiedFloors))),
    mechFloorHeight: Math.min(50, Math.max(3.5, Number(d.mechFloorHeight) || base.defaults.mechFloorHeight)),
    mechFloors: Math.min(20, Math.max(1, Math.round(Number(d.mechFloors) || base.defaults.mechFloors))),
    mechStyle: choice(d.mechStyle, MECH_STYLES, base.defaults.mechStyle),
    inheritLastZone: d.inheritLastZone !== false,
    inheritSetbacks: d.inheritSetbacks !== false,
    inheritTapering: d.inheritTapering !== false,
    allowInheritedOverhangs: d.allowInheritedOverhangs === true,
    zonePositionMode: choice(d.zonePositionMode, ZONE_POSITION_MODES, base.defaults.zonePositionMode),
  };

  const a11y = raw.accessibility || {};
  const accessibility = {
    highContrast: Boolean(a11y.highContrast),
    focusMode: Boolean(a11y.focusMode),
  };

  const exp = raw.experimental || {};
  const experimental = {
    crispFloorLines: Boolean(exp.crispFloorLines),
    hoverCallouts: Boolean(exp.hoverCallouts),
    showFps: Boolean(exp.showFps),
  };

  const lastZoneGlobal = {
    occupied: raw.lastZoneGlobal?.occupied && typeof raw.lastZoneGlobal.occupied === 'object'
      ? { ...raw.lastZoneGlobal.occupied }
      : null,
    mechanical: raw.lastZoneGlobal?.mechanical && typeof raw.lastZoneGlobal.mechanical === 'object'
      ? { ...raw.lastZoneGlobal.mechanical }
      : null,
  };

  return {
    hierarchyOpen: raw.hierarchyOpen === true,
    hierarchySide: raw.hierarchySide === 'right' ? 'right' : 'left',
    diagnosticsPosition: raw.diagnosticsPosition && Number.isFinite(raw.diagnosticsPosition.x)
      && Number.isFinite(raw.diagnosticsPosition.y)
      ? { x: raw.diagnosticsPosition.x, y: raw.diagnosticsPosition.y } : null,
    interfaceScale: raw.interfaceScale && INTERFACE_SCALES.includes(raw.interfaceScale)
      ? raw.interfaceScale : base.interfaceScale,
    theme,
    canvasBackdrop,
    compassFacing,
    layoutMode: windows.sidebar.mode,
    sidebarOpen: windows.sidebar.open,
    sidebarTab,
    windows,
    onboardingDone,
    hideReminderSeen,
    layerFilter,
    allViewMode,
    subtreeOpen,
    defaults,
    accessibility,
    experimental,
    lastZoneGlobal,
  };
}

/** @param {import('./types/document.js').WorkspaceAdapter | null} [storageObj] */
export function createUiPrefsStore(storageObj = null) {
  const storage =
    storageObj ||
    (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);

  let prefs = createDefaultUiPrefs();

  if (storage) {
    try {
      const raw = storage.getItem(UI_PREFS_STORAGE_KEY);
      if (raw) {
        prefs = sanitizePrefs(JSON.parse(raw));
      } else {
        // Migrate legacy layout mode or color-scheme keys if present
        /** @type {PreferencePatch} */
        const legacyPatch = {};
        const legacyLayout = storage.getItem('skyline-studio-layout-mode');
        if (legacyLayout === 'floating') legacyPatch.layoutMode = 'floating';
        const legacyScheme = storage.getItem(COLOR_SCHEME_STORAGE_KEY);
        if (legacyScheme === 'light' || legacyScheme === 'dark') legacyPatch.theme = legacyScheme;
        if (Object.keys(legacyPatch).length > 0) {
          prefs = sanitizePrefs(legacyPatch);
        }
      }
    } catch {
      prefs = createDefaultUiPrefs();
    }
  }

  function save() {
    if (!storage) return;
    try {
      storage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
      if (prefs.theme === 'system') {
        storage.removeItem?.(COLOR_SCHEME_STORAGE_KEY);
      } else {
        storage.setItem(COLOR_SCHEME_STORAGE_KEY, prefs.theme);
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  return {
    get() {
      return prefs;
    },
    /** @param {PreferencePatch} patch */
    update(patch) {
      const nextSidebar = {
        ...prefs.windows.sidebar,
        ...(patch.layoutMode ? { mode: patch.layoutMode } : null),
        ...(typeof patch.sidebarOpen === 'boolean' ? { open: patch.sidebarOpen } : null),
        ...(patch.windows?.sidebar || null),
      };
      const nextEditor = {
        ...prefs.windows.editor,
        ...(patch.layoutMode ? { mode: patch.layoutMode } : null),
        ...(patch.windows?.editor || null),
      };
      prefs = sanitizePrefs({
        ...prefs,
        ...patch,
        windows: {
          sidebar: nextSidebar,
          editor: nextEditor,
        },
        subtreeOpen: patch.subtreeOpen ? { ...prefs.subtreeOpen, ...patch.subtreeOpen } : prefs.subtreeOpen,
        defaults: patch.defaults ? { ...prefs.defaults, ...patch.defaults } : prefs.defaults,
        accessibility: patch.accessibility
          ? { ...prefs.accessibility, ...patch.accessibility }
          : prefs.accessibility,
        experimental: patch.experimental ? { ...prefs.experimental, ...patch.experimental } : prefs.experimental,
        lastZoneGlobal: patch.lastZoneGlobal
          ? { ...prefs.lastZoneGlobal, ...patch.lastZoneGlobal }
          : prefs.lastZoneGlobal,
      });
      save();
      return prefs;
    },
    reset() {
      prefs = createDefaultUiPrefs();
      save();
      return prefs;
    },
  };
}
