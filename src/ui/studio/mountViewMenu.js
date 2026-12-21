// @ts-check
/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'scope' | 'panelState' | 'windows' | 'toggleFpsCounter' | 'toggleMeasureMode'
 *   | 'toggleTracePanel' | 'quickTour'>} options
 */
export function mountViewMenu({
  scope, panelState, windows, toggleFpsCounter, toggleMeasureMode, toggleTracePanel, quickTour,
}) {
  const { setWindowOpen, toggleWindowMode, setSidebarTab, resetWindowLayout } = windows;
  // Classic UI View Dropdown Menu
  const btnViewMenu = document.getElementById('btn-view-menu');
  const viewMenuEl = document.getElementById('view-menu-dropdown');

  function closeViewMenu() {
    if (!viewMenuEl || viewMenuEl.hidden) return;
    viewMenuEl.hidden = true;
    btnViewMenu?.setAttribute('aria-expanded', 'false');
  }

  scope.listen(btnViewMenu, 'click', (e) => {
    e.stopPropagation();
    if (!viewMenuEl || !btnViewMenu) return;
    const open = viewMenuEl.hidden;
    viewMenuEl.hidden = !open;
    btnViewMenu.setAttribute('aria-expanded', String(open));
    if (open) {
      const r = btnViewMenu.getBoundingClientRect();
      viewMenuEl.style.top = `${Math.round(r.bottom + 4)}px`;
      viewMenuEl.style.left = `${Math.round(Math.min(Math.max(4, window.innerWidth - viewMenuEl.offsetWidth - 4), r.left))}px`;
    }
  });

  scope.listen(document, 'pointerdown', (e) => {
    if (!viewMenuEl || viewMenuEl.hidden) return;
    if (e.target instanceof Node && !viewMenuEl.contains(e.target) && !btnViewMenu?.contains(e.target)) closeViewMenu();
  });
  scope.listen(window,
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

  scope.listen(document.getElementById('vm-sidebar-toggle'), 'click', () => {
    setWindowOpen('sidebar', !panelState.sidebarOpen);
  });
  scope.listen(document.getElementById('vm-sidebar-mode'), 'click', () => {
    toggleWindowMode('sidebar');
  });
  scope.listen(document.getElementById('vm-editor-toggle'), 'click', () => {
    setWindowOpen('editor', !panelState.editorOpen);
  });
  scope.listen(document.getElementById('vm-editor-mode'), 'click', () => {
    toggleWindowMode('editor');
  });
  scope.listen(document.getElementById('vm-open-files'), 'click', () => {
    setWindowOpen('sidebar', true);
    setSidebarTab('files');
    closeViewMenu();
  });
  scope.listen(document.getElementById('vm-reset-windows'), 'click', () => {
    resetWindowLayout();
    closeViewMenu();
  });
  scope.listen(document.getElementById('toggle-hierarchy'), 'click', closeViewMenu);
  scope.listen(document.getElementById('toggle-diagnostics'), 'click', closeViewMenu);
  scope.listen(document.getElementById('vm-toggle-fps'), 'click', () => {
    toggleFpsCounter();
    closeViewMenu();
  });
  scope.listen(document.getElementById('vm-toggle-measure'), 'click', () => {
    toggleMeasureMode();
    closeViewMenu();
  });
  scope.listen(document.getElementById('vm-toggle-trace'), 'click', () => {
    toggleTracePanel();
    closeViewMenu();
  });
  scope.listen(document.getElementById('vm-start-tour'), 'click', () => {
    closeViewMenu();
    quickTour.start();
  });
}
