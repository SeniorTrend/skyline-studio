// @ts-check
/** @import {PanelKey} from '../../types/controllers.js' */
import { requiredElement } from '../controls.js';
import { clamp } from '../../math.js';
import { panByScreenDelta } from '../../camera.js';
import { clampPanelSize } from '../../uiPrefs.js';
import { mountHierarchy } from './mountHierarchy.js';
import { bindPanelGesture } from './panelGesture.js';

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'scope' | 'panelState' | 'uiPrefs' | 'editorUI' | 'getCamera'
 *   | 'setCamera' | 'getRibbon' | 'isMobilePortrait' | 'resizeCanvas' | 'requestRender'
 *   | 'announce'> & {restoreDiagnostics(): void, revealSelection(): void}} options
 */
export function mountWindows({
  scope, panelState, uiPrefs, editorUI, getCamera, setCamera, getRibbon, isMobilePortrait,
  resizeCanvas, requestRender, announce, restoreDiagnostics, revealSelection,
}) {
  const stage = requiredElement('stage');
  const hierarchy = mountHierarchy({ scope, panelState, uiPrefs, editorUI, setWindowOpen, syncPanelLayout, revealSelection });
  const editorWorkspace = requiredElement('editor-workspace');
  const btnToggleSidebar = requiredElement('btn-toggle-sidebar');
  const btnToggleEditor = requiredElement('btn-toggle-editor');
  // Left Studio Sidebar shell elements
  const sidebarPanelEl = requiredElement('workspace-sidebar');
  const btnCloseSidebar = document.getElementById('btn-close-sidebar');
  const btnSidebarMode = document.getElementById('btn-sidebar-mode');
  const btnEditorMode = document.getElementById('btn-editor-mode');
  const btnSidebarExpand = requiredElement('btn-sidebar-expand');
  const tabBuildings = document.getElementById('tab-buildings');
  const tabFiles = document.getElementById('tab-files');
  const tabGenerate = document.getElementById('tab-generate');
  const paneBuildings = document.getElementById('pane-buildings');
  const paneFiles = document.getElementById('pane-files');
  const paneGenerate = document.getElementById('pane-generate');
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
    return editorUI.panelEl.offsetWidth + 10;
  }

  function getBottomInset() {
    if (!isMobilePortrait() || (!panelState.sidebarOpen && !panelState.editorOpen)) return 0;
    const activePanel = panelState.editorOpen ? editorUI.panelEl : sidebarPanelEl;
    const h = activePanel.getBoundingClientRect().height;
    if (h > 0) return h;
    return Math.round(getCamera().viewportHeight * (panelState.sheetExpanded ? 0.74 : 0.46));
  }

  /** @param {import('../../types/studio.js').UiPreferences['sidebarTab']} tab */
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
  }

  /** @param {boolean} sidebarFloating @param {boolean} editorFloating */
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

    hierarchy.sync();
    const stageRect = stage.getBoundingClientRect();

    /** @param {HTMLElement} el @param {import('../../types/studio.js').Panel} win @param {boolean} isFloating */
    function applyWindowStyle(el, win, isFloating) {
      el.classList.toggle('is-docked', !mobile && !isFloating);
      el.classList.toggle('is-floating', isFloating);
      const width = !mobile && win.width ? win.width + 'px' : '';
      if (el === editorUI.panelEl) {
        el.style.setProperty('--editor-width', width);
        const leftDock = sidebarFloating ? 0 : sidebarPanelEl.offsetWidth;
        el.style.setProperty('--left-dock', leftDock + 'px');
      } else {
        el.style.width = width;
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
        setCamera(panByScreenDelta(getCamera(), 0, -deltaPx));
        requestRender();
      }
    }
    getRibbon()?.renderPanels({
      sidebarOpen: panelState.sidebarOpen,
      editorOpen: panelState.editorOpen,
      sidebarFloating,
      editorFloating,
      mode: getPanelsModeLabel(),
    });
  }

  // Per-Window Dock / Float / Hide / Drag + First-Time Hide Reminder
  const hideToastEl = document.getElementById('hide-reminder-toast');
  const btnDismissHideToast = document.getElementById('btn-dismiss-hide-toast');
  let hideToastTimer = 0;

  function showHideReminderOnce() {
    if (isMobilePortrait() || !hideToastEl || uiPrefs.get().hideReminderSeen) return;
    uiPrefs.update({ hideReminderSeen: true });
    hideToastEl.hidden = false;
    if (hideToastTimer) clearTimeout(hideToastTimer);
    hideToastTimer = setTimeout(() => {
      hideToastEl.hidden = true;
    }, 6000);
  }

  scope.listen(btnDismissHideToast, 'click', () => {
    if (hideToastTimer) {
      clearTimeout(hideToastTimer);
      hideToastTimer = 0;
    }
    if (hideToastEl) hideToastEl.hidden = true;
  });

  /** @param {PanelKey} winKey @param {boolean} nextOpen */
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

  /** @param {PanelKey} winKey */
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
    panelState.windows.sidebar = { open: panelState.sidebarOpen, mode: 'docked', x: null, y: null, width: null, height: null };
    panelState.windows.editor = { open: panelState.editorOpen, mode: 'docked', x: null, y: null, width: null, height: null };
    uiPrefs.update({ windows: panelState.windows, diagnosticsPosition: null, hierarchySide: 'left' });
    restoreDiagnostics();
    syncPanelLayout();
    announce('Reset all windows to default docked layout.');
  }

  /** @param {HTMLElement} panelEl */
  function bringFloatingToFront(panelEl) {
    sidebarPanelEl.classList.toggle('is-front', panelEl === sidebarPanelEl);
    editorUI.panelEl.classList.toggle('is-front', panelEl === editorUI.panelEl);
  }

  /** @param {HTMLElement} panelEl @param {Element | null} handleEl @param {PanelKey} winKey */
  function makeFloatingWindowDraggable(panelEl, handleEl, winKey) {
    if (!panelEl || !handleEl) return;
    scope.listen(panelEl, 'pointerdown', () => {
      if (panelState.windows[winKey].mode === 'floating') bringFloatingToFront(panelEl);
    });
    bindPanelGesture(scope, window, handleEl, {
      start(event) {
        if (isMobilePortrait() || panelState.windows[winKey].mode !== 'floating') return;
        if (event.target instanceof Element && event.target.closest('button, input, select, a')) return;
        const stageRect = stage.getBoundingClientRect();
        const rect = panelEl.getBoundingClientRect();
        const left = rect.left - stageRect.left;
        const top = rect.top - stageRect.top;
        panelEl.classList.add('is-dragging', 'is-dragged');
        panelEl.style.left = Math.round(left) + 'px';
        panelEl.style.top = Math.round(top) + 'px';
        return { dx: left - event.clientX, dy: top - event.clientY };
      },
      move(event, { dx, dy }) {
        const rect = stage.getBoundingClientRect();
        const maxX = Math.max(4, rect.width - panelEl.getBoundingClientRect().width - 4);
        panelEl.style.left = Math.round(clamp(dx + event.clientX, 4, maxX)) + 'px';
        panelEl.style.top = Math.round(clamp(dy + event.clientY, 4, Math.max(4, rect.height - 64))) + 'px';
      },
      end() {
        panelEl.classList.remove('is-dragging');
        if (isMobilePortrait() || panelState.windows[winKey].mode !== 'floating') return;
        const x = Number.parseFloat(panelEl.style.left) || 0;
        const y = Number.parseFloat(panelEl.style.top) || 0;
        Object.assign(panelState.windows[winKey], { x, y });
        uiPrefs.update({ windows: { [winKey]: { x, y } } });
      },
    });
  }

  /** @param {HTMLElement | null} handle @param {PanelKey} windowKey @param {'left' | 'right'} edge */
  function attachPanelResizeHandle(handle, windowKey, edge) {
    if (!handle) return;
    const panel = windowKey === 'sidebar' ? sidebarPanelEl : editorUI.panelEl;
    bindPanelGesture(scope, window, handle, {
      start(event) {
        if (isMobilePortrait()) return;
        event.stopPropagation();
        panel.classList.add('is-resizing');
        const width = windowKey === 'editor' ? editorWorkspace.offsetWidth : panel.offsetWidth;
        return { width, x: event.clientX };
      },
      move(event, origin) {
        const delta = event.clientX - origin.x;
        const width = edge === 'left' ? origin.width - delta : origin.width + delta;
        const win = panelState.windows[windowKey];
        win.width = clampPanelSize({ width, height: win.height }).width;
        resizeCanvas(false);
      },
      end() {
        panel.classList.remove('is-resizing');
        uiPrefs.update({ windows: panelState.windows });
      },
    });
  }

  scope.onDestroy(() => clearTimeout(hideToastTimer));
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

  scope.listen(btnToggleSidebar, 'click', () => {
    setWindowOpen('sidebar', !panelState.sidebarOpen);
  });

  scope.listen(btnCloseSidebar, 'click', () => {
    setWindowOpen('sidebar', false);
  });

  scope.listen(btnSidebarMode, 'click', () => toggleWindowMode('sidebar'));
  scope.listen(btnEditorMode, 'click', () => toggleWindowMode('editor'));

  scope.listen(btnSidebarExpand, 'click', () => {
    panelState.sheetExpanded = !panelState.sheetExpanded;
    syncPanelLayout();
  });

  scope.listen(tabBuildings, 'click', () => setSidebarTab('buildings'));
  scope.listen(tabFiles, 'click', () => setSidebarTab('files'));
  scope.listen(tabGenerate, 'click', () => setSidebarTab('generate'));

  scope.listen(btnToggleEditor, 'click', () => {
    setWindowOpen('editor', !panelState.editorOpen);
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

  attachPanelResizeHandle(document.getElementById('sidebar-resize-handle'), 'sidebar', 'right');
  attachPanelResizeHandle(document.getElementById('editor-resize-handle'), 'editor', 'left');

  return { getLeftInset, getRightInset, getBottomInset, setSidebarTab, syncPanelLayout, setWindowOpen, toggleWindowMode, resetWindowLayout, toggleAllPanelsMode };
}
