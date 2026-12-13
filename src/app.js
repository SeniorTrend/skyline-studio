// @ts-check
/** @import * as Domain from './types/domain.js' */
/** @import { UiPreferences } from './types/studio.js' */
// Both interfaces share a workspace session and the same commands.
import { APP_VERSION, LIMITS } from './constants.js';
import { createBuildingStore, roundTo } from './model.js';
import { createWorkspaceStorage } from './storage.js';
import { createUiPrefsStore } from './uiPrefs.js';
import { DEFAULT_KEYBINDINGS } from './input/keybindings.js';
import { createWorkspaceSession } from './app/workspaceSession.js';
import { createControllerScope } from './ui/controllerScope.js';
import { createDefaultSkyline } from './presets.js';
import { createHistoryStorage } from './history/historyStorage.js';
import { renderSkyline, resetRendererCaches } from './renderer.js';
import { createSkylineCommands } from './app/skylineCommands.js';
import { createFpsHudController } from './perf/fpsCounter.js';
import { createInteractionController } from './interaction.js';
import { createRibbonController } from './ui/ribbon.js';
import { createBuildingListController } from './ui/buildingList.js';
import { createGeneratorPanelController } from './ui/generatorPanel.js';
import { createSettingsDialogController } from './ui/settingsDialog.js';
import { createTooltipController } from './ui/tooltips.js';
import { hydrateIcons } from './ui/icons.js';
import { bindTablistArrowNav } from './ui/a11y.js';
import { mountWindows } from './ui/studio/mountWindows.js';
import { mountCamera } from './ui/studio/mountCamera.js';
import { mountViewMenu } from './ui/studio/mountViewMenu.js';
import { mountDrafting } from './ui/studio/mountDrafting.js';
import { mountExports } from './ui/studio/mountExports.js';
import { mountFiles } from './ui/studio/mountFiles.js';
import { mountContextMenus } from './ui/studio/mountContextMenus.js';
import { mountKeyboard } from './ui/studio/mountKeyboard.js';
import { buildingActions } from './ui/studio/buildingActions.js';
import { mountEditor } from './ui/studio/mountEditor.js';
import { mountTour } from './ui/studio/mountTour.js';
import { mountDialogs } from './ui/studio/mountDialogs.js';

import { requiredElement, requiredButton, matchingControls } from './ui/controls.js';
import { generatorControls, settingsControls } from './ui/studio/panelControls.js';

/** @param {string} name */
function button(name) {
  const element = document.getElementById(name);
  return element instanceof HTMLButtonElement ? element : null;
}

const scope = createControllerScope();
/** @type {import('./types/session.js').Selection} */
const selection = { buildingKey: null, zoneKey: null };
const getSelection = () => selection.buildingKey;
const getWindows = () => windows;
const getRibbon = () => ribbon;
const canvasViewport = requiredElement('canvas-viewport');
const canvas = document.getElementById('skyline-canvas');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing skyline canvas');
const context = canvas.getContext('2d');
if (!context) throw new Error('Canvas 2D unavailable');
const ctx = context;

const compassIndicator = document.getElementById('compass-indicator');
const fpsIndicator = document.getElementById('fps-indicator');
const statusLive = requiredElement('status-live');

const btnVersion = requiredElement('btn-version');
const btnAddBuilding = button('btn-add-building');
const btnRandomize = document.getElementById('btn-randomize');
const btnResetSkyline = document.getElementById('btn-reset-skyline');

const btnOpenSettings = document.getElementById('btn-open-settings');
const metaColorScheme = document.querySelector('meta[name="color-scheme"]');

btnVersion.textContent = `v${APP_VERSION}`;

// Persistent multi-savefile workspace (boots directly into current/default savefile)
const workspaceStorage = createWorkspaceStorage();
const initialSave = workspaceStorage.getActiveSave();
const store = createBuildingStore(initialSave.buildings);

/** @type {ReturnType<typeof createRibbonController> | null} */
let ribbon = null;
const { request: requestRender, flush: paintNow } = scope.coalesceFrame(drawFrame);
let buildingsVersion = 1;

const isMobilePortrait = () => window.innerWidth <= 720;

const uiPrefs = createUiPrefsStore();
const commands = createSkylineCommands({ store, uiPrefs });
const systemDarkMq =
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : Object.assign(new EventTarget(), { matches: false });

