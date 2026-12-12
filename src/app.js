// Skyline Canvas v0.6.0 composition root.
// Wires domain store, multi-savefile browser storage + autosave, camera, explicit interaction FSM,
// cached 2-layer Canvas 2D renderer, unified Left Studio Sidebar, right Building Editor, and Context Menu.

import { APP_VERSION, CAMERA_LIMITS, LIMITS } from './constants.js';
import {
  clamp,
  createBuildingStore,
  roundTo,
} from './model.js';
import { createDefaultSkyline } from './presets.js';
import { generateBuildingName } from './nameBank.js';
import { createDefaultConfig, createWorkspaceStorage, slugifyFilename } from './storage.js';
import {
  exportBuildingToPngBlob,
  exportBuildingToSvg,
  exportSkylineMapToPngBlob,
} from './export/visualExporter.js';
import { clampPanelSize, createUiPrefsStore } from './uiPrefs.js';
import { createTimeline } from './history/timeline.js';
import { createHistoryStorage } from './history/historyStorage.js';
import { DEFAULT_KEYBINDINGS, createKeybindingManager, formatShortcut } from './input/keybindings.js';
import {
  clampCameraPan,
  createCamera,
  frameSkylineDefault,
  getVisibleWorldMetrics,
  panByScreenDelta,
  setViewport,
  worldToScreen,
  zoomAtScreenPoint,
} from './camera.js';
import { renderSkyline } from './renderer.js';
import { createAutosaveController } from './app/autosaveController.js';
import { createSkylineCommands } from './app/skylineCommands.js';
import { createFpsHudController } from './perf/fpsCounter.js';
import { createInteractionController } from './interaction.js';
import { syncRangeVisual } from './ui/rangeSlider.js';
import { createBuildingListController } from './ui/buildingList.js';
import { createBuildingEditorController } from './ui/buildingEditor.js';
import { createDialogsController } from './ui/dialogs.js';
import { createFilesPanelController } from './ui/filesPanel.js';
import { createGeneratorPanelController } from './ui/generatorPanel.js';
import { createContextMenuController } from './ui/contextMenu.js';
import { createSettingsDialogController } from './ui/settingsDialog.js';
import { createTooltipController } from './ui/tooltips.js';
import { createQuickTourController } from './ui/tour.js';
import { hydrateIcons } from './ui/icons.js';
import { bindTablistArrowNav } from './ui/a11y.js';

// Core stage & topbar DOM
const stage = document.getElementById('stage');
const canvasViewport = document.getElementById('canvas-viewport');
const canvas = document.getElementById('skyline-canvas');
const ctx = canvas.getContext('2d');

const scaleReadout = document.getElementById('scale-readout');
const viewportReadout = document.getElementById('viewport-readout');
const scaleBarLine = document.getElementById('scale-bar-line');
const scaleBarLabel = document.getElementById('scale-bar-label');
const compassIndicator = document.getElementById('compass-indicator');
const fpsIndicator = document.getElementById('fps-indicator');
const statusLive = document.getElementById('status-live');

const btnVersion = document.getElementById('btn-version');
const btnAddBuilding = document.getElementById('btn-add-building');
const btnRandomize = document.getElementById('btn-randomize');
const btnResetSkyline = document.getElementById('btn-reset-skyline');

const btnZoomOut = document.getElementById('btn-zoom-out');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoom1x = document.getElementById('btn-zoom-1x');
const btnZoom2x = document.getElementById('btn-zoom-2x');
const btnResetView = document.getElementById('btn-reset-view');
const zoomSlider = document.getElementById('zoom-slider');

const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
const btnToggleEditor = document.getElementById('btn-toggle-editor');
const btnOpenSettings = document.getElementById('btn-open-settings');
const metaColorScheme = document.querySelector('meta[name="color-scheme"]');

// Left Studio Sidebar shell elements
const sidebarPanelEl = document.getElementById('workspace-sidebar');
const btnCloseSidebar = document.getElementById('btn-close-sidebar');
const btnSidebarMode = document.getElementById('btn-sidebar-mode');
const btnEditorMode = document.getElementById('btn-editor-mode');
const btnSidebarExpand = document.getElementById('btn-sidebar-expand');
const tabBuildings = document.getElementById('tab-buildings');
const tabFiles = document.getElementById('tab-files');
const tabGenerate = document.getElementById('tab-generate');
const paneBuildings = document.getElementById('pane-buildings');
const paneFiles = document.getElementById('pane-files');
const paneGenerate = document.getElementById('pane-generate');

btnVersion.textContent = `v${APP_VERSION}`;

// Persistent multi-savefile workspace (boots directly into current/default savefile)
const workspaceStorage = createWorkspaceStorage();
const initialSave = workspaceStorage.getActiveSave();
const store = createBuildingStore(initialSave.buildings);

let camera = createCamera(1280, 720);
let hasSavedCamera = Boolean(initialSave.config?.camera);
let dpr = Math.min(window.devicePixelRatio || 1, 3);
let selectedBuildingKey = null;
let needsRender = false;
let buildingsVersion = 1;

const isMobilePortrait = () => window.innerWidth <= 720;

const uiPrefs = createUiPrefsStore();
const commands = createSkylineCommands({ store, uiPrefs });
const systemDarkMq =
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : { matches: false, addEventListener: () => {} };

const systemHighContrastMq =
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-contrast: more), (forced-colors: active)')
    : { matches: false, addEventListener: () => {} };

function applyThemeMeta(theme) {
  if (!metaColorScheme) return;
  metaColorScheme.content = theme === 'light' || theme === 'dark' ? theme : 'light dark';
}

function applyA11yPrefs(prefs) {
  const hc = Boolean(prefs?.accessibility?.highContrast);
  const focus = Boolean(prefs?.accessibility?.focusMode);
  document.documentElement.dataset.highContrast = hc ? 'true' : 'false';
  document.documentElement.dataset.focusMode = focus ? 'true' : 'false';
}

systemHighContrastMq.addEventListener?.('change', () => requestRender());

function getEffectiveBackdrop() {
  const p = uiPrefs.get();
  if (p.canvasBackdrop === 'dusk') return 'dusk';
  if (p.canvasBackdrop === 'daylight') return 'daylight';
  const darkUi = p.theme === 'dark' || (p.theme === 'system' && systemDarkMq.matches);
  return darkUi ? 'dusk' : 'daylight';
}

function rememberZoneTemplate(buildingKey, zone) {
  commands.rememberZoneTemplate(buildingKey, zone);
}

function addInheritedZoneToBuilding(buildingKey, kind) {
  const cur = store.getByKey(buildingKey);
  if (!cur) return false;
  if (cur.locked) {
    announce(`${cur.name} is locked. Unlock it before editing.`);
    return false;
  }
  const result = commands.addInheritedZone(buildingKey, kind);
  if (!result || !result.building) {
    announce('Height capped at 1000 m ceiling — cannot add another zone.');
    return false;
  }
  store.update(buildingKey, { userEdited: true });
  markBuildingsChanged({ label: `Add ${kind === 'mechanical' ? 'Mechanical' : 'Occupied'} Zone` });
  syncAllViews();
  if (result.widthCapped && result.capWidth) {
    announce(`Width capped to ${result.capWidth} m to match the zone below.`);
  }
  return true;
}

let highlightedZoneKey = null;
let measureMode = false;
let activeMeasurement = null;
const traceUnderlay = {
  visible: true,
  image: null,
  objectUrl: null,
  opacity: 0.35,
  heightMeters: 250,
  offsetX: 0,
  offsetY: 0,
  naturalWidth: 0,
  naturalHeight: 0,
  rev: 0,
};

const initialPrefs = uiPrefs.get();
applyThemeMeta(initialPrefs.theme);
applyA11yPrefs(initialPrefs);

const panelState = {
  sidebarOpen: isMobilePortrait() ? false : initialPrefs.windows.sidebar.open,
  sidebarTab: initialPrefs.sidebarTab, // 'buildings' | 'files' | 'generate'
  editorOpen: isMobilePortrait() ? false : initialPrefs.windows.editor.open,
  windows: {
    sidebar: { ...initialPrefs.windows.sidebar },
    editor: { ...initialPrefs.windows.editor },
  },
  sheetExpanded: false,
};

let randomConfig = { ...initialSave.config.randomConfig };

function announce(message) {
  statusLive.textContent = '';
  requestAnimationFrame(() => {
    statusLive.textContent = message;
  });
}

function getCurrentConfigSnapshot() {
  return {
    randomConfig: { ...randomConfig },
    camera: {
      zoom: roundTo(camera.zoom, 3),
      offsetX: roundTo(camera.offsetX, 2),
      offsetY: roundTo(camera.offsetY, 2),
    },
  };
}

const autosave = createAutosaveController({
  isAutosaveEnabled: () => workspaceStorage.getWorkspace().autosave,
  onPersist: () => {
    workspaceStorage.saveActiveSnapshot({
      buildings: store.getAll(),
      config: getCurrentConfigSnapshot(),
    });
  },
  onStatusChange: (statusLabel) => {
    if (statusLabel === 'Saved' || statusLabel === 'Autosaved') {
      filesUI.render(workspaceStorage.getWorkspace(), statusLabel);
    } else {
      filesUI.setStatus(statusLabel);
    }
  },
  debounceMs: 350,
});

function persistActiveNow(statusLabel = 'Saved') {
  hasUnsavedManualEdits = false;
  autosave.persistNow(statusLabel);
}

function scheduleAutosave() {
  autosave.schedule();
}

function updateCompassHud() {
  if (!compassIndicator) return;
  const facing = uiPrefs.get().compassFacing || 'north';
  compassIndicator.textContent =
    facing === 'south' ? 'E · Facing S · W' : 'W · Facing N · E';
  compassIndicator.title =
    facing === 'south'
      ? 'East–West skyline axis · Camera facing South (sun arcs behind skyline)'
      : 'East–West skyline axis · Camera facing North (sunlit front facades)';
}

const timeline = createTimeline({ initialBuildings: initialSave.buildings });
const historyStorage = createHistoryStorage();
let isApplyingHistory = false;
let hasUnsavedManualEdits = false;

function persistTimelineAsync() {
  const activeKey = workspaceStorage.getActiveSave()?.key;
  if (!activeKey) return;
  historyStorage.save(activeKey, timeline.serialize()).catch(() => {});
}

async function hydrateTimelineForSave(save) {
  if (!save?.key) return;
  const saved = await historyStorage.load(save.key);
  if (saved && timeline.hydrate(saved)) {
    syncTimelineButtons();
    return;
  }
  timeline.reset(store.getAll(), `Loaded ${save.name}`);
  syncTimelineButtons();
}

function syncTimelineButtons() {
  const canU = timeline.canUndo();
  const canR = timeline.canRedo();
  const btnU = document.getElementById('btn-undo-top');
  const btnR = document.getElementById('btn-redo-top');
  if (btnU) btnU.disabled = !canU;
  if (btnR) btnR.disabled = !canR;
  const rU = document.getElementById('r-qat-undo');
  const rR = document.getElementById('r-qat-redo');
  if (rU) rU.disabled = !canU;
  if (rR) rR.disabled = !canR;
}

function applyTimelineResult(res, directionLabel) {
  if (!res) return;
  isApplyingHistory = true;
  try {
    store.replaceAll(res.buildings);
    if (selectedBuildingKey && !store.getByKey(selectedBuildingKey)) selectedBuildingKey = null;
    buildingsVersion += 1;
    scheduleAutosave();
    syncAllViews();
    syncTimelineButtons();
    persistTimelineAsync();
    announce(`${directionLabel}: ${res.node?.label || 'Edit'}.`);
  } finally {
    isApplyingHistory = false;
  }
}

function undoTimeline() {
  const res = timeline.undo();
  if (res) applyTimelineResult(res, 'Undid');
}

function redoTimeline() {
  const res = timeline.redo();
  if (res) applyTimelineResult(res, 'Redid');
}

function markBuildingsChanged({ customized = true, label = 'Edit', recordHistory = true } = {}) {
  autosave.markCustomized(customized);
  buildingsVersion += 1;
  if (!workspaceStorage.getWorkspace().autosave) {
    hasUnsavedManualEdits = true;
  }
  if (!isApplyingHistory && recordHistory) {
    timeline.record(label, store.getAll(), { selectedBuildingKey });
    syncTimelineButtons();
    persistTimelineAsync();
  }
  scheduleAutosave();
}

