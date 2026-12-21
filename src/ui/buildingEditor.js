// @ts-check
// Decoupled Building Editor shell orchestrator.
// Coordinates the General, Zones, Structure and Facade tabs and the persistent action bar
// (Cut, Copy, Paste, Duplicate, Delete) while delegating each tab's DOM logic to src/ui/editor/*.

import { createControllerScope } from './controllerScope.js';
import { createGeneralTabController } from './editor/generalTab.js';
import { createZonesTabController } from './editor/zonesTab.js';
import { createStructureTabController } from './editor/structureTab.js';
import { createFacadeTabController } from './editor/facadeTab.js';

/** @param {import('../types/editor.js').EditorOptions} options */
export function createBuildingEditorController(options) {
  const { panelEl, titleEl, editorSection, emptySelection, btnDuplicate, btnRemove, btnClose, btnExpand, callbacks } = options;
  const scope = createControllerScope();
  /** @type {string | null} */
  let currentBuildingKey = null;
  let activeTab = 'general';

  const getCurrentBuildingKey = () => currentBuildingKey;
  const { onUpdate, onSync, onRerollName } = callbacks;
  const generalTab = createGeneralTabController({
    ...options.general, getCurrentBuildingKey, callbacks: { onUpdate, onSync, onRerollName },
  });
  const facadeTab = createFacadeTabController({
    ...options.facade, getCurrentBuildingKey, callbacks: { onUpdate, onSync },
  });
  const zonesTab = createZonesTabController({
    ...options.zones, getCurrentBuildingKey,
    getHighlightedZoneKey: options.getHighlightedZoneKey,
    getZonePositionMode: options.getZonePositionMode,
    callbacks: {
      onSync,
      onHighlightZone(key) {
        if (key) setActiveTab('zones');
        callbacks.onHighlightZone(key);
      },
      onAddZone: callbacks.onAddZone,
      onUpdateZone: callbacks.onUpdateZone,
      onMoveZone: callbacks.onMoveZone,
      onRemoveZone: callbacks.onRemoveZone,
    },
  });
  const structureTab = createStructureTabController({
    ...options.structure, getCurrentBuildingKey,
    callbacks: {
      onUpdate, onSync,
      onAddTaperGroup: callbacks.onAddTaperGroup,
      onUpdateTaperGroup: callbacks.onUpdateTaperGroup,
      onRemoveTaperGroup: callbacks.onRemoveTaperGroup,
      onAssignTaperGroup: callbacks.onAssignTaperGroup,
    },
  });

  // Only the editor shell coordinates navigation between tabs.
  const tabButtons = /** @type {NodeListOf<HTMLElement>} */ (panelEl.querySelectorAll('[data-editor-tab]'));
  const tabPanels = /** @type {NodeListOf<HTMLElement>} */ (panelEl.querySelectorAll('[data-editor-tabpanel]'));

  /** @param {string} nextTab */
  function setActiveTab(nextTab) {
    activeTab = nextTab;
    const workspace = editorSection.parentElement;
    if (workspace) workspace.scrollTop = 0;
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
      zonesTab.reset();
      structureTab.reset();
      return;
    }

    titleEl.textContent = selected.name;
    editorSection.hidden = false;
    emptySelection.hidden = true;

    generalTab.render(selected);
    zonesTab.render(selected);
    structureTab.render(selected);
    facadeTab.render(selected);
  }

  function getActiveTab() {
    return activeTab;
  }

  scope.onDestroy(generalTab.destroy);
  scope.onDestroy(zonesTab.destroy);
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
