// @ts-check
// Decoupled Building Editor shell orchestrator.
// Coordinates the 3 sub-tabs (General, Structure, Facade) and the persistent action bar
// (Cut, Copy, Paste, Duplicate, Delete) while delegating each tab's DOM logic to src/ui/editor/*.

import { createControllerScope } from './controllerScope.js';
import { createGeneralTabController } from './editor/generalTab.js';
import { createStructureTabController } from './editor/structureTab.js';
import { createFacadeTabController } from './editor/facadeTab.js';

/** @param {import('../types/editor.js').EditorOptions} options */
export function createBuildingEditorController(options) {
  const { panelEl, titleEl, editorSection, emptySelection, btnDuplicate, btnRemove, btnClose, btnExpand, callbacks } = options;
  const scope = createControllerScope();
  /** @type {string | null} */
  let currentBuildingKey = null;
  let activeTab = 'general';

  const controls = { ...options, getCurrentBuildingKey: () => currentBuildingKey };
  const generalTab = createGeneralTabController(controls);
  const structureTab = createStructureTabController(controls);
  const facadeTab = createFacadeTabController(controls);

  // Sub-tab switching (General | Structure | Facade)
  const tabButtons = /** @type {NodeListOf<HTMLElement>} */ (panelEl.querySelectorAll('[data-editor-tab]'));
  const tabPanels = /** @type {NodeListOf<HTMLElement>} */ (panelEl.querySelectorAll('[data-editor-tabpanel]'));

  /** @param {string} nextTab */
  function setActiveTab(nextTab) {
    activeTab = nextTab;
    for (const btn of tabButtons) {
      const isSelected = btn.dataset.editorTab === activeTab;
      btn.setAttribute('aria-selected', String(isSelected));
      btn.tabIndex = isSelected ? 0 : -1;
    }
    for (const pane of tabPanels) {
      pane.hidden = pane.dataset.editorTabpanel !== activeTab;
    }
  }

  for (const btn of tabButtons) {
    scope.listen(btn, 'click', () => {
      if (btn.dataset.editorTab) setActiveTab(btn.dataset.editorTab);
    });
  }
  if (tabButtons.length > 0) setActiveTab('general');

  scope.listen(btnDuplicate, 'click', () => {
    if (currentBuildingKey) callbacks.onDuplicate();
  });
  scope.listen(btnRemove, 'click', () => {
    if (currentBuildingKey) callbacks.onRemove();
  });
  scope.listen(btnClose, 'click', () => callbacks.onRequestClose());
  scope.listen(btnExpand, 'click', () => callbacks.onToggleExpand());

  /** @param {import('../types/domain.js').Building | null} selected */
  function render(selected) {
    currentBuildingKey = selected ? selected.key : null;
    if (!selected) {
      titleEl.textContent = 'Building Editor';
      editorSection.hidden = true;
      emptySelection.hidden = false;
      structureTab.reset();
      return;
    }

    titleEl.textContent = selected.name;
    editorSection.hidden = false;
    emptySelection.hidden = true;

    generalTab.render(selected);
    structureTab.render(selected);
    facadeTab.render(selected);
  }

  function getActiveTab() {
    return activeTab;
  }

  scope.onDestroy(generalTab.destroy);
  scope.onDestroy(structureTab.destroy);
  scope.onDestroy(facadeTab.destroy);
  return {
    destroy: scope.destroy,
    panelEl,
    btnExpand,
    getActiveTab,
    setActiveTab,
    render,
  };
}