function confirmIfCustomized({ title, description, confirmLabel, onConfirm }) {
  if (!autosave.isCustomized() || store.getAll().length === 0) {
    onConfirm();
    return;
  }
  dialogs.openReplaceConfirm({ title, description, confirmLabel, onConfirm });
}

function requestRender() {
  if (needsRender) return;
  needsRender = true;
  requestAnimationFrame(drawFrame);
}

const fpsHud = createFpsHudController({ badgeEl: fpsIndicator });

function syncFpsHud() {
  const show = Boolean(uiPrefs.get().experimental.showFps);
  fpsHud.setEnabled(show);
  const vmFpsLabel = document.getElementById('vm-toggle-fps-label') || document.getElementById('vm-toggle-fps');
  if (vmFpsLabel) vmFpsLabel.textContent = show ? 'Hide FPS Counter' : 'Show FPS Counter';
  const rFps = document.getElementById('r-view-fps');
  if (rFps) rFps.setAttribute('aria-pressed', String(show));
}

function toggleFpsCounter() {
  const next = uiPrefs.update({
    experimental: { showFps: !uiPrefs.get().experimental.showFps },
  });
  syncFpsHud();
  settingsUI.sync(next, systemDarkMq.matches);
  announce(next.experimental.showFps ? 'FPS counter enabled.' : 'FPS counter hidden.');
}

function drawFrame() {
  needsRender = false;
  const p = uiPrefs.get();
  const trackPerf = fpsHud.isEnabled();
  const t0 = trackPerf ? performance.now() : 0;
  renderSkyline(ctx, {
    camera,
    buildings: store.getAll(),
    buildingsVersion,
    selectedBuildingKey,
    hoveredBuildingKey: interaction.getHoveredKey(),
    highlightedZoneKey,
    isResizingWidth: interaction.isResizingWidth(),
    smartGuides: interaction.getSmartGuides(),
    measurement: activeMeasurement,
    referenceUnderlay: traceUnderlay,
    pointerWorld: interaction.getPointerWorld(),
    dpr,
    backdrop: getEffectiveBackdrop(),
    crispFloorLines: p.experimental.crispFloorLines,
    hoverCallouts: p.experimental.hoverCallouts,
    highContrast: Boolean(p.accessibility?.highContrast || systemHighContrastMq.matches),
  });
  if (trackPerf) {
    fpsHud.recordRenderMs(performance.now() - t0);
  }
}

function getLeftInset() {
  if (!panelState.sidebarOpen || isMobilePortrait() || panelState.windows.sidebar.mode === 'docked') {
    return 0;
  }
  return window.innerHeight <= 500 ? 264 : 300;
}

function getRightInset() {
  if (!panelState.editorOpen || isMobilePortrait() || panelState.windows.editor.mode === 'docked') {
    return 0;
  }
  return window.innerHeight <= 500 ? 284 : 324;
}

function getBottomInset() {
  if (!isMobilePortrait() || (!panelState.sidebarOpen && !panelState.editorOpen)) return 0;
  const activePanel = panelState.editorOpen ? editorUI.panelEl : sidebarPanelEl;
  const h = activePanel.getBoundingClientRect().height;
  if (h > 0) return h;
  return Math.round(camera.viewportHeight * (panelState.sheetExpanded ? 0.74 : 0.46));
}

function setSidebarTab(tab, persist = true) {
  const valid = tab === 'files' || tab === 'generate' ? tab : 'buildings';
  panelState.sidebarTab = valid;
  if (tabBuildings) tabBuildings.setAttribute('aria-selected', String(valid === 'buildings'));
  if (tabFiles) tabFiles.setAttribute('aria-selected', String(valid === 'files'));
  if (tabGenerate) tabGenerate.setAttribute('aria-selected', String(valid === 'generate'));
  if (paneBuildings) paneBuildings.hidden = valid !== 'buildings';
  if (paneFiles) paneFiles.hidden = valid !== 'files';
  if (paneGenerate) paneGenerate.hidden = valid !== 'generate';
  if (persist) uiPrefs.update({ sidebarTab: valid });
  if (valid === 'generate') {
    generatorUI.syncFromConfig(randomConfig);
  }
}

function syncPanelLabels(sidebarFloating, editorFloating) {
  if (btnSidebarMode) {
    btnSidebarMode.textContent = sidebarFloating ? 'Dock' : 'Float';
    btnSidebarMode.setAttribute('aria-pressed', String(sidebarFloating));
  }
  if (btnEditorMode) {
    btnEditorMode.textContent = editorFloating ? 'Dock' : 'Float';
    btnEditorMode.setAttribute('aria-pressed', String(editorFloating));
  }

  // Sync Classic UI View dropdown menu labels if present
  const vmSideToggle = document.getElementById('vm-sidebar-toggle');
  const vmSideMode = document.getElementById('vm-sidebar-mode');
  const vmEdToggle = document.getElementById('vm-editor-toggle');
  const vmEdMode = document.getElementById('vm-editor-mode');
  if (vmSideToggle) vmSideToggle.textContent = panelState.sidebarOpen ? 'Hide' : 'Show';
  if (vmSideMode) vmSideMode.textContent = sidebarFloating ? 'Dock' : 'Float';
  if (vmEdToggle) vmEdToggle.textContent = panelState.editorOpen ? 'Hide' : 'Show';
  if (vmEdMode) vmEdMode.textContent = editorFloating ? 'Dock' : 'Float';
}

function syncPanelLayout({ shiftMobileCamera = false } = {}) {
  const mobile = isMobilePortrait();
  const prevBottom = shiftMobileCamera && mobile ? getBottomInset() : 0;

  if (mobile && panelState.sidebarOpen && panelState.editorOpen) {
    panelState.sidebarOpen = false;
  }

  sidebarPanelEl.hidden = !panelState.sidebarOpen;
  editorUI.panelEl.hidden = !panelState.editorOpen;
  btnToggleSidebar.setAttribute('aria-expanded', String(panelState.sidebarOpen));
  btnToggleEditor.setAttribute('aria-expanded', String(panelState.editorOpen));

  const anySheetOpen = mobile && (panelState.sidebarOpen || panelState.editorOpen);
  if (!anySheetOpen) panelState.sheetExpanded = false;

  for (const [el, expandBtn] of [
    [sidebarPanelEl, btnSidebarExpand],
    [editorUI.panelEl, editorUI.btnExpand],
  ]) {
    const expanded = anySheetOpen && panelState.sheetExpanded && !el.hidden;
    el.classList.toggle('is-expanded', expanded);
    expandBtn.setAttribute('aria-expanded', String(expanded));
  }

  const sidebarFloating = !mobile && panelState.windows.sidebar.mode === 'floating';
  const editorFloating = !mobile && panelState.windows.editor.mode === 'floating';

  const stageRect = stage.getBoundingClientRect();

  function applyWindowStyle(el, win, isFloating) {
    el.classList.toggle('is-docked', !mobile && !isFloating);
    el.classList.toggle('is-floating', isFloating);
    if (!mobile && win.width) {
      el.style.width = `${win.width}px`;
    } else {
      el.style.width = '';
    }
    if (isFloating && win.height) {
      el.style.height = `${win.height}px`;
      el.style.maxHeight = `${win.height}px`;
    } else {
      el.style.height = '';
      el.style.maxHeight = '';
    }
    if (isFloating && win.x !== null && win.y !== null) {
      el.classList.add('is-dragged');
      const maxX = Math.max(4, Math.floor(stageRect.width - Math.min(el.offsetWidth || 260, stageRect.width - 16) - 4));
      const maxY = Math.max(4, Math.floor(stageRect.height - 64));
      const clampedX = clamp(win.x, 4, maxX);
      const clampedY = clamp(win.y, 4, maxY);
      el.style.left = `${clampedX}px`;
      el.style.top = `${clampedY}px`;
    } else {
      el.classList.remove('is-dragged');
      el.style.left = '';
      el.style.top = '';
    }
  }

  applyWindowStyle(sidebarPanelEl, panelState.windows.sidebar, sidebarFloating);
  applyWindowStyle(editorUI.panelEl, panelState.windows.editor, editorFloating);

  stage.classList.toggle('sidebar-open', !mobile && panelState.sidebarOpen);
  stage.classList.toggle(
    'sidebar-floating-open',
    sidebarFloating && panelState.sidebarOpen && panelState.windows.sidebar.x === null
  );
  stage.classList.toggle('sheet-open', anySheetOpen);
  stage.classList.toggle('sheet-expanded', anySheetOpen && panelState.sheetExpanded);

  syncPanelLabels(sidebarFloating, editorFloating);

  if (shiftMobileCamera && mobile) {
    const nextBottom = anySheetOpen ? getBottomInset() : 0;
    const deltaPx = nextBottom - prevBottom;
    if (Math.abs(deltaPx) > 1) {
      camera = panByScreenDelta(camera, 0, -deltaPx);
      requestRender();
    }
  }
  window.dispatchEvent(new CustomEvent('skyline-ui-sync'));
}

function syncAllViews() {
  const buildings = store.getAll();
  const atLimit = buildings.length >= LIMITS.MAX_BUILDINGS_PER_SAVE;
  btnAddBuilding.disabled = atLimit;
  document.getElementById('btn-duplicate').disabled = atLimit;

  const selected = selectedBuildingKey ? store.getByKey(selectedBuildingKey) : null;
  const btnCutTop = document.getElementById('btn-cut-top');
  const btnCopyTop = document.getElementById('btn-copy-top');
  const btnPasteTop = document.getElementById('btn-paste-top');
  if (btnCutTop) btnCutTop.disabled = !selected;
  if (btnCopyTop) btnCopyTop.disabled = !selected;
  if (btnPasteTop) btnPasteTop.disabled = !commands.hasClipboard() || atLimit;
  const btnExpBldgPng = document.getElementById('btn-export-bldg-png');
  const btnExpBldgSvg = document.getElementById('btn-export-bldg-svg');
  if (btnExpBldgPng) btnExpBldgPng.disabled = !selected;
  if (btnExpBldgSvg) btnExpBldgSvg.disabled = !selected;
  listUI.render(buildings, selectedBuildingKey);
  editorUI.render(selected);
  requestRender();
  window.dispatchEvent(new CustomEvent('skyline-ui-sync'));
}

function updateHudReadouts() {
  const metrics = getVisibleWorldMetrics(camera);
  const zoomStr = camera.zoom.toFixed(2);
  const scale = camera.zoom === 1 ? '1:1' : `${zoomStr}×`;
  scaleReadout.textContent = `${scale} · 1 m = ${zoomStr} px`;
  viewportReadout.textContent = `${Math.round(metrics.widthMeters)} × ${Math.round(metrics.heightMeters)} m`;

  zoomSlider.value = String(roundTo(camera.zoom, 2));
  zoomSlider.setAttribute('aria-valuetext', `${zoomStr} times, 1 meter equals ${zoomStr} pixels`);
  syncRangeVisual(zoomSlider);

  btnZoom1x.setAttribute('aria-pressed', String(Math.abs(camera.zoom - 1.0) < 0.01));
  btnZoom2x.setAttribute('aria-pressed', String(Math.abs(camera.zoom - 2.0) < 0.01));

  const barMeters = 100;
  const barPx = Math.round(barMeters * camera.zoom);
  scaleBarLine.style.inlineSize = `${barPx}px`;
  scaleBarLabel.textContent = `${barMeters} m (${barPx} px)`;
}

function reframeDefault() {
  camera = frameSkylineDefault(
    camera,
    store.getBounds(),
    getRightInset(),
    getBottomInset(),
    getLeftInset()
  );
  updateHudReadouts();
  requestRender();
}

function loadSaveIntoRuntime(save) {
  hasUnsavedManualEdits = false;
  autosave.resetForLoadedSave('Saved');
  store.replaceAll(save.buildings);
  hydrateTimelineForSave(save).catch(() => announce('Could not restore undo history.'));
  randomConfig = { ...save.config.randomConfig };
  generatorUI.syncFromConfig(randomConfig);
  selectedBuildingKey = null;
  buildingsVersion += 1;

  if (save.config?.camera) {
    camera = clampCameraPan({
      ...camera,
      zoom: clamp(save.config.camera.zoom, CAMERA_LIMITS.MIN_ZOOM, CAMERA_LIMITS.MAX_ZOOM),
      offsetX: save.config.camera.offsetX,
      offsetY: save.config.camera.offsetY,
    });
    updateHudReadouts();
  } else {
    reframeDefault();
  }
  highlightedZoneKey = null;
  syncAllViews();
}