const systemHighContrastMq =
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-contrast: more), (forced-colors: active)')
    : Object.assign(new EventTarget(), { matches: false });

/** @param {string} theme */
function applyThemeMeta(theme) {
  if (!(metaColorScheme instanceof HTMLMetaElement)) return;
  metaColorScheme.content = theme === 'light' || theme === 'dark' ? theme : 'light dark';
}

/** @param {UiPreferences} prefs */
function applyA11yPrefs(prefs) {
  const hc = Boolean(prefs?.accessibility?.highContrast);
  const focus = Boolean(prefs?.accessibility?.focusMode);
  document.documentElement.dataset.highContrast = hc ? 'true' : 'false';
  document.documentElement.dataset.focusMode = focus ? 'true' : 'false';
}

scope.listen(systemHighContrastMq, 'change', () => requestRender());

function getEffectiveBackdrop() {
  const p = uiPrefs.get();
  if (p.canvasBackdrop === 'dusk') return 'dusk';
  if (p.canvasBackdrop === 'daylight') return 'daylight';
  const darkUi = p.theme === 'dark' || (p.theme === 'system' && systemDarkMq.matches);
  return darkUi ? 'dusk' : 'daylight';
}

/** @param {string} buildingKey @param {Domain.AddedKind} kind */
function addInheritedZoneToBuilding(buildingKey, kind) {
  const cur = store.getByKey(buildingKey);
  if (!cur) return false;
  if (cur.locked) {
    announce(`${cur.name} is locked. Unlock it before editing.`);
    return false;
  }
  const result = commands.addInheritedZone(buildingKey, kind);
  if (!result || !result.building) {
    announce('Height capped at ' + LIMITS.MAX_BUILDING_HEIGHT + ' m ceiling — cannot add another zone.');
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

const initialPrefs = uiPrefs.get();
applyThemeMeta(initialPrefs.theme);
applyA11yPrefs(initialPrefs);

/** @type {import('./types/controllers.js').PanelState} */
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

/** @param {string} message */
function announce(message) {
  statusLive.textContent = '';
  scope.frame(() => {
    statusLive.textContent = message;
  });
}

function getCurrentConfigSnapshot() {
  const camera = viewport.getCamera();
  return {
    randomConfig: { ...randomConfig },
    camera: {
      zoom: roundTo(camera.zoom, 3),
      offsetX: roundTo(camera.offsetX, 2),
      offsetY: roundTo(camera.offsetY, 2),
    },
  };
}

const historyStorage = createHistoryStorage();
const session = createWorkspaceSession({
  workspace: workspaceStorage, store, historyStorage, getSelection, getConfig: getCurrentConfigSnapshot,
  onHistoryChange: syncTimelineButtons,
  onError: announce,
  onRestore(direction, label) {
    dialogs.cancelDelete();
    closeContextMenu();
    commands.clearZoneMemory();
    if (selection.buildingKey && !store.getByKey(selection.buildingKey)) selection.buildingKey = null;
    selection.zoneKey = null;
    buildingsVersion += 1;
    syncAllViews();
    announce(direction + ': ' + label + '.');
  },
  onStatusChange: (statusLabel) => {
    if (statusLabel === 'Saved' || statusLabel === 'Autosaved') {
      filesUI.render(workspaceStorage.getWorkspace(), statusLabel);
    } else {
      filesUI.setStatus(statusLabel);
    }
  },
});
const { persistActiveNow, scheduleAutosave, undo: undoTimeline, redo: redoTimeline } = session;
/** @param {Parameters<typeof session.markBuildingsChanged>[0]} [options] */
function markBuildingsChanged(options) {
  buildingsVersion += 1;
  session.markBuildingsChanged(options);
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

function syncTimelineButtons() {
  const canU = session.canUndo();
  const canR = session.canRedo();
  const btnU = button('btn-undo-top');
  const btnR = button('btn-redo-top');
  if (btnU) btnU.disabled = !canU;
  if (btnR) btnR.disabled = !canR;
  ribbon?.renderHistory(canU, canR);
}

/** @param {{title: string, description: string, confirmLabel: string, onConfirm: () => void}} options */
function confirmIfCustomized({ title, description, confirmLabel, onConfirm }) {
  if (!session.isCustomized() || store.getAll().length === 0) {
    onConfirm();
    return;
  }
  dialogs.openReplaceConfirm({ title, description, confirmLabel, onConfirm });
}

const fpsHud = createFpsHudController({ badgeEl: fpsIndicator });

function syncFpsHud() {
  const show = Boolean(uiPrefs.get().experimental.showFps);
  fpsHud.setEnabled(show);
  const vmFpsLabel = document.getElementById('vm-toggle-fps-label') || document.getElementById('vm-toggle-fps');
  if (vmFpsLabel) vmFpsLabel.textContent = show ? 'Hide FPS Counter' : 'Show FPS Counter';
  ribbon?.renderFps(show);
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
  const p = uiPrefs.get();
  const trackPerf = fpsHud.isEnabled();
  const t0 = trackPerf ? performance.now() : 0;
  renderSkyline(ctx, {
    camera: viewport.getCamera(),
    buildings: store.getAll(),
    buildingsVersion,
    selectedBuildingKey: selection.buildingKey,
    hoveredBuildingKey: interaction.getHoveredKey(),
    highlightedZoneKey: selection.zoneKey,
    isResizingWidth: interaction.isResizingWidth(),
    smartGuides: interaction.getSmartGuides(),
    measurement: drafting.getMeasurement(),
    referenceUnderlay: drafting.traceUnderlay,
    pointerWorld: interaction.getPointerWorld(),
    dpr: viewport.getDpr(),
    backdrop: getEffectiveBackdrop(),
    crispFloorLines: p.experimental.crispFloorLines,
    hoverCallouts: p.experimental.hoverCallouts,
    highContrast: Boolean(p.accessibility?.highContrast || systemHighContrastMq.matches),
  });
  if (trackPerf) {
    fpsHud.recordRenderMs(performance.now() - t0);
  }
}

const viewport = mountCamera({ scope, canvas, canvasViewport, store, initialSave, getSelection,
  getWindows, drawFrame: paintNow, requestRender, scheduleAutosave });
const { resizeCanvas, reframeDefault, applyZoom, updateHudReadouts, getCamera, setCamera } = viewport;
const drafting = mountDrafting({ scope, canvas, getRibbon, requestRender, announce });
const { toggleMeasureMode, toggleTracePanel } = drafting;
const visualExports = mountExports({ scope, store, workspaceStorage, uiPrefs, getEffectiveBackdrop,
  systemHighContrastMq, getSelection, announce });
const { exportSelectedBuildingPng, exportSelectedBuildingSvg, exportSkylineMapPng } = visualExports;

function syncAllViews() {
  const buildings = store.getAll();
  const availability = commands.getSelectionAvailability(selection.buildingKey);
  if (btnAddBuilding) btnAddBuilding.disabled = availability.atLimit;
  const duplicate = button('btn-duplicate');
  if (duplicate) duplicate.disabled = !availability.canDuplicate;

  const selected = selection.buildingKey ? store.getByKey(selection.buildingKey) : null;
  for (const name of ['btn-cut-top', 'btn-cut-building', 'btn-remove']) {
    const control = button(name);
    if (control) control.disabled = !availability.canEdit;
  }
  for (const name of ['btn-copy-top', 'btn-copy-building']) {
    const control = button(name);
    if (control) control.disabled = !availability.canCopy;
  }
  syncClipboardControls(availability);
  const btnExpBldgPng = button('btn-export-bldg-png');
  const btnExpBldgSvg = button('btn-export-bldg-svg');
  if (btnExpBldgPng) btnExpBldgPng.disabled = !selected;
  if (btnExpBldgSvg) btnExpBldgSvg.disabled = !selected;
  listUI.render(buildings, selection.buildingKey);
  editorUI.render(selected);
  requestRender();
  ribbon?.renderSelection(selected, availability);
  ribbon?.renderPreferences(uiPrefs.get());
  ribbon?.renderSave(workspaceStorage.getActiveSave().name);
}

function beforeSwitch() {
  dialogs.cancelDelete();
  closeContextMenu();
  interaction.cancelGesture();
  session.flushAutosave();
}

/** @param {import('./types/document.js').SkylineDocument} save */
function loadSaveIntoRuntime(save) {
  drafting.resetDocument();
  commands.clearZoneMemory();
  session.load(save).catch(() => announce('Could not load the skyline.'));
  randomConfig = { ...save.config.randomConfig };
  generatorUI.syncFromConfig(randomConfig);
  selection.buildingKey = null;
  buildingsVersion += 1;

  viewport.restore(save.config?.camera);
  selection.zoneKey = null;
  syncAllViews();
}

/** @param {string | null} key @param {{openEditor?: boolean, ensureVisible?: boolean}} [options] */
function selectBuilding(key, options = {}) {
  if (selection.buildingKey !== key) {
    selection.zoneKey = null;
  }
  selection.buildingKey = key;
  if (key && options.openEditor) {
    panelState.editorOpen = true;
    if (isMobilePortrait()) panelState.sidebarOpen = false;
    syncPanelLayout({ shiftMobileCamera: true });
  }

  if (key && options.ensureVisible) viewport.ensureVisible(key);
  syncAllViews();
}

const buildings = buildingActions({ store, commands, selection, selectBuilding,
  clearHover: /** @param {string} key */ key => interaction.clearHoverIf(key), markBuildingsChanged, syncAllViews,
  getDialogs: () => dialogs, announce, getRibbon });
const { addBuildingAt, removeBuildingByKey, syncClipboardControls, copyBuildingByKey,
  cutBuildingByKey, pasteBuildingFromClipboard } = buildings;
const { openBuildingContextMenu, openCanvasContextMenu, closeContextMenu } = mountContextMenus({
  scope, store, commands, buildings, camera: viewport, exports: visualExports, panelState,
  getWindows, selectBuilding, addInheritedZoneToBuilding, openSettings, markBuildingsChanged,
  syncAllViews, persistActiveNow, announce,
});
const dialogs = mountDialogs({ commands, store, selection, markBuildingsChanged, syncAllViews, announce });
const filesUI = mountFiles({ workspaceStorage, historyStorage, session, store,
  getCurrentConfigSnapshot, loadSaveIntoRuntime, announce, getRibbon, beforeSwitch });

function runSeededRandomize(useFreshSeed = false) {
  const { buildings, config } = commands.randomizeSkyline(randomConfig, { useFreshSeed });
  randomConfig = config;
  selection.buildingKey = null;
  selection.zoneKey = null;
  generatorUI.syncFromConfig(randomConfig);
  markBuildingsChanged({ customized: false });
  reframeDefault();
  syncAllViews();
  announce(
    `Generated ${buildings.length} buildings (${randomConfig.distribution}, seed ${randomConfig.seed}).`
  );
}

const generatorUI = createGeneratorPanelController({
  ...generatorControls(),
  onDraftChange: (draft) => ribbon?.renderGenerator(draft),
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

function requestClearAll() {
  const count = store.getAll().length;
  if (count) dialogs.openClearConfirm(count);
}

const listUI = createBuildingListController({
  countEl: requiredElement('building-count'),
  listContainerEl: requiredElement('building-list-container'),
  emptyEl: requiredElement('list-empty-state'),
  searchInputEl: /** @type {HTMLInputElement | null} */ (document.querySelector('input#input-building-search')),
  btnClearSearch: document.getElementById('btn-clear-search'),
  filterBtns: matchingControls('[data-layer-filter]'),
  allModeRowEl: requiredElement('all-mode-row'),
  allModeBtns: matchingControls('[data-all-mode]'),
  btnClearAll: requiredButton('btn-clear-all'),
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
  onRequestClearAll: requestClearAll,
});

const settingsUI = createSettingsDialogController({
  ...settingsControls(),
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
    session.clearHistory();
    announce('Cleared timeline history for active savefile.');
  },
  onOpenAbout: () => dialogs.openChangelog(),
  onOpenShortcuts: () => dialogs.openShortcuts(DEFAULT_KEYBINDINGS),
  onStartTour: () => quickTour.start(),
});

const { editorUI, editorActions } = mountEditor({
  selection, store, uiPrefs, markBuildingsChanged, syncAllViews, announce, addInheritedZoneToBuilding,
  commands, panelState, getWindows, buildings,
});
const windows = mountWindows({ scope, panelState, uiPrefs, editorUI, getCamera, setCamera, getRibbon,
  isMobilePortrait, resizeCanvas, requestRender, announce });
const { getBottomInset, setSidebarTab, syncPanelLayout, setWindowOpen, toggleWindowMode,
  resetWindowLayout, toggleAllPanelsMode } = windows;
// Universal Rich Tooltips across Classic & Ribbon UIs
const tooltipController = createTooltipController({
  onHoverChange: (info) => ribbon?.renderHelp(info),
});

// Real Interactive Spotlight Quick Tour / Walkthrough
const isRibbonUi = Boolean(document.getElementById('ribbon-chrome'));

const quickTour = mountTour({ isRibbonUi, panelState, setWindowOpen, setSidebarTab, uiPrefs });
mountViewMenu({ scope, panelState, windows, toggleFpsCounter, toggleMeasureMode, toggleTracePanel, quickTour });
mountKeyboard({ scope, buildings, store, commands, filesUI, session, dialogs, getSelection, selectBuilding,
  markBuildingsChanged, syncAllViews, reframeDefault, quickTour, toggleFpsCounter, toggleAllPanelsMode,
  drafting, exports: visualExports, openSettings, announce,
  clearHighlight() {
    if (!selection.zoneKey) return false;
    selection.zoneKey = null;
    syncAllViews();
    announce('Cleared zone highlight.');
    return true;
  },
});

// Explicit canvas interaction state machine
const interaction = createInteractionController(canvas, {
  store,
  getCamera,
  setCamera(next) {
    setCamera(next);
    scheduleAutosave();
  },
  getSelectedKey: () => selection.buildingKey,
  onSelectBuilding: (key, opts) => selectBuilding(key, opts),
  getActiveEditorTab: () => editorUI.getActiveTab(),
  getHighlightedZoneKey: () => selection.zoneKey,
  getBottomInset: () => getBottomInset(),
  isMeasureMode: drafting.isMeasureMode,
  onMeasurementChange: drafting.setMeasurement,
  onLockedAttempt: (b) => announce(`${b.name} is locked. Unlock it before editing.`),
  onDragStart: session.beginDrag,
  onDragEnd: session.endDrag,
  onBuildingMutated: options => {
    markBuildingsChanged(options);
    syncAllViews();
  },
  onAddAtWorldX: (worldX) => addBuildingAt(worldX),
  onZoomStep: (delta) => applyZoom(roundTo(getCamera().zoom + delta, 2)),
  onContextMenu: (info) => openCanvasContextMenu(info),
  onRender: () => requestRender(),
  onHudUpdate: () => updateHudReadouts(),
});

// Topbar & Sidebar shell bindings
scope.listen(btnVersion, 'click', () => dialogs.openChangelog());
scope.listen(btnAddBuilding, 'click', () => addBuildingAt(null));
function requestRandomize() {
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
}
scope.listen(btnRandomize, 'click', requestRandomize);
function requestRestoreDefault() {
  confirmIfCustomized({
    title: 'Restore default skyline?',
    description:
      'You have added or customized buildings in this savefile. Restoring the default skyline will replace them.',
    confirmLabel: 'Restore Default',
    onConfirm: () => {
      commands.clearZoneMemory();
      store.replaceAll(createDefaultSkyline());
      selection.buildingKey = null;
      selection.zoneKey = null;
      markBuildingsChanged({ customized: false });
      reframeDefault();
      syncAllViews();
      announce('Restored default daytime skyline.');
    },
  });
}
scope.listen(btnResetSkyline, 'click', requestRestoreDefault);

// Factory Reset All (Settings + Delete ALL Browser Savefiles)
scope.listen(document.getElementById('btn-factory-reset'), 'click', () => {
  closeSettings();
  dialogs.openReplaceConfirm({
    title: 'Reset everything to factory defaults?',
    description:
      'This will delete ALL browser savefiles, reset all settings and UI preferences, and restore the default skyline.',
    confirmLabel: 'Reset Everything',
    onConfirm: () => {
      beforeSwitch();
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

function closeSettings() {
  const dialog = document.getElementById('settings-dialog');
  if (dialog instanceof HTMLDialogElement) dialog.close();
}
function openSettings() {
  settingsUI.open(uiPrefs.get(), systemDarkMq.matches);
}
scope.listen(btnOpenSettings, 'click', openSettings);

scope.listen(systemDarkMq, 'change', () => {
  settingsUI.sync(uiPrefs.get(), systemDarkMq.matches);
  requestRender();
});

scope.listen(window, 'storage', /** @param {StorageEvent} e */ (e) => {
  if (e.key === 'color-scheme') {
    const nextTheme = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
    const next = uiPrefs.update({ theme: nextTheme });
    applyThemeMeta(next.theme);
    settingsUI.sync(next, systemDarkMq.matches);
    syncAllViews();
    requestRender();
  }
});

if (isRibbonUi) {
  ribbon = createRibbonController({
    files: filesUI,
    editor: editorActions,
    generator: generatorUI,
    tooltips: tooltipController,
    changePrefs: settingsUI.changePrefs,
    openSettings,
    openAbout: () => dialogs.openChangelog(),
    openShortcuts: () => dialogs.openShortcuts(DEFAULT_KEYBINDINGS),
    startTour: () => quickTour.start(),
    undo: undoTimeline,
    redo: redoTimeline,
    copy: () => copyBuildingByKey(selection.buildingKey),
    cut: () => cutBuildingByKey(selection.buildingKey),
    paste: () => pasteBuildingFromClipboard(),
    requestClearAll,
    requestRandomize,
    requestRestoreDefault,
    openGenerator: () => {
      setWindowOpen('sidebar', true);
      setSidebarTab('generate');
    },
    toggleSidebar: () => setWindowOpen('sidebar', !panelState.sidebarOpen),
    toggleEditor: () => setWindowOpen('editor', !panelState.editorOpen),
    toggleWindowMode,
    toggleAllPanelsMode,
    resetWindowLayout,
    toggleFpsCounter,
    toggleMeasureMode,
    toggleTracePanel,
    exportBuildingPng: () => exportSelectedBuildingPng().catch(() => announce('Could not export the building PNG.')),
    exportBuildingSvg: () => exportSelectedBuildingSvg(),
    exportMapPng: () => exportSkylineMapPng().catch(() => announce('Could not export the skyline PNG.')),
  });
}

scope.listen(button('btn-undo-top'), 'click', undoTimeline);
scope.listen(button('btn-redo-top'), 'click', redoTimeline);
scope.listen(document.getElementById('btn-files-about'), 'click', () => dialogs.openChangelog());
scope.listen(document.getElementById('btn-files-shortcuts'), 'click', () => dialogs.openShortcuts(DEFAULT_KEYBINDINGS));
scope.listen(document.getElementById('btn-files-tour'), 'click', () => quickTour.start());
scope.listen(button('btn-cut-top'), 'click', () => cutBuildingByKey(selection.buildingKey));
scope.listen(button('btn-copy-top'), 'click', () => copyBuildingByKey(selection.buildingKey));
scope.listen(document.getElementById('btn-paste-top'), 'click', () => pasteBuildingFromClipboard(null));
scope.listen(document.getElementById('btn-cut-building'), 'click', () => cutBuildingByKey(selection.buildingKey));
scope.listen(document.getElementById('btn-copy-building'), 'click', () => copyBuildingByKey(selection.buildingKey));
scope.listen(document.getElementById('btn-paste-building'), 'click', () => pasteBuildingFromClipboard(null));

scope.listen(window, 'beforeunload', /** @param {BeforeUnloadEvent} e */ (e) => {
  if (session.hasManualEdits()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

scope.listen(document.getElementById('btn-open-onboarding'), 'click', () => {
  closeSettings();
  quickTour.start();
});

// Boot
hydrateIcons(document);
const tabNavigation = bindTablistArrowNav(document);

filesUI.render(workspaceStorage.getWorkspace(), 'Autosaved');

session.load(initialSave).catch(() => announce('Could not load the skyline.'));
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
  scope.frame(() => quickTour.start());
}

scope.onDestroy(() => resizeObserver.disconnect());
scope.onDestroy(resetRendererCaches);
for (const controller of [session, fpsHud, filesUI, dialogs, quickTour, tooltipController,
  listUI, generatorUI, editorUI, settingsUI, tabNavigation, ribbon, interaction]) {
  if (controller?.destroy) scope.onDestroy(() => controller.destroy());
}
scope.listen(window, 'pagehide', /** @param {PageTransitionEvent} event */ event => {
  session.flushAutosave();
  if (!event.persisted) scope.destroy();
});
