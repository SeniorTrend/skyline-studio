// @ts-check
import { DEFAULT_KEYBINDINGS, createKeybindingManager, formatShortcut } from '../../input/keybindings.js';
import { dialogOwnsKeyboard } from '../../interaction/canvasKeyboard.js';

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'scope' | 'buildings' | 'store' | 'commands' | 'filesUI'
 *   | 'session' | 'dialogs' | 'getSelection' | 'selectBuilding' | 'markBuildingsChanged'
 *   | 'syncAllViews' | 'reframeDefault' | 'quickTour' | 'toggleFpsCounter' | 'toggleAllPanelsMode'
 *   | 'drafting' | 'exports' | 'clearHighlight' | 'openSettings' | 'announce'>} options
 */
export function mountKeyboard({
  scope, buildings, store, commands, filesUI, session, dialogs, getSelection, selectBuilding,
  markBuildingsChanged, syncAllViews, reframeDefault, quickTour, toggleFpsCounter,
  toggleAllPanelsMode, drafting, exports, clearHighlight, openSettings, announce,
}) {
  const { addBuildingAt, cutBuildingByKey, copyBuildingByKey, pasteBuildingFromClipboard,
    duplicateBuildingByKey, removeBuildingByKey } = buildings;
  const { undo: undoTimeline, redo: redoTimeline } = session;
  const { toggleMeasureMode, toggleTracePanel } = drafting;
  const { exportSelectedBuildingPng, exportSelectedBuildingSvg, exportSkylineMapPng } = exports;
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
      { label: 'Open General Settings', category: 'Settings', run: openSettings },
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

  /** @param {number} deltaM */
  function nudgeSelectedX(deltaM) {
    const key = getSelection();
    if (!key) return;
    const cur = store.getByKey(key);
    if (!cur || cur.locked) return;
    store.update(key, { x: cur.x + deltaM, userEdited: true });
    markBuildingsChanged({ label: `Nudge ${cur.name}` });
    syncAllViews();
  }

  /** @param {number} step */
  function cycleSelection(step) {
    const all = store.getAll().filter((b) => !b.hidden);
    if (all.length === 0) return;
    const idx = all.findIndex((b) => b.key === getSelection());
    const nextIdx = idx === -1 ? 0 : (idx + step + all.length) % all.length;
    selectBuilding(all[nextIdx].key, { ensureVisible: true, openEditor: true });
  }

  const keybindings = createKeybindingManager({
    onAction: /** @param {string} action */ (action) => {
      switch (action) {
        case 'save-now': filesUI.save(); break;
        case 'undo': undoTimeline(); break;
        case 'redo': redoTimeline(); break;
        case 'command-palette': openCommandPalette(); break;
        case 'shortcuts-help': dialogs.openShortcuts(DEFAULT_KEYBINDINGS); break;
        case 'cut-building': if (getSelection()) cutBuildingByKey(getSelection()); break;
        case 'copy-building': if (getSelection()) copyBuildingByKey(getSelection()); break;
        case 'paste-building': if (commands.hasClipboard()) pasteBuildingFromClipboard(null); break;
        case 'duplicate-building': if (getSelection()) duplicateBuildingByKey(getSelection()); break;
        case 'delete-building': if (getSelection()) removeBuildingByKey(getSelection()); break;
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

  scope.listen(window, 'keydown', event => {
    if (event.defaultPrevented || event.isComposing || dialogOwnsKeyboard(window, event)) return;
    if (event.key === 'Escape' && (drafting.clearMeasurement() || clearHighlight())) {
      event.preventDefault();
      return;
    }
    keybindings.handleKeydown(event);
  });
}