function resizeCanvas(initialBoot = false) {
  const rect = canvasViewport.getBoundingClientRect();
  const cssW = Math.max(1, Math.floor(rect.width));
  const cssH = Math.max(1, Math.floor(rect.height));
  dpr = Math.min(window.devicePixelRatio || 1, 3);

  const nextPixelW = Math.round(cssW * dpr);
  const nextPixelH = Math.round(cssH * dpr);
  const sizeChanged = canvas.width !== nextPixelW || canvas.height !== nextPixelH;

  if (sizeChanged) {
    canvas.width = nextPixelW;
    canvas.height = nextPixelH;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
  }

  camera = setViewport(camera, cssW, cssH);
  syncPanelLayout();

  if (initialBoot) {
    if (hasSavedCamera && initialSave.config?.camera) {
      camera = clampCameraPan({
        ...camera,
        zoom: clamp(saveCameraZoom(initialSave.config.camera.zoom), CAMERA_LIMITS.MIN_ZOOM, CAMERA_LIMITS.MAX_ZOOM),
        offsetX: initialSave.config.camera.offsetX,
        offsetY: initialSave.config.camera.offsetY,
      });
      hasSavedCamera = false;
      updateHudReadouts();
      drawFrame();
    } else {
      reframeDefault();
      drawFrame();
    }
  } else {
    updateHudReadouts();
    // Draw synchronously immediately after backing-store resize so the browser never paints a blank cleared frame
    if (sizeChanged) {
      drawFrame();
    } else {
      requestRender();
    }
  }
}

function saveCameraZoom(z) {
  return Number.isFinite(Number(z)) ? Number(z) : CAMERA_LIMITS.DEFAULT_ZOOM;
}

function applyZoom(targetZoom, anchorX, anchorY) {
  const totalLeft = CAMERA_LIMITS.RULER_WIDTH_PX + getLeftInset();
  const usableRight = camera.viewportWidth - getRightInset();
  const bottomInset = getBottomInset();
  const selected = selectedBuildingKey ? store.getByKey(selectedBuildingKey) : null;

  let defaultAx = (totalLeft + usableRight) / 2;
  if (selected) {
    const selScreenX = worldToScreen(camera, selected.x + selected.width / 2, 0).x;
    if (selScreenX >= totalLeft && selScreenX <= usableRight) defaultAx = selScreenX;
  }
  const groundScreenY = worldToScreen(camera, 0, 0).y;
  const maxAnchorY = Math.max(120, camera.viewportHeight - bottomInset - 36);
  const defaultAy = clamp(groundScreenY, 100, maxAnchorY);

  camera = zoomAtScreenPoint(camera, targetZoom, anchorX ?? defaultAx, anchorY ?? defaultAy);
  updateHudReadouts();
  requestRender();
  scheduleAutosave();
}

function selectBuilding(key, options = {}) {
  if (selectedBuildingKey !== key) {
    highlightedZoneKey = null;
  }
  selectedBuildingKey = key;
  if (key && options.openEditor) {
    panelState.editorOpen = true;
    if (isMobilePortrait()) panelState.sidebarOpen = false;
    syncPanelLayout({ shiftMobileCamera: true });
  }
  if (key && options.ensureVisible) {
    const b = store.getByKey(key);
    if (b) {
      const center = worldToScreen(camera, b.x + b.width / 2, b.height / 2);
      const safeLeft = CAMERA_LIMITS.RULER_WIDTH_PX + getLeftInset() + 30;
      const safeRight = camera.viewportWidth - getRightInset() - 40;
      if (center.x < safeLeft || center.x > safeRight) {
        const targetScreenX = (safeLeft + safeRight) / 2;
        camera = clampCameraPan({
          ...camera,
          offsetX: b.x + b.width / 2 - targetScreenX / camera.zoom,
        });
        updateHudReadouts();
      }
    }
  }
  syncAllViews();
}

function addBuildingAt(worldX = null) {
  const res = commands.addRandomBuilding(worldX);
  if (!res.ok) {
    announce(`Maximum of ${LIMITS.MAX_BUILDINGS_PER_SAVE} buildings per savefile reached.`);
    return;
  }
  markBuildingsChanged();
  selectBuilding(res.building.key, { ensureVisible: true, openEditor: true });
  announce(`Added ${res.building.name}, ${res.building.height} meters tall.`);
}

function duplicateBuildingByKey(key) {
  const res = commands.duplicateBuilding(key);
  if (!res.ok) {
    if (res.reason === 'cap_reached') {
      announce(`Maximum of ${LIMITS.MAX_BUILDINGS_PER_SAVE} buildings reached.`);
    }
    return;
  }
  markBuildingsChanged();
  selectBuilding(res.building.key, { ensureVisible: true, openEditor: true });
  announce(`Duplicated building as ${res.building.name}.`);
}

function performRemoveBuildingByKey(key) {
  const res = commands.removeBuilding(key);
  if (!res.ok) return;
  if (selectedBuildingKey === key) selectedBuildingKey = null;
  interaction.clearHoverIf(key);
  markBuildingsChanged({ label: `Delete ${res.removed.name}` });
  syncAllViews();
  announce(`Removed ${res.removed.name}.`);
}

function removeBuildingByKey(key) {
  const target = store.getByKey(key);
  if (!target) return;
  if (target.locked) {
    announce(`${target.name} is locked. Unlock it before deleting.`);
    return;
  }
  if (target.userEdited) {
    dialogs.openDeleteBuildingConfirm({
      buildingName: target.name,
      onConfirm: () => performRemoveBuildingByKey(key),
    });
    return;
  }
  performRemoveBuildingByKey(key);
}

function notifyClipboardChanged() {
  const hasClip = commands.hasClipboard();
  const atLimit = store.getAll().length >= LIMITS.MAX_BUILDINGS_PER_SAVE;
  const clipInfo = commands.getClipboard();
  window.dispatchEvent(
    new CustomEvent('skyline-clipboard-change', {
      detail: { hasClipboard: hasClip, atLimit, clipboard: clipInfo },
    })
  );
}

function copyBuildingByKey(key) {
  if (!key) return false;
  const res = commands.copyBuilding(key);
  if (!res.ok) return false;
  notifyClipboardChanged();
  announce(`Copied ${res.building.name} to clipboard.`);
  return true;
}

function cutBuildingByKey(key) {
  if (!key) return false;
  const target = store.getByKey(key);
  if (!target) return false;
  if (target.locked) {
    announce(`${target.name} is locked. Unlock it before cutting.`);
    return false;
  }
  const res = commands.cutBuilding(key);
  if (!res.ok) return false;
  if (selectedBuildingKey === key) selectedBuildingKey = null;
  markBuildingsChanged({ label: `Cut ${target.name}` });
  syncAllViews();
  notifyClipboardChanged();
  announce(`Cut ${res.removed.name} to clipboard.`);
  return true;
}

function pasteBuildingFromClipboard(worldX = null) {
  const res = commands.pasteBuilding({ worldX });
  if (!res.ok) {
    if (res.reason === 'cap_reached') {
      announce(`Maximum of ${LIMITS.MAX_BUILDINGS_PER_SAVE} buildings reached.`);
    }
    return false;
  }
  markBuildingsChanged();
  selectBuilding(res.building.key, { ensureVisible: true, openEditor: true });
  notifyClipboardChanged();
  announce(`Pasted ${res.building.name}.`);
  return true;
}

function runSeededRandomize(useFreshSeed = false) {
  const { buildings, config } = commands.randomizeSkyline(randomConfig, { useFreshSeed });
  randomConfig = config;
  selectedBuildingKey = null;
  generatorUI.syncFromConfig(randomConfig);
  markBuildingsChanged({ customized: false });
  reframeDefault();
  syncAllViews();
  announce(
    `Generated ${buildings.length} buildings (${randomConfig.distribution}, seed ${randomConfig.seed}).`
  );
}

// Right-Click Context Menu
const contextMenu = createContextMenuController(document.getElementById('canvas-context-menu'));

function openBuildingContextMenu(building, clientX, clientY) {
  const atLimit = store.getAll().length >= LIMITS.MAX_BUILDINGS_PER_SAVE;
  const nextLayer = building.layer === 'foreground' ? 'background' : 'foreground';
  contextMenu.open({
    clientX,
    clientY,
    header: `${building.name} · ${Math.round(building.height)}m`,
    items: [
      {
        label: 'Edit Building',
        icon: 'pencil',
        action: () => selectBuilding(building.key, { ensureVisible: true, openEditor: true }),
      },
      {
        label: 'Center in View',
        icon: 'crosshair',
        action: () => {
          const safeLeft = CAMERA_LIMITS.RULER_WIDTH_PX + getLeftInset() + 24;
          const safeRight = camera.viewportWidth - getRightInset() - 24;
          const targetScreenX = (safeLeft + safeRight) / 2;
          camera = clampCameraPan(
            {
              ...camera,
              offsetX: building.x + building.width / 2 - targetScreenX / camera.zoom,
            },
            getBottomInset()
          );
          updateHudReadouts();
          requestRender();
        },
      },
      {
        label: nextLayer === 'background' ? 'Move to Background' : 'Move to Foreground',
        icon: 'layers',
        action: () => {
          const cur = store.getByKey(building.key);
          if (cur?.locked) {
            announce(`${cur.name} is locked. Unlock it before moving layers.`);
            return;
          }
          store.update(building.key, { layer: nextLayer, userEdited: true });
          markBuildingsChanged({ label: `Move ${building.name} Layer` });
          syncAllViews();
        },
      },
      { type: 'divider' },
      {
        label: 'Cut',
        icon: 'scissors',
        shortcut: 'Ctrl+X',
        action: () => cutBuildingByKey(building.key),
      },
      {
        label: 'Copy',
        icon: 'copy',
        shortcut: 'Ctrl+C',
        action: () => copyBuildingByKey(building.key),
      },
      {
        label: 'Paste Beside',
        icon: 'clipboard-paste',
        shortcut: 'Ctrl+V',
        disabled: atLimit || !commands.hasClipboard(),
        action: () => pasteBuildingFromClipboard(building.x + building.width + 24),
      },
      {
        label: 'Duplicate',
        icon: 'copy-plus',
        disabled: atLimit,
        action: () => duplicateBuildingByKey(building.key),
      },
      { type: 'divider' },
      {
        label: 'Add Occupied Zone',
        icon: 'plus-square',
        action: () => {
          addInheritedZoneToBuilding(building.key, 'occupied');
          selectBuilding(building.key, { openEditor: true });
        },
      },
      {
        label: 'Add Mechanical Floor',
        icon: 'sliders-horizontal',
        action: () => {
          addInheritedZoneToBuilding(building.key, 'mechanical');
          selectBuilding(building.key, { openEditor: true });
        },
      },
      {
        label: 'Reroll Name',
        icon: 'refresh-cw',
        action: () => {
          const cur = store.getByKey(building.key);
          if (cur?.locked) {
            announce(`${cur.name} is locked. Unlock it before renaming.`);
            return;
          }
          const existingNames = new Set(store.getAll().map((b) => b.name));
          const nextName = generateBuildingName({ existingNames });
          store.update(building.key, { name: nextName, hasCustomName: false, userEdited: true });
          markBuildingsChanged({ label: 'Reroll Name' });
          syncAllViews();
          announce(`Renamed building to ${nextName}.`);
        },
      },
      { type: 'divider' },
      {
        label: 'Export Building (PNG 1:1)',
        icon: 'file-image',
        action: () => exportSelectedBuildingPng(building),
      },
      {
        label: 'Export Building (SVG 1:1)',
        icon: 'file-code',
        action: () => exportSelectedBuildingSvg(building),
      },
      { type: 'divider' },
      {
        label: 'Delete Building',
        icon: 'trash-2',
        shortcut: 'Del',
        danger: true,
        action: () => removeBuildingByKey(building.key),
      },
    ],
  });
}

