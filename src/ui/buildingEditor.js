// Decoupled Building Editor shell orchestrator.
// Coordinates the 3 sub-tabs (General, Structure, Facade) and the persistent action bar
// (Cut, Copy, Paste, Duplicate, Delete) while delegating each tab's DOM logic to src/ui/editor/*.

import { createGeneralTabController } from './editor/generalTab.js';
import { createStructureTabController } from './editor/structureTab.js';
import { createFacadeTabController } from './editor/facadeTab.js';

export function createBuildingEditorController({
  panelEl,
  titleEl,
  editorSection,
  emptySelection,
  inputName,
  btnRerollName,
  metricArchHeightEl,
  metricTipEl,
  metricRoofEl,
  metricTopFloorEl,
  metricFloorsInclEl,
  metricFloorsExclEl,
  btnLayerFg,
  btnLayerBg,
  inputWidthRange,
  inputWidthNum,
  btnSiteWidthLock,
  inputXNum,
  toneSwatchesEl,
  inputCustomTone,
  customToneHexEl,
  customToneClampedEl,
  structLargestWidthEl,
  structSiteWidthEl,
  structSetbacksEl,
  zoneHighlightBarEl,
  zoneHighlightNameEl,
  btnClearZoneHighlight,
  btnAddTaperGroup,
  taperGroupsListEl,
  taperGroupsEmptyEl,
  bhElevBadgeEl,
  inputBhHeight,
  inputBhWidth,
  inputBhOffset,
  btnBhLeft,
  btnBhCenter,
  btnBhRight,
  inputBhApex,
  inputBhIntegrateEq,
  bhIntFloorsRow,
  inputBhIntFloors,
  bhIntFloorsHint,
  bhTaperRow,
  inputBhTaperL,
  inputBhTaperR,
  btnAddZone,
  btnAddMech,
  selectAddZoneKind,
  zonesListEl,
  getHighlightedZoneKey,
  getZonePositionMode,
  btnDuplicate,
  btnRemove,
  btnClose,
  btnExpand,
  callbacks,
}) {
  let currentBuildingKey = null;
  let activeTab = 'general';

  const getCurrentBuildingKey = () => currentBuildingKey;

  const generalTab = createGeneralTabController({
    inputName,
    btnRerollName,
    metricArchHeightEl,
    metricTipEl,
    metricRoofEl,
    metricTopFloorEl,
    metricFloorsInclEl,
    metricFloorsExclEl,
    btnLayerFg,
    btnLayerBg,
    inputWidthRange,
    inputWidthNum,
    btnSiteWidthLock,
    inputXNum,
    getCurrentBuildingKey,
    callbacks,
  });

  const structureTab = createStructureTabController({
    panelEl,
    structLargestWidthEl,
    structSiteWidthEl,
    structSetbacksEl,
    zoneHighlightBarEl,
    zoneHighlightNameEl,
    btnClearZoneHighlight,
    btnAddTaperGroup,
    taperGroupsListEl,
    taperGroupsEmptyEl,
    bhElevBadgeEl,
    inputBhHeight,
    inputBhWidth,
    inputBhOffset,
    btnBhLeft,
    btnBhCenter,
    btnBhRight,
    inputBhApex,
    inputBhIntegrateEq,
    bhIntFloorsRow,
    inputBhIntFloors,
    bhIntFloorsHint,
    bhTaperRow,
    inputBhTaperL,
    inputBhTaperR,
    btnAddZone,
    btnAddMech,
    selectAddZoneKind,
    zonesListEl,
    getCurrentBuildingKey,
    getHighlightedZoneKey,
    getZonePositionMode,
    callbacks,
  });

  const facadeTab = createFacadeTabController({
    toneSwatchesEl,
    inputCustomTone,
    customToneHexEl,
    customToneClampedEl,
    getCurrentBuildingKey,
    callbacks,
  });

  // Sub-tab switching (General | Structure | Facade)
  const tabButtons = panelEl ? Array.from(panelEl.querySelectorAll('[data-editor-tab]')) : [];
  const tabPanels = panelEl ? Array.from(panelEl.querySelectorAll('[data-editor-tabpanel]')) : [];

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
    btn.addEventListener('click', () => {
      if (btn.dataset.editorTab) setActiveTab(btn.dataset.editorTab);
    });
  }
  if (tabButtons.length > 0) setActiveTab('general');

  btnDuplicate.addEventListener('click', () => {
    if (currentBuildingKey) callbacks.onDuplicate();
  });
  btnRemove.addEventListener('click', () => {
    if (currentBuildingKey) callbacks.onRemove();
  });
  btnClose.addEventListener('click', () => callbacks.onRequestClose());
  btnExpand.addEventListener('click', () => callbacks.onToggleExpand());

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

  return {
    panelEl,
    btnExpand,
    getActiveTab,
    setActiveTab,
    render,
  };
}