function openCanvasContextMenu({ clientX, clientY, world, building }) {
  if (building) {
    openBuildingContextMenu(building, clientX, clientY);
    return;
  }
  const atLimit = store.getAll().length >= LIMITS.MAX_BUILDINGS_PER_SAVE;
  contextMenu.open({
    clientX,
    clientY,
    header: `Canvas · X ${Math.round(world.x)}m, Y ${Math.max(0, Math.round(world.y))}m`,
    items: [
      {
        label: 'Add Building Here',
        icon: 'building-2',
        disabled: atLimit,
        action: () => addBuildingAt(world.x),
      },
      {
        label: 'Paste Building Here',
        icon: 'clipboard-paste',
        shortcut: 'Ctrl+V',
        disabled: atLimit || !commands.hasClipboard(),
        action: () => pasteBuildingFromClipboard(world.x),
      },
      { type: 'divider' },
      { label: 'Zoom to 1× (1:1)', icon: 'zoom-out', action: () => applyZoom(1.0) },
      { label: 'Zoom to 2×', icon: 'zoom-in', action: () => applyZoom(2.0) },
      { label: 'Fit Skyline to View', icon: 'scan', shortcut: '0', action: () => reframeDefault() },
      { type: 'divider' },
      {
        label: 'Save Now',
        icon: 'save',
        shortcut: 'Ctrl+S',
        action: () => {
          persistActiveNow('Saved');
          announce('Saved skyline to browser storage.');
        },
      },
      {
        label: panelState.sidebarOpen ? 'Hide Outliner Panel' : 'Show Outliner Panel',
        icon: 'panel-left',
        action: () => {
          panelState.sidebarOpen = !panelState.sidebarOpen;
          if (!isMobilePortrait()) uiPrefs.update({ sidebarOpen: panelState.sidebarOpen });
          syncPanelLayout({ shiftMobileCamera: true });
        },
      },
      {
        label: 'Open Generator',
        icon: 'sparkles',
        action: () => {
          panelState.sidebarOpen = true;
          if (isMobilePortrait()) panelState.editorOpen = false;
          setSidebarTab('generate');
          syncPanelLayout({ shiftMobileCamera: true });
        },
      },
      {
        label: 'General Settings…',
        icon: 'settings',
        action: () => settingsUI.open(uiPrefs.get(), systemDarkMq.matches),
      },
    ],
  });
}

// Instantiate decoupled UI modules
const dialogs = createDialogsController({
  confirmClearDialog: document.getElementById('confirm-clear-dialog'),
  clearDialogDesc: document.getElementById('clear-dialog-desc'),
  btnCancelClear: document.getElementById('btn-cancel-clear'),
  btnConfirmClear: document.getElementById('btn-confirm-clear'),
  confirmReplaceDialog: document.getElementById('confirm-replace-dialog'),
  replaceDialogTitle: document.getElementById('replace-dialog-title'),
  replaceDialogDesc: document.getElementById('replace-dialog-desc'),
  btnCancelReplace: document.getElementById('btn-cancel-replace'),
  btnConfirmReplace: document.getElementById('btn-confirm-replace'),
  deleteWarnDialog: document.getElementById('delete-warn-dialog'),
  deleteWarnDesc: document.getElementById('delete-warn-desc'),
  btnCancelDeleteWarn: document.getElementById('btn-cancel-delete-warn'),
  btnConfirmDeleteWarn: document.getElementById('btn-confirm-delete-warn'),
  shortcutsDialog: document.getElementById('shortcuts-dialog'),
  shortcutsBodyEl: document.getElementById('shortcuts-body'),
  btnCloseShortcuts: document.getElementById('btn-close-shortcuts'),
  paletteDialog: document.getElementById('command-palette-dialog'),
  paletteInput: document.getElementById('palette-input'),
  paletteListEl: document.getElementById('palette-list'),
  btnClosePalette: document.getElementById('btn-close-palette'),
  changelogDialog: document.getElementById('changelog-dialog'),
  btnCloseChangelog: document.getElementById('btn-close-changelog'),
  btnOpenLicense: document.getElementById('btn-open-license'),
  licenseDialog: document.getElementById('license-dialog'),
  licenseTextBox: document.getElementById('license-text-box'),
  btnCopyLicense: document.getElementById('btn-copy-license'),
  btnCloseLicense: document.getElementById('btn-close-license'),
  btnCloseLicenseX: document.getElementById('btn-close-license-x'),
  onConfirmClearAll: () => {
    store.replaceAll([]);
    selectedBuildingKey = null;
    markBuildingsChanged({ customized: false, label: 'Clear All Buildings' });
    syncAllViews();
    announce('Cleared all buildings.');
  },
});

const filesUI = createFilesPanelController({
  inputSaveName: document.getElementById('input-save-name'),
  btnRenameSave: document.getElementById('btn-rename-save'),
  btnSaveNow: document.getElementById('btn-save-now'),
  inputAutosave: document.getElementById('input-autosave'),
  saveStatusEl: document.getElementById('files-save-status'),
  btnNewBlank: document.getElementById('btn-new-blank-save'),
  btnCloneSave: document.getElementById('btn-clone-save'),
  btnExportJson: document.getElementById('btn-export-json'),
  btnExportXml: document.getElementById('btn-export-xml'),
  btnExportZip: document.getElementById('btn-export-zip'),
  btnExportSelectedZip: document.getElementById('btn-export-selected-zip'),
  btnExportMenuToggle: document.getElementById('btn-export-menu'),
  exportSubmenuEl: document.getElementById('export-submenu'),
  btnImportJson: document.getElementById('btn-import-json'),
  inputImportFile: document.getElementById('input-import-file'),
  importErrorEl: document.getElementById('files-import-diagnostic'),
  batchBarEl: document.getElementById('saves-batch-bar'),
  batchCountEl: document.getElementById('saves-batch-count'),
  btnSelectAllSaves: document.getElementById('btn-select-all-saves'),
  btnBatchDeleteSaves: document.getElementById('btn-batch-delete-saves'),
  btnBatchExportZip: document.getElementById('btn-batch-export-zip'),
  savesListEl: document.getElementById('saves-list'),
  callbacks: {
    getFreshActiveSave: () => {
      persistActiveNow('Saved');
      return workspaceStorage.getActiveSave();
    },
    getFreshWorkspace: () => {
      persistActiveNow('Saved');
      return workspaceStorage.getWorkspace();
    },
    onSaveNow: () => {
      persistActiveNow('Saved');
      announce('Saved current skyline and configuration.');
    },
    onToggleAutosave: (enabled) => {
      workspaceStorage.setAutosave(enabled);
      if (enabled) persistActiveNow('Autosaved');
      else filesUI.render(workspaceStorage.getWorkspace(), 'Manual');
      announce(enabled ? 'Autosave enabled.' : 'Autosave disabled.');
    },
    onRenameActive: (nextName) => {
      const active = workspaceStorage.getActiveSave();
      workspaceStorage.renameSave(active.key, nextName);
      filesUI.render(workspaceStorage.getWorkspace(), 'Renamed');
      announce(`Renamed savefile to ${nextName}.`);
    },
    onSwitchSave: (saveKey) => {
      if (workspaceStorage.getWorkspace().autosave) persistActiveNow('Autosaved');
      const nextSave = workspaceStorage.setActiveSave(saveKey);
      if (nextSave) {
        loadSaveIntoRuntime(nextSave);
        filesUI.render(workspaceStorage.getWorkspace(), 'Loaded');
        announce(`Switched to savefile ${nextSave.name} (now default).`);
      }
    },
    onCreateBlank: () => {
      if (workspaceStorage.getWorkspace().autosave) persistActiveNow('Autosaved');
      const created = workspaceStorage.createSave({
        name: `Skyline ${workspaceStorage.getWorkspace().saves.length + 1}`,
        buildings: [],
        config: createDefaultConfig(),
      });
      loadSaveIntoRuntime(created);
      filesUI.render(workspaceStorage.getWorkspace(), 'Created');
      announce(`Created blank savefile ${created.name}.`);
    },
    onCloneCurrent: () => {
      persistActiveNow('Saved');
      const active = workspaceStorage.getActiveSave();
      const cloned = workspaceStorage.createSave({
        name: `${active.name} Copy`,
        buildings: store.getAll(),
        config: getCurrentConfigSnapshot(),
      });
      loadSaveIntoRuntime(cloned);
      filesUI.render(workspaceStorage.getWorkspace(), 'Cloned');
      announce(`Cloned savefile as ${cloned.name}.`);
    },
    onDeleteSave: (saveKey) => {
      if (!workspaceStorage.deleteSave(saveKey)) return;
      historyStorage.clearSave(saveKey).catch(() => {});
      loadSaveIntoRuntime(workspaceStorage.getActiveSave());
      filesUI.render(workspaceStorage.getWorkspace(), 'Deleted');
      announce('Deleted savefile.');
    },
    onDeleteSaves: (saveKeys) => {
      const res = workspaceStorage.deleteSaves(saveKeys);
      if (res.deletedCount === 0) return;
      for (const key of saveKeys) historyStorage.clearSave(key).catch(() => {});
      loadSaveIntoRuntime(workspaceStorage.getActiveSave());
      filesUI.render(workspaceStorage.getWorkspace(), `Deleted ${res.deletedCount}`);
      announce(`Deleted ${res.deletedCount} savefiles.`);
    },
    onReorderSave: (saveKey, targetIndex) => {
      if (!workspaceStorage.reorderSave(saveKey, targetIndex)) return;
      filesUI.render(workspaceStorage.getWorkspace(), 'Reordered');
    },
    onImportJson: (jsonText) => {
      const imported = workspaceStorage.importSaveFromJsonText(jsonText);
      loadSaveIntoRuntime(imported);
      filesUI.render(workspaceStorage.getWorkspace(), 'Imported');
      announce(`Imported savefile ${imported.name} (${imported.buildings.length} buildings).`);
    },
    onAnnounce: (msg) => announce(msg),
  },
});

const generatorUI = createGeneratorPanelController({
  inputCountRange: document.getElementById('input-rand-count-range'),
  inputCountNum: document.getElementById('input-rand-count-num'),
  inputDist: document.getElementById('input-rand-dist'),
  normalParamsRow: document.getElementById('normal-params-row'),
  inputMean: document.getElementById('input-rand-mean'),
  inputStdDev: document.getElementById('input-rand-stddev'),
  inputMinH: document.getElementById('input-rand-min-h'),
  inputMaxH: document.getElementById('input-rand-max-h'),
  inputTwoLayers: document.getElementById('input-rand-two-layers'),
  inputSeed: document.getElementById('input-rand-seed'),
  btnNewSeed: document.getElementById('btn-new-seed'),
  btnGenerate: document.getElementById('btn-apply-rand'),
  onGenerate: (nextCfg) => {
    confirmIfCustomized({
      title: 'Generate new skyline?',
      description:
        'You have added or customized buildings in this savefile. Generating a new skyline will replace them.',
      confirmLabel: 'Generate',
      onConfirm: () => {
        Object.assign(randomConfig, nextCfg);
        runSeededRandomize(false);
      },
    });
  },
});

const listUI = createBuildingListController({
  countEl: document.getElementById('building-count'),
  listContainerEl: document.getElementById('building-list-container'),
  emptyEl: document.getElementById('list-empty-state'),
  searchInputEl: document.getElementById('input-building-search'),
  btnClearSearch: document.getElementById('btn-clear-search'),
  filterBtns: [...document.querySelectorAll('[data-layer-filter]')],
  allModeRowEl: document.getElementById('all-mode-row'),
  allModeBtns: [...document.querySelectorAll('[data-all-mode]')],
  btnClearAll: document.getElementById('btn-clear-all'),
  initialPrefs,
  onPrefsChange: (patch) => uiPrefs.update(patch),
  onSelect: (key) => selectBuilding(key, { ensureVisible: true, openEditor: true }),
  onDelete: (key) => removeBuildingByKey(key),
  onToggleHidden: (key) => {
    const b = store.getByKey(key);
    if (!b) return;
    store.update(key, { hidden: !b.hidden });
    markBuildingsChanged({ label: `${b.hidden ? 'Show' : 'Hide'} ${b.name}` });
    syncAllViews();
    announce(`${b.hidden ? 'Shown' : 'Hidden'} ${b.name}.`);
  },
  onToggleLocked: (key) => {
    const b = store.getByKey(key);
    if (!b) return;
    store.update(key, { locked: !b.locked });
    markBuildingsChanged({ label: `${b.locked ? 'Unlock' : 'Lock'} ${b.name}` });
    syncAllViews();
    announce(`${b.locked ? 'Unlocked' : 'Locked'} ${b.name}.`);
  },
  onContextMenu: (b, e) => openBuildingContextMenu(b, e.clientX, e.clientY),
  onRequestClearAll: () => dialogs.openClearConfirm(store.getAll().length),
});

const settingsUI = createSettingsDialogController({
  dialogEl: document.getElementById('settings-dialog'),
  btnClose: document.getElementById('btn-close-settings'),
  btnDone: document.getElementById('btn-done-settings'),
  btnResetPrefs: document.getElementById('btn-reset-prefs'),
  btnClearHistory: document.getElementById('btn-clear-history'),
  btnSettingsAbout: document.getElementById('btn-settings-about'),
  btnSettingsShortcuts: document.getElementById('btn-settings-shortcuts'),
  btnSettingsTour: document.getElementById('btn-settings-tour'),
  themeBtns: [...document.querySelectorAll('[data-theme-choice]')],
  systemHintEl: document.getElementById('settings-system-hint'),
  selectBackdrop: document.getElementById('settings-backdrop'),
  selectCompass: document.getElementById('settings-compass'),
  selectLayout: document.getElementById('settings-layout'),
  inputDefaultOccH: document.getElementById('settings-default-occ-h'),
  inputDefaultMechH: document.getElementById('settings-default-mech-h'),
  selectDefaultMechStyle: document.getElementById('settings-default-mech-style'),
  selectZonePositionMode: document.getElementById('settings-zone-position-mode'),
  inputInheritZone: document.getElementById('settings-inherit-zone'),
  inputHighContrast: document.getElementById('settings-high-contrast'),
  inputFocusMode: document.getElementById('settings-focus-mode'),
  inputCrispFloors: document.getElementById('settings-crisp-floors'),
  inputHoverCallouts: document.getElementById('settings-hover-callouts'),
  inputShowFps: document.getElementById('settings-show-fps'),
  onChangePrefs: (patch) => {
    const next = uiPrefs.update(patch);
    applyThemeMeta(next.theme);
    applyA11yPrefs(next);
    updateCompassHud();
    syncFpsHud();
    if (patch.layoutMode) {
      panelState.windows.sidebar.mode = patch.layoutMode;
      panelState.windows.editor.mode = patch.layoutMode;
      panelState.windows.sidebar.x = null;
      panelState.windows.sidebar.y = null;
      panelState.windows.editor.x = null;
      panelState.windows.editor.y = null;
      uiPrefs.update({ windows: panelState.windows });
      syncPanelLayout();
    }
    settingsUI.sync(next, systemDarkMq.matches);
    syncAllViews();
    requestRender();
  },
  onResetPrefs: () => {
    const next = uiPrefs.reset();
    commands.clearZoneMemory();
    applyThemeMeta(next.theme);
    applyA11yPrefs(next);
    updateCompassHud();
    syncFpsHud();
    panelState.windows = {
      sidebar: { ...next.windows.sidebar },
      editor: { ...next.windows.editor },
    };
    panelState.sidebarOpen = !isMobilePortrait();
    panelState.editorOpen = false;
    setSidebarTab(next.sidebarTab, false);
    listUI.applyPrefs(next);
    syncPanelLayout();
    settingsUI.sync(next, systemDarkMq.matches);
    syncAllViews();
    requestRender();
    announce('Reset UI preferences to defaults.');
  },
  onClearHistory: () => {
    const active = workspaceStorage.getActiveSave();
    timeline.reset(store.getAll(), 'History Cleared');
    if (active?.key) historyStorage.clearSave(active.key).catch(() => {});
    syncTimelineButtons();
    announce('Cleared timeline history for active savefile.');
  },
  onOpenAbout: () => dialogs.openChangelog(),
  onOpenShortcuts: () => dialogs.openShortcuts(DEFAULT_KEYBINDINGS),
  onStartTour: () => quickTour.start(),
});

const editorUI = createBuildingEditorController({
  panelEl: document.getElementById('building-editor-panel'),
  titleEl: document.getElementById('editor-title'),
  editorSection: document.getElementById('editor-section'),
  emptySelection: document.getElementById('empty-selection'),
  inputName: document.getElementById('input-name'),
  btnRerollName: document.getElementById('btn-reroll-name'),
  metricArchHeightEl: document.getElementById('metric-arch-height'),
  metricTipEl: document.getElementById('metric-tip'),
  metricRoofEl: document.getElementById('metric-roof'),
  metricTopFloorEl: document.getElementById('metric-top-floor'),
  metricFloorsInclEl: document.getElementById('metric-floors-incl'),
  metricFloorsExclEl: document.getElementById('metric-floors-excl'),
  btnLayerFg: document.getElementById('btn-layer-fg'),
  btnLayerBg: document.getElementById('btn-layer-bg'),
  inputWidthRange: document.getElementById('input-width-range'),
  inputWidthNum: document.getElementById('input-width-num'),
  btnSiteWidthLock: document.getElementById('btn-site-width-lock'),
  inputXNum: document.getElementById('input-x-num'),
  toneSwatchesEl: document.getElementById('tone-swatches'),
  inputCustomTone: document.getElementById('input-custom-tone'),
  customToneHexEl: document.getElementById('custom-tone-hex'),
  customToneClampedEl: document.getElementById('custom-tone-clamped-note'),
  structLargestWidthEl: document.getElementById('struct-largest-width'),
  structSiteWidthEl: document.getElementById('struct-site-width'),
  structSetbacksEl: document.getElementById('struct-setbacks'),
  zoneHighlightBarEl: document.getElementById('zone-highlight-bar'),
  zoneHighlightNameEl: document.getElementById('zone-highlight-name'),
  btnClearZoneHighlight: document.getElementById('btn-clear-zone-highlight'),
  btnAddTaperGroup: document.getElementById('btn-add-taper-group'),
  taperGroupsListEl: document.getElementById('taper-groups-list'),
  taperGroupsEmptyEl: document.getElementById('taper-groups-empty'),
  bhElevBadgeEl: document.getElementById('bh-elev-badge'),
  inputBhHeight: document.getElementById('input-bh-height'),
  inputBhWidth: document.getElementById('input-bh-width'),
  inputBhOffset: document.getElementById('input-bh-offset'),
  btnBhLeft: document.getElementById('btn-bh-left'),
  btnBhCenter: document.getElementById('btn-bh-center'),
  btnBhRight: document.getElementById('btn-bh-right'),
  inputBhApex: document.getElementById('input-bh-apex'),
  inputBhIntegrateEq: document.getElementById('input-bh-integrate-eq'),
  bhIntFloorsRow: document.getElementById('bh-int-floors-row'),
  inputBhIntFloors: document.getElementById('input-bh-int-floors'),
  bhIntFloorsHint: document.getElementById('bh-int-floors-hint'),
  bhTaperRow: document.getElementById('bh-taper-row'),
  inputBhTaperL: document.getElementById('input-bh-taper-l'),
  inputBhTaperR: document.getElementById('input-bh-taper-r'),
  btnAddZone: document.getElementById('btn-add-zone'),
  btnAddMech: document.getElementById('btn-add-mech'),
  selectAddZoneKind: document.getElementById('select-add-zone-kind'),
  zonesListEl: document.getElementById('zones-list'),
  getHighlightedZoneKey: () => highlightedZoneKey,
  getZonePositionMode: () => uiPrefs.get().defaults.zonePositionMode || 'align',
  btnDuplicate: document.getElementById('btn-duplicate'),
  btnRemove: document.getElementById('btn-remove'),
  btnClose: document.getElementById('btn-close-editor'),
  btnExpand: document.getElementById('btn-editor-expand'),
  callbacks: {
    onHighlightZone: (zoneKey) => {
      highlightedZoneKey = zoneKey || null;
      syncAllViews();
    },
    onAddTaperGroup: () => {
      if (!selectedBuildingKey) return;
      const cur = store.getByKey(selectedBuildingKey);
      if (cur?.locked) {
        announce(`${cur.name} is locked. Unlock it before editing.`);
        return;
      }
      store.addTaperGroup(selectedBuildingKey, {});
      store.update(selectedBuildingKey, { userEdited: true });
      markBuildingsChanged({ label: `Add Taper Set` });
      syncAllViews();
    },
    onUpdateTaperGroup: (groupKey, patch) => {
      if (!selectedBuildingKey) return;
      const cur = store.getByKey(selectedBuildingKey);
      if (cur?.locked) {
        announce(`${cur.name} is locked. Unlock it before editing.`);
        return;
      }
      store.updateTaperGroup(selectedBuildingKey, groupKey, patch);
      store.update(selectedBuildingKey, { userEdited: true });
      markBuildingsChanged({ label: `Edit Taper Set` });
      syncAllViews();
    },
    onRemoveTaperGroup: (groupKey) => {
      if (!selectedBuildingKey) return;
      const cur = store.getByKey(selectedBuildingKey);
      if (cur?.locked) {
        announce(`${cur.name} is locked. Unlock it before editing.`);
        return;
      }
      store.removeTaperGroup(selectedBuildingKey, groupKey);
      store.update(selectedBuildingKey, { userEdited: true });
      markBuildingsChanged({ label: `Remove Taper Set` });
      syncAllViews();
    },
    onAssignTaperGroup: (groupKey, { includeLobby = false } = {}) => {
      if (!selectedBuildingKey) return;
      const cur = store.getByKey(selectedBuildingKey);
      if (cur?.locked) {
        announce(`${cur.name} is locked. Unlock it before editing.`);
        return;
      }
      store.assignTaperGroupToZones(selectedBuildingKey, groupKey, { includeLobby });
      store.update(selectedBuildingKey, { userEdited: true });
      markBuildingsChanged({ label: `Assign Taper Set` });
      syncAllViews();
      announce(
        includeLobby
          ? 'Applied Taper Set to all zones including Lobby.'
          : 'Applied Taper Set to all zones above Lobby.'
      );
    },
    onUpdate: (patch) => {
      if (!selectedBuildingKey) return;
      const cur = store.getByKey(selectedBuildingKey);
      if (cur?.locked) {
        announce(`${cur.name} is locked. Unlock it before editing.`);
        return;
      }
      store.update(selectedBuildingKey, { ...patch, userEdited: true });
      markBuildingsChanged({ label: `Edit ${cur?.name || 'Building'}` });
      syncAllViews();
    },
    onSync: () => syncAllViews(),
    onRerollName: () => {
      if (!selectedBuildingKey) return;
      const cur = store.getByKey(selectedBuildingKey);
      if (cur?.locked) {
        announce(`${cur.name} is locked. Unlock it before renaming.`);
        return;
      }
      const existingNames = new Set(store.getAll().map((b) => b.name));
      const nextName = generateBuildingName({ existingNames });
      store.update(selectedBuildingKey, { name: nextName, hasCustomName: false, userEdited: true });
      markBuildingsChanged({ label: `Reroll Name` });
      syncAllViews();
      announce(`Renamed building to ${nextName}.`);
    },
    onAddZone: (kind) => {
      if (!selectedBuildingKey) return;
      if (addInheritedZoneToBuilding(selectedBuildingKey, kind)) {
        announce(kind === 'mechanical' ? 'Added mechanical floor zone.' : 'Added occupied floor zone.');
      }
    },
    onUpdateZone: (zoneKey, patch) => {
      if (!selectedBuildingKey) return;
      const cur = store.getByKey(selectedBuildingKey);
      if (cur?.locked) {
        announce(`${cur.name} is locked. Unlock it before editing.`);
        return;
      }
      const updated = store.updateZone(selectedBuildingKey, zoneKey, patch);
      if (updated) {
        store.update(selectedBuildingKey, { userEdited: true });
      }
      const editedZone = updated?.zones?.find((z) => z.key === zoneKey);
      if (editedZone) rememberZoneTemplate(selectedBuildingKey, editedZone);
      markBuildingsChanged({ label: `Edit ${cur?.name || 'Building'} Zone` });
      syncAllViews();
    },
    onMoveZone: (zoneKey, delta) => {
      if (!selectedBuildingKey) return;
      const cur = store.getByKey(selectedBuildingKey);
      if (cur?.locked) {
        announce(`${cur.name} is locked. Unlock it before editing.`);
        return;
      }
      if (store.moveZone(selectedBuildingKey, zoneKey, delta)) {
        store.update(selectedBuildingKey, { userEdited: true });
        markBuildingsChanged({ label: `Reorder ${cur?.name || 'Building'} Zone` });
        syncAllViews();
      }
    },
    onRemoveZone: (zoneKey, label) => {
      if (!selectedBuildingKey) return;
      const cur = store.getByKey(selectedBuildingKey);
      if (cur?.locked) {
        announce(`${cur.name} is locked. Unlock it before editing.`);
        return;
      }
      if (store.removeZone(selectedBuildingKey, zoneKey)) {
        store.update(selectedBuildingKey, { userEdited: true });
        markBuildingsChanged({ label: `Remove ${label}` });
        syncAllViews();
        announce(`Removed ${label}.`);
      }
    },
    onDuplicate: () => {
      if (selectedBuildingKey) duplicateBuildingByKey(selectedBuildingKey);
    },
    onRemove: () => removeBuildingByKey(selectedBuildingKey),
    onRequestClose: () => {
      setWindowOpen('editor', false);
    },
    onToggleExpand: () => {
      panelState.sheetExpanded = !panelState.sheetExpanded;
      syncPanelLayout();
    },
  },
});

// Explicit canvas interaction state machine
const interaction = createInteractionController(canvas, {
  store,
  getCamera: () => camera,
  setCamera: (next) => {
    camera = next;
  },
  getSelectedKey: () => selectedBuildingKey,
  onSelectBuilding: (key, opts) => selectBuilding(key, opts),
  getActiveEditorTab: () => editorUI.getActiveTab(),
  getHighlightedZoneKey: () => highlightedZoneKey,
  getBottomInset: () => getBottomInset(),
  isMeasureMode: () => measureMode,
  onMeasurementChange: (m) => {
    activeMeasurement = m;
    requestRender();
  },
  onLockedAttempt: (b) => announce(`${b.name} is locked. Unlock it before editing.`),
  onDragStart: (label) => {
    timeline.beginTransaction(label);
  },
  onDragEnd: (mutated) => {
    if (mutated) {
      timeline.commitTransaction(store.getAll(), { selectedBuildingKey });
      syncTimelineButtons();
      persistTimelineAsync();
    } else {
      timeline.cancelTransaction();
    }
  },
  onBuildingMutated: (opts = {}) => {
    markBuildingsChanged({ recordHistory: opts.recordHistory !== false });
    syncAllViews();
  },
  onAddAtWorldX: (worldX) => addBuildingAt(worldX),
  onRemoveSelected: () => removeBuildingByKey(selectedBuildingKey),
  onResetView: () => reframeDefault(),
  onZoomStep: (delta) => applyZoom(roundTo(camera.zoom + delta, 2)),
  onContextMenu: (info) => openCanvasContextMenu(info),
  onRender: () => requestRender(),
  onHudUpdate: () => updateHudReadouts(),
});

// Topbar & Sidebar shell bindings
btnVersion.addEventListener('click', () => dialogs.openChangelog());
btnAddBuilding.addEventListener('click', () => addBuildingAt(null));
btnRandomize.addEventListener('click', () => {
  confirmIfCustomized({
    title: 'Randomize skyline?',
    description:
      'You have added or customized buildings in this savefile. Randomizing will replace them.',
    confirmLabel: 'Randomize',
    onConfirm: () => {
      Object.assign(randomConfig, generatorUI.readConfig());
      runSeededRandomize(true);
    },
  });
});
btnResetSkyline.addEventListener('click', () => {
  confirmIfCustomized({
    title: 'Restore default skyline?',
    description:
      'You have added or customized buildings in this savefile. Restoring the default skyline will replace them.',
    confirmLabel: 'Restore Default',
    onConfirm: () => {
      store.replaceAll(createDefaultSkyline());
      selectedBuildingKey = null;
      markBuildingsChanged({ customized: false });
      reframeDefault();
      syncAllViews();
      announce('Restored default daytime skyline.');
    },
  });
});

btnZoomOut.addEventListener('click', () => applyZoom(roundTo(camera.zoom - 0.2, 2)));
btnZoomIn.addEventListener('click', () => applyZoom(roundTo(camera.zoom + 0.2, 2)));
btnZoom1x.addEventListener('click', () => applyZoom(1.0));
btnZoom2x.addEventListener('click', () => applyZoom(2.0));
btnResetView.addEventListener('click', () => reframeDefault());
zoomSlider.addEventListener('input', () => applyZoom(Number(zoomSlider.value)));

// Per-Window Dock / Float / Hide / Drag + First-Time Hide Reminder
const hideToastEl = document.getElementById('hide-reminder-toast');
const btnDismissHideToast = document.getElementById('btn-dismiss-hide-toast');
let hideToastTimer = null;

function showHideReminderOnce() {
  if (isMobilePortrait() || !hideToastEl || uiPrefs.get().hideReminderSeen) return;
  uiPrefs.update({ hideReminderSeen: true });
  hideToastEl.hidden = false;
  if (hideToastTimer) clearTimeout(hideToastTimer);
  hideToastTimer = setTimeout(() => {
    hideToastEl.hidden = true;
  }, 6000);
}

btnDismissHideToast?.addEventListener('click', () => {
  if (hideToastTimer) {
    clearTimeout(hideToastTimer);
    hideToastTimer = null;
  }
  if (hideToastEl) hideToastEl.hidden = true;
});

function setWindowOpen(winKey, nextOpen) {
  const isSidebar = winKey === 'sidebar';
  const wasOpen = isSidebar ? panelState.sidebarOpen : panelState.editorOpen;
  if (isSidebar) {
    panelState.sidebarOpen = nextOpen;
    if (nextOpen && isMobilePortrait()) panelState.editorOpen = false;
  } else {
    panelState.editorOpen = nextOpen;
    if (nextOpen && isMobilePortrait()) panelState.sidebarOpen = false;
  }
  panelState.windows[winKey].open = nextOpen;
  if (!isMobilePortrait()) {
    uiPrefs.update({ windows: { [winKey]: { open: nextOpen } } });
    if (wasOpen && !nextOpen) showHideReminderOnce();
  }
  syncPanelLayout({ shiftMobileCamera: true });
}

function toggleWindowMode(winKey) {
  const win = panelState.windows[winKey];
  win.mode = win.mode === 'docked' ? 'floating' : 'docked';
  if (win.mode === 'docked') {
    win.x = null;
    win.y = null;
  }
  uiPrefs.update({ windows: { [winKey]: { ...win } } });
  syncPanelLayout();
  announce(
    `${winKey === 'sidebar' ? 'Outliner' : 'Building Editor'} ${
      win.mode === 'docked' ? 'docked' : 'floating'
    }.`
  );
}

function resetWindowLayout() {
  panelState.sidebarOpen = !isMobilePortrait();
  panelState.windows.sidebar = { open: panelState.sidebarOpen, mode: 'docked', x: null, y: null };
  panelState.windows.editor = { open: panelState.editorOpen, mode: 'docked', x: null, y: null };
  uiPrefs.update({ windows: panelState.windows });
  syncPanelLayout();
  announce('Reset all windows to default docked layout.');
}

function bringFloatingToFront(panelEl) {
  sidebarPanelEl.classList.toggle('is-front', panelEl === sidebarPanelEl);
  editorUI.panelEl.classList.toggle('is-front', panelEl === editorUI.panelEl);
}

function makeFloatingWindowDraggable(panelEl, handleEl, winKey) {
  if (!panelEl || !handleEl) return;
  let dragging = false;
  let dragPointerId = null;
  let startPtrX = 0;
  let startPtrY = 0;
  let startLeft = 0;
  let startTop = 0;

  panelEl.addEventListener('pointerdown', () => {
    if (panelState.windows[winKey].mode === 'floating') bringFloatingToFront(panelEl);
  });

  handleEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || isMobilePortrait()) return;
    if (panelState.windows[winKey].mode !== 'floating') return;
    if (e.target.closest('button, input, select, a')) return;

    dragging = true;
    dragPointerId = e.pointerId;
    bringFloatingToFront(panelEl);
    const stageRect = stage.getBoundingClientRect();
    const panelRect = panelEl.getBoundingClientRect();
    startPtrX = e.clientX;
    startPtrY = e.clientY;
    startLeft = panelRect.left - stageRect.left;
    startTop = panelRect.top - stageRect.top;

    panelEl.classList.add('is-dragging', 'is-dragged');
    panelEl.style.left = `${Math.round(startLeft)}px`;
    panelEl.style.top = `${Math.round(startTop)}px`;
    handleEl.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  handleEl.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== dragPointerId) return;
    const stageRect = stage.getBoundingClientRect();
    const panelRect = panelEl.getBoundingClientRect();
    const nextLeft = clamp(
      startLeft + (e.clientX - startPtrX),
      4,
      Math.max(4, stageRect.width - panelRect.width - 4)
    );
    const nextTop = clamp(
      startTop + (e.clientY - startPtrY),
      4,
      Math.max(4, stageRect.height - 64)
    );
    panelEl.style.left = `${Math.round(nextLeft)}px`;
    panelEl.style.top = `${Math.round(nextTop)}px`;
  });

  const finishDrag = (e) => {
    if (!dragging || e.pointerId !== dragPointerId) return;
    dragging = false;
    dragPointerId = null;
    panelEl.classList.remove('is-dragging');
    try {
      handleEl.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (isMobilePortrait() || panelState.windows[winKey].mode !== 'floating') return;
    const x = Math.round(Number.parseFloat(panelEl.style.left) || 0);
    const y = Math.round(Number.parseFloat(panelEl.style.top) || 0);
    panelState.windows[winKey].x = x;
    panelState.windows[winKey].y = y;
    uiPrefs.update({ windows: { [winKey]: { x, y } } });
  };

  handleEl.addEventListener('pointerup', finishDrag);
  handleEl.addEventListener('pointercancel', finishDrag);
}

makeFloatingWindowDraggable(
  sidebarPanelEl,
  sidebarPanelEl.querySelector('.sidebar-top-tabs'),
  'sidebar'
);
makeFloatingWindowDraggable(
  editorUI.panelEl,
  editorUI.panelEl.querySelector('.panel-header'),
  'editor'
);

btnToggleSidebar.addEventListener('click', () => {
  setWindowOpen('sidebar', !panelState.sidebarOpen);
});

btnCloseSidebar.addEventListener('click', () => {
  setWindowOpen('sidebar', false);
});

btnSidebarMode?.addEventListener('click', () => toggleWindowMode('sidebar'));
btnEditorMode?.addEventListener('click', () => toggleWindowMode('editor'));

// Classic UI View Dropdown Menu
const btnViewMenu = document.getElementById('btn-view-menu');
const viewMenuEl = document.getElementById('view-menu-dropdown');

function closeViewMenu() {
  if (!viewMenuEl || viewMenuEl.hidden) return;
  viewMenuEl.hidden = true;
  btnViewMenu?.setAttribute('aria-expanded', 'false');
}

btnViewMenu?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!viewMenuEl) return;
  const open = viewMenuEl.hidden;
  viewMenuEl.hidden = !open;
  btnViewMenu.setAttribute('aria-expanded', String(open));
  if (open) {
    const r = btnViewMenu.getBoundingClientRect();
    viewMenuEl.style.top = `${Math.round(r.bottom + 4)}px`;
    viewMenuEl.style.left = `${Math.round(Math.min(window.innerWidth - 248, r.left))}px`;
  }
});

document.addEventListener('pointerdown', (e) => {
  if (!viewMenuEl || viewMenuEl.hidden) return;
  if (!viewMenuEl.contains(e.target) && e.target !== btnViewMenu) closeViewMenu();
});
window.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Escape' && viewMenuEl && !viewMenuEl.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeViewMenu();
    }
  },
  true
);

document.getElementById('vm-sidebar-toggle')?.addEventListener('click', () => {
  setWindowOpen('sidebar', !panelState.sidebarOpen);
});
document.getElementById('vm-sidebar-mode')?.addEventListener('click', () => {
  toggleWindowMode('sidebar');
});
document.getElementById('vm-editor-toggle')?.addEventListener('click', () => {
  setWindowOpen('editor', !panelState.editorOpen);
});
document.getElementById('vm-editor-mode')?.addEventListener('click', () => {
  toggleWindowMode('editor');
});
document.getElementById('vm-open-files')?.addEventListener('click', () => {
  setWindowOpen('sidebar', true);
  setSidebarTab('files');
  closeViewMenu();
});
document.getElementById('vm-reset-windows')?.addEventListener('click', () => {
  resetWindowLayout();
  closeViewMenu();
});
document.getElementById('vm-toggle-fps')?.addEventListener('click', () => {
  toggleFpsCounter();
  closeViewMenu();
});
document.getElementById('vm-toggle-measure')?.addEventListener('click', () => {
  toggleMeasureMode();
  closeViewMenu();
});
document.getElementById('vm-toggle-trace')?.addEventListener('click', () => {
  toggleTracePanel();
  closeViewMenu();
});
document.getElementById('vm-start-tour')?.addEventListener('click', () => {
  closeViewMenu();
  quickTour.start();
});

// Factory Reset All (Settings + Delete ALL Browser Savefiles)
document.getElementById('btn-factory-reset')?.addEventListener('click', () => {
  document.getElementById('settings-dialog')?.close();
  dialogs.openReplaceConfirm({
    title: 'Reset everything to factory defaults?',
    description:
      'This will delete ALL browser savefiles, reset all settings and UI preferences, and restore the default skyline.',
    confirmLabel: 'Reset Everything',
    onConfirm: () => {
      workspaceStorage.resetAll();
      historyStorage.clearAll().catch(() => {});
      const freshPrefs = uiPrefs.reset();
      commands.clearZoneMemory();
      applyThemeMeta(freshPrefs.theme);
      updateCompassHud();
      syncFpsHud();
      panelState.windows = {
        sidebar: { ...freshPrefs.windows.sidebar },
        editor: { ...freshPrefs.windows.editor },
      };
      panelState.sidebarOpen = !isMobilePortrait();
      panelState.editorOpen = false;
      setSidebarTab(freshPrefs.sidebarTab, false);
      listUI.applyPrefs(freshPrefs);
      loadSaveIntoRuntime(workspaceStorage.getActiveSave());
      filesUI.render(workspaceStorage.getWorkspace(), 'Reset');
      syncPanelLayout();
      reframeDefault();
      settingsUI.sync(freshPrefs, systemDarkMq.matches);
      announce('Reset all settings and savefiles to factory defaults.');
    },
  });
});

btnOpenSettings.addEventListener('click', () => {
  settingsUI.open(uiPrefs.get(), systemDarkMq.matches);
});

systemDarkMq.addEventListener('change', () => {
  settingsUI.sync(uiPrefs.get(), systemDarkMq.matches);
  requestRender();
});

window.addEventListener('storage', (e) => {
  if (e.key === 'color-scheme') {
    const nextTheme = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
    const next = uiPrefs.update({ theme: nextTheme });
    applyThemeMeta(next.theme);
    settingsUI.sync(next, systemDarkMq.matches);
    syncAllViews();
    requestRender();
  }
});

btnSidebarExpand.addEventListener('click', () => {
  panelState.sheetExpanded = !panelState.sheetExpanded;
  syncPanelLayout();
});

tabBuildings?.addEventListener('click', () => setSidebarTab('buildings'));
tabFiles?.addEventListener('click', () => setSidebarTab('files'));
tabGenerate?.addEventListener('click', () => setSidebarTab('generate'));

btnToggleEditor.addEventListener('click', () => {
  setWindowOpen('editor', !panelState.editorOpen);
});

// Universal Rich Tooltips across Classic & Ribbon UIs
const tooltipController = createTooltipController({
  onHoverChange: (info) => {
    window.dispatchEvent(new CustomEvent('skyline-tooltip-hover', { detail: info }));
  },
});
window.__skylineTooltips = tooltipController;

// Real Interactive Spotlight Quick Tour / Walkthrough
const isRibbonUi = Boolean(document.getElementById('ribbon-chrome'));
const quickTour = createQuickTourController({
  getSteps: () => [
    {
      selector: '#canvas-viewport',
      placement: 'center',
      title: 'Welcome to Skyline Studio',
      body: 'Skyline Studio is a 1:1 metric architectural skyline design tool. Compose city skylines up to 1 km tall, sculpt multi-zone towers with lobbies, occupied stories, and mechanical floors, and explore procedural urban silhouettes.',
    },
    {
      selector: '#canvas-viewport',
      placement: 'center',
      title: '1:1 Metric Elevation Canvas',
      body: 'Every meter equals 1 CSS pixel at 1× scale. Scroll to zoom 1×–2×, drag empty sky to pan, double-click sky to place a tower, or right-click anywhere for quick actions.',
    },
    {
      selector: '#btn-add-building',
      placement: 'bottom',
      title: 'Add New Towers',
      body: 'Click here anytime to add a multi-zone building with a compulsory roof bulkhead onto the skyline.',
    },
    {
      selector: '#workspace-sidebar',
      placement: 'right',
      title: 'Searchable Buildings Outliner',
      body: 'Search towers by name, filter Foreground/Background layers, switch between Tree & Divided views, or float & drag this window anywhere.',
      beforeShow: () => {
        if (!panelState.sidebarOpen) setWindowOpen('sidebar', true);
        setSidebarTab('buildings', false);
      },
    },
    {
      selector: isRibbonUi ? '#btn-file-start' : '#tab-files',
      placement: 'bottom',
      title: 'Autosaved Files & Exports',
      body: isRibbonUi
        ? 'Click the File Start Menu to switch between browser savefiles, toggle autosave, or export JSON, XML, and Workspace ZIP archives.'
        : 'Open the Files tab to manage multiple autosaved browser savefiles or export your skyline as JSON, XML, or a full Workspace ZIP.',
    },
    {
      selector: '#btn-toggle-editor',
      placement: 'bottom',
      title: 'Multi-Zone Building Editor',
      body: 'Click any tower (or toggle Editor) to edit width, facade tone, roof bulkhead, and vertical Occupied & Mechanical zones. Float it to drag anywhere.',
    },
    {
      selector: '#btn-open-settings',
      placement: 'bottom',
      title: 'Theme, Compass & Defaults',
      body: 'Configure Light/Dark themes, Slate Dusk backdrop, East–West compass orientation, zone inheritance defaults, or replay this Quick Tour anytime.',
    },
  ],
  onFinish: () => {
    uiPrefs.update({ onboardingDone: true });
  },
});

function getPanelsModeLabel() {
  const sFloat = panelState.windows.sidebar.mode === 'floating';
  const eFloat = panelState.windows.editor.mode === 'floating';
  if (sFloat && eFloat) return 'Floating';
  if (!sFloat && !eFloat) return 'Docked';
  return 'Mixed';
}

function toggleAllPanelsMode() {
  const nextMode = getPanelsModeLabel() === 'Floating' ? 'docked' : 'floating';
  panelState.windows.sidebar.mode = nextMode;
  panelState.windows.editor.mode = nextMode;
  if (nextMode === 'docked') {
    panelState.windows.sidebar.x = null;
    panelState.windows.sidebar.y = null;
    panelState.windows.editor.x = null;
    panelState.windows.editor.y = null;
  }
  uiPrefs.update({ layoutMode: nextMode, windows: panelState.windows });
  syncPanelLayout();
  resizeCanvas(false);
  announce(`Panels switched to ${nextMode} mode.`);
}

// Docked & floating panel drag-resize handles
function attachPanelResizeHandle(handleEl, windowKey, edge) {
  if (!handleEl) return;
  let activePointerId = null;
  let startX = 0;
  let startY = 0;
  let startW = 0;
  let startH = 0;
  const panelEl = windowKey === 'sidebar' ? sidebarPanelEl : editorUI.panelEl;

  handleEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || isMobilePortrait()) return;
    e.preventDefault();
    e.stopPropagation();
    activePointerId = e.pointerId;
    handleEl.setPointerCapture?.(e.pointerId);
    const rect = panelEl.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    startW = rect.width;
    startH = rect.height;
    panelEl.classList.add('is-resizing');
  });

  handleEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const rawW = edge === 'left' ? startW - dx : startW + dx;
    const win = panelState.windows[windowKey];
    const isFloating = win.mode === 'floating';
    const rawH = isFloating && edge === 'corner' ? startH + dy : win.height;
    const clamped = clampPanelSize({ width: rawW, height: rawH });
    win.width = clamped.width;
    if (isFloating && edge === 'corner') win.height = clamped.height;
    syncPanelLayout();
    resizeCanvas(false);
  });

  const finishResize = (e) => {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    panelEl.classList.remove('is-resizing');
    uiPrefs.update({ windows: panelState.windows });
  };
  handleEl.addEventListener('pointerup', finishResize);
  handleEl.addEventListener('pointercancel', finishResize);
}

attachPanelResizeHandle(document.getElementById('sidebar-resize-handle'), 'sidebar', 'right');
attachPanelResizeHandle(document.getElementById('editor-resize-handle'), 'editor', 'left');

function triggerBlobDownload(blob, filename) {
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getExportRenderFlags() {
  const p = uiPrefs.get();
  return {
    backdrop: getEffectiveBackdrop(),
    isDusk: getEffectiveBackdrop() === 'dusk',
    crispFloorLines: Boolean(p.experimental?.crispFloorLines),
    highContrast: Boolean(p.accessibility?.highContrast || systemHighContrastMq.matches),
  };
}

async function exportSelectedBuildingPng(targetBuilding = null) {
  const b = targetBuilding || (selectedBuildingKey ? store.getByKey(selectedBuildingKey) : null);
  if (!b) {
    announce('Select a building first to export as PNG.');
    return;
  }
  const blob = await exportBuildingToPngBlob(b, getExportRenderFlags());
  if (blob) {
    triggerBlobDownload(blob, `${slugifyFilename(b.name)}-1to1.png`);
    announce(`Exported ${b.name} as 1:1 PNG.`);
  }
}

function exportSelectedBuildingSvg(targetBuilding = null) {
  const b = targetBuilding || (selectedBuildingKey ? store.getByKey(selectedBuildingKey) : null);
  if (!b) {
    announce('Select a building first to export as SVG.');
    return;
  }
  const svg = exportBuildingToSvg(b, getExportRenderFlags());
  if (svg) {
    triggerBlobDownload(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `${slugifyFilename(b.name)}-1to1.svg`
    );
    announce(`Exported ${b.name} as 1:1 SVG.`);
  }
}

async function exportSkylineMapPng() {
  const save = workspaceStorage.getActiveSave();
  const res = await exportSkylineMapToPngBlob(store.getAll(), getExportRenderFlags());
  if (res?.blob) {
    triggerBlobDownload(res.blob, `${slugifyFilename(save?.name || 'skyline')}-skyline-1to1.png`);
    announce(
      res.clamped
        ? `Exported skyline map PNG (${res.width}×${res.height} px, clamped to 16384 px limit).`
        : `Exported skyline map as 1:1 PNG (${res.width}×${res.height} px).`
    );
  }
}

function closeExportSubmenu() {
  const submenu = document.getElementById('export-submenu');
  const toggle = document.getElementById('btn-export-menu');
  if (submenu) submenu.hidden = true;
  if (toggle) toggle.setAttribute('aria-expanded', 'false');
}

document.getElementById('btn-export-bldg-png')?.addEventListener('click', () => {
  closeExportSubmenu();
  exportSelectedBuildingPng().catch(() => announce('Could not export the building PNG.'));
});
document.getElementById('btn-export-bldg-svg')?.addEventListener('click', () => {
  closeExportSubmenu();
  exportSelectedBuildingSvg();
});
document.getElementById('btn-export-map-png')?.addEventListener('click', () => {
  closeExportSubmenu();
  exportSkylineMapPng().catch(() => announce('Could not export the skyline PNG.'));
});

function toggleMeasureMode(force = null) {
  measureMode = force !== null ? Boolean(force) : !measureMode;
  if (!measureMode) {
    activeMeasurement = null;
  }
  const vmBtn = document.getElementById('vm-toggle-measure');
  if (vmBtn) vmBtn.setAttribute('aria-pressed', String(measureMode));
  canvas.style.cursor = measureMode ? 'crosshair' : 'grab';
  requestRender();
  window.dispatchEvent(new CustomEvent('skyline-ui-sync'));
  announce(
    measureMode
      ? 'Tape-Measure mode enabled. Drag on canvas to measure (hold Shift to snap angles).'
      : 'Tape-Measure mode disabled.'
  );
}

const tracePanelEl = document.getElementById('trace-underlay-panel');
function toggleTracePanel(force = null) {
  if (!tracePanelEl) return;
  const nextOpen = force !== null ? Boolean(force) : tracePanelEl.hidden;
  tracePanelEl.hidden = !nextOpen;
  const vmBtn = document.getElementById('vm-toggle-trace');
  if (vmBtn) vmBtn.setAttribute('aria-pressed', String(nextOpen));
  window.dispatchEvent(new CustomEvent('skyline-ui-sync'));
}

const inputTraceFile = document.getElementById('input-trace-file');
const inputTraceVisible = document.getElementById('input-trace-visible');
const inputTraceOpacity = document.getElementById('input-trace-opacity');
const traceOpacityValEl = document.getElementById('trace-opacity-val');
const inputTraceHeight = document.getElementById('input-trace-height');
const inputTraceX = document.getElementById('input-trace-x');
const inputTraceY = document.getElementById('input-trace-y');

document.getElementById('btn-trace-close')?.addEventListener('click', () => toggleTracePanel(false));
document.getElementById('btn-trace-upload')?.addEventListener('click', () => inputTraceFile?.click());
inputTraceFile?.addEventListener('change', () => {
  const file = inputTraceFile.files?.[0];
  inputTraceFile.value = '';
  if (!file) return;
  const nextUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    if (traceUnderlay.objectUrl) URL.revokeObjectURL(traceUnderlay.objectUrl);
    traceUnderlay.objectUrl = nextUrl;
    traceUnderlay.image = img;
    traceUnderlay.naturalWidth = img.naturalWidth || 100;
    traceUnderlay.naturalHeight = img.naturalHeight || 100;
    traceUnderlay.visible = true;
    traceUnderlay.rev += 1;
    if (inputTraceVisible) inputTraceVisible.checked = true;
    requestRender();
    announce(`Loaded reference underlay: ${file.name}`);
  };
  img.onerror = () => {
    URL.revokeObjectURL(nextUrl);
    announce('Could not load reference image.');
  };
  img.src = nextUrl;
});
inputTraceVisible?.addEventListener('change', () => {
  traceUnderlay.visible = inputTraceVisible.checked;
  traceUnderlay.rev += 1;
  requestRender();
});
inputTraceOpacity?.addEventListener('input', () => {
  const pct = Number(inputTraceOpacity.value || 35);
  traceUnderlay.opacity = clamp(pct / 100, 0.1, 0.9);
  traceUnderlay.rev += 1;
  if (traceOpacityValEl) traceOpacityValEl.textContent = `${Math.round(pct)}%`;
  requestRender();
});
inputTraceHeight?.addEventListener('input', () => {
  const val = Number(inputTraceHeight.value);
  if (Number.isFinite(val) && val >= 10) {
    traceUnderlay.heightMeters = clamp(val, 10, 1500);
    traceUnderlay.rev += 1;
    requestRender();
  }
});
inputTraceX?.addEventListener('input', () => {
  const val = Number(inputTraceX.value);
  if (Number.isFinite(val)) {
    traceUnderlay.offsetX = clamp(val, -2000, 12000);
    traceUnderlay.rev += 1;
    requestRender();
  }
});
inputTraceY?.addEventListener('input', () => {
  const val = Number(inputTraceY.value);
  if (Number.isFinite(val)) {
    traceUnderlay.offsetY = clamp(val, -500, 1000);
    traceUnderlay.rev += 1;
    requestRender();
  }
});
document.getElementById('btn-trace-clear')?.addEventListener('click', () => {
  if (traceUnderlay.objectUrl) URL.revokeObjectURL(traceUnderlay.objectUrl);
  traceUnderlay.objectUrl = null;
  traceUnderlay.image = null;
  traceUnderlay.rev += 1;
  requestRender();
  announce('Cleared reference image underlay.');
});

function openCommandPalette() {
  const isMac = /mac/i.test(navigator.platform || '');
  const list = [
    { label: 'Add Building', category: 'Building', run: () => addBuildingAt(null) },
    { label: 'Undo', category: 'History', shortcut: formatShortcut('Mod+Z', { isMac }), run: undoTimeline },
    { label: 'Redo', category: 'History', shortcut: formatShortcut('Mod+Shift+Z', { isMac }), run: redoTimeline },
    { label: 'Reset Camera View', category: 'Camera', shortcut: '0', run: () => { reframeDefault(); announce('Reset view.'); } },
    { label: 'Toggle Tape-Measure Tool', category: 'Drafting', shortcut: 'M', run: () => toggleMeasureMode() },
    { label: 'Open Reference Underlay (Trace)', category: 'Drafting', run: () => toggleTracePanel(true) },
    { label: 'Export Building (PNG 1:1)', category: 'Export', run: () => exportSelectedBuildingPng() },
    { label: 'Export Building (SVG 1:1)', category: 'Export', run: () => exportSelectedBuildingSvg() },
    { label: 'Export Skyline Map (PNG 1:1)', category: 'Export', run: () => exportSkylineMapPng() },
    { label: 'Toggle FPS Counter', category: 'View', run: toggleFpsCounter },
    { label: 'Toggle Panels Dock / Float', category: 'View', run: toggleAllPanelsMode },
    { label: 'Open General Settings', category: 'Settings', run: () => settingsUI.open(uiPrefs.get(), systemDarkMq.matches) },
    { label: 'Keyboard Shortcuts', category: 'Help', shortcut: '?', run: () => dialogs.openShortcuts(DEFAULT_KEYBINDINGS) },
    { label: 'About & Changelog', category: 'Help', run: () => dialogs.openChangelog() },
    { label: 'Start Quick Tour', category: 'Help', run: () => quickTour.start() },
  ];
  for (const b of store.getAll()) {
    list.push({
      label: `Select: ${b.name}`,
      category: 'Buildings',
      run: () => selectBuilding(b.key, { ensureVisible: true, openEditor: true }),
    });
  }
  dialogs.openCommandPalette(list);
}

window.__skylineStartTour = () => quickTour.start();
window.__skylineResetWindows = resetWindowLayout;
window.__skylineToggleFps = toggleFpsCounter;
window.__skylineToggleAllPanelsMode = toggleAllPanelsMode;
window.__skylineGetPanelsModeLabel = getPanelsModeLabel;
window.__skylineOpenShortcuts = () => dialogs.openShortcuts(DEFAULT_KEYBINDINGS);
window.__skylineOpenPalette = openCommandPalette;
window.__skylineTimeline = {
  undo: undoTimeline,
  redo: redoTimeline,
  canUndo: () => timeline.canUndo(),
  canRedo: () => timeline.canRedo(),
  getEntries: () => timeline.getEntries(),
};
window.__skylineClipboard = {
  copy: () => copyBuildingByKey(selectedBuildingKey),
  cut: () => cutBuildingByKey(selectedBuildingKey),
  paste: (worldX = null) => pasteBuildingFromClipboard(worldX),
  hasClipboard: () => commands.hasClipboard(),
  getClipboard: () => commands.getClipboard(),
};
window.__skylineVisualExport = {
  exportBuildingPng: () => exportSelectedBuildingPng(),
  exportBuildingSvg: () => exportSelectedBuildingSvg(),
  exportSkylineMapPng: () => exportSkylineMapPng(),
};
window.__skylineDrafting = {
  toggleMeasure: toggleMeasureMode,
  isMeasureActive: () => measureMode,
  clearMeasurement: () => {
    activeMeasurement = null;
    requestRender();
  },
  toggleTracePanel,
};

document.getElementById('btn-undo-top')?.addEventListener('click', undoTimeline);
document.getElementById('btn-redo-top')?.addEventListener('click', redoTimeline);
document.getElementById('btn-files-about')?.addEventListener('click', () => dialogs.openChangelog());
document.getElementById('btn-files-shortcuts')?.addEventListener('click', () => dialogs.openShortcuts(DEFAULT_KEYBINDINGS));
document.getElementById('btn-files-tour')?.addEventListener('click', () => quickTour.start());
document.getElementById('btn-cut-top')?.addEventListener('click', () => cutBuildingByKey(selectedBuildingKey));
document.getElementById('btn-copy-top')?.addEventListener('click', () => copyBuildingByKey(selectedBuildingKey));
document.getElementById('btn-paste-top')?.addEventListener('click', () => pasteBuildingFromClipboard(null));
document.getElementById('btn-cut-building')?.addEventListener('click', () => cutBuildingByKey(selectedBuildingKey));
document.getElementById('btn-copy-building')?.addEventListener('click', () => copyBuildingByKey(selectedBuildingKey));
document.getElementById('btn-paste-building')?.addEventListener('click', () => pasteBuildingFromClipboard(null));

window.addEventListener('skyline-clipboard-change', (e) => {
  const { hasClipboard, atLimit } = e.detail || {};
  const disabled = !hasClipboard || atLimit;
  const btnPaste = document.getElementById('btn-paste-building');
  const btnPasteTop = document.getElementById('btn-paste-top');
  if (btnPaste) btnPaste.disabled = disabled;
  if (btnPasteTop) btnPasteTop.disabled = disabled;
});

function nudgeSelectedX(deltaM) {
  if (!selectedBuildingKey) return;
  const cur = store.getByKey(selectedBuildingKey);
  if (!cur || cur.locked) return;
  store.update(selectedBuildingKey, { x: cur.x + deltaM, userEdited: true });
  markBuildingsChanged({ label: `Nudge ${cur.name}` });
  syncAllViews();
}

function cycleSelection(step) {
  const all = store.getAll().filter((b) => !b.hidden);
  if (all.length === 0) return;
  const idx = all.findIndex((b) => b.key === selectedBuildingKey);
  const nextIdx = idx === -1 ? 0 : (idx + step + all.length) % all.length;
  selectBuilding(all[nextIdx].key, { ensureVisible: true, openEditor: true });
}

const keybindings = createKeybindingManager({
  onAction: (action) => {
    switch (action) {
      case 'save-now': document.getElementById('btn-save-now')?.click(); break;
      case 'undo': undoTimeline(); break;
      case 'redo': redoTimeline(); break;
      case 'command-palette': openCommandPalette(); break;
      case 'shortcuts-help': dialogs.openShortcuts(DEFAULT_KEYBINDINGS); break;
      case 'cut-building': if (selectedBuildingKey) cutBuildingByKey(selectedBuildingKey); break;
      case 'copy-building': if (selectedBuildingKey) copyBuildingByKey(selectedBuildingKey); break;
      case 'paste-building': if (commands.hasClipboard()) pasteBuildingFromClipboard(null); break;
      case 'duplicate-building': if (selectedBuildingKey) duplicateBuildingByKey(selectedBuildingKey); break;
      case 'delete-building': if (selectedBuildingKey) removeBuildingByKey(selectedBuildingKey); break;
      case 'reset-view': reframeDefault(); announce('Reset camera view.'); break;
      case 'toggle-measure': toggleMeasureMode(); break;
      case 'nudge-left': nudgeSelectedX(-1); break;
      case 'nudge-right': nudgeSelectedX(1); break;
      case 'nudge-left-fast': nudgeSelectedX(-10); break;
      case 'nudge-right-fast': nudgeSelectedX(10); break;
      case 'cycle-next-building': cycleSelection(1); break;
      case 'cycle-prev-building': cycleSelection(-1); break;
      default: break;
    }
  },
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.defaultPrevented) {
    if (activeMeasurement || measureMode) {
      e.preventDefault();
      if (activeMeasurement) {
        activeMeasurement = null;
        requestRender();
        announce('Cleared measurement.');
      } else {
        toggleMeasureMode(false);
      }
      return;
    }
    if (highlightedZoneKey) {
      e.preventDefault();
      highlightedZoneKey = null;
      syncAllViews();
      announce('Cleared zone highlight.');
      return;
    }
  }
  keybindings.handleKeydown(e);
});

window.addEventListener('beforeunload', (e) => {
  if (hasUnsavedManualEdits && !workspaceStorage.getWorkspace().autosave) {
    e.preventDefault();
    e.returnValue = '';
  }
});

document.getElementById('btn-open-onboarding')?.addEventListener('click', () => {
  document.getElementById('settings-dialog')?.close();
  quickTour.start();
});

// Boot
hydrateIcons(document);
bindTablistArrowNav(document);
document.documentElement.dataset.focusMode = 'false';
filesUI.render(workspaceStorage.getWorkspace(), 'Autosaved');
hydrateTimelineForSave(workspaceStorage.getActiveSave()).catch(() => announce('Could not restore undo history.'));
generatorUI.syncFromConfig(randomConfig);
updateCompassHud();
syncFpsHud();
setSidebarTab(panelState.sidebarTab, false);
syncPanelLayout();
syncAllViews();

const resizeObserver = new ResizeObserver(() => resizeCanvas(false));
resizeObserver.observe(canvasViewport);
resizeCanvas(true);

if (!uiPrefs.get().onboardingDone) {
  requestAnimationFrame(() => quickTour.start());
}
