// @ts-check
import { requiredButton, requiredElement, requiredInput } from '../controls.js';
import { createEditorActions } from '../../app/editorActions.js';
import { createBuildingEditorController } from '../buildingEditor.js';

export function editorControls() {
  return {
    panelEl: requiredElement('building-editor-panel'),
    titleEl: requiredElement('editor-title'),
    editorSection: requiredElement('editor-section'),
    emptySelection: requiredElement('empty-selection'),
    general: {
      inputName: requiredInput('input-name'),
      btnRerollName: requiredButton('btn-reroll-name'),
      metricArchHeightEl: requiredElement('metric-arch-height'),
      metricTipEl: requiredElement('metric-tip'),
      metricRoofEl: requiredElement('metric-roof'),
      metricTopFloorEl: requiredElement('metric-top-floor'),
      metricFloorsInclEl: requiredElement('metric-floors-incl'),
      metricFloorsExclEl: requiredElement('metric-floors-excl'),
      btnLayerFg: requiredButton('btn-layer-fg'),
      btnLayerBg: requiredButton('btn-layer-bg'),
      inputWidthRange: requiredInput('input-width-range'),
      inputWidthNum: requiredInput('input-width-num'),
      btnSiteWidthLock: requiredButton('btn-site-width-lock'),
      inputXNum: requiredInput('input-x-num'),
    },
    facade: {
      toneSwatchesEl: requiredElement('tone-swatches'),
      inputCustomTone: requiredInput('input-custom-tone'),
      customToneHexEl: requiredElement('custom-tone-hex'),
      customToneClampedEl: requiredElement('custom-tone-clamped-note'),
    },
    structure: {
      structLargestWidthEl: requiredElement('struct-largest-width'),
      structSiteWidthEl: requiredElement('struct-site-width'),
      structSetbacksEl: requiredElement('struct-setbacks'),
      btnAddTaperGroup: requiredButton('btn-add-taper-group'),
      taperGroupsListEl: requiredElement('taper-groups-list'),
      taperGroupsEmptyEl: requiredElement('taper-groups-empty'),
      bhElevBadgeEl: requiredElement('bh-elev-badge'),
      inputBhHeight: requiredInput('input-bh-height'),
      inputBhWidth: requiredInput('input-bh-width'),
      inputBhOffset: requiredInput('input-bh-offset'),
      btnBhLeft: requiredButton('btn-bh-left'),
      btnBhCenter: requiredButton('btn-bh-center'),
      btnBhRight: requiredButton('btn-bh-right'),
      inputBhApex: requiredInput('input-bh-apex'),
      inputBhIntegrateEq: requiredInput('input-bh-integrate-eq'),
      bhIntFloorsRow: requiredElement('bh-int-floors-row'),
      inputBhIntFloors: requiredInput('input-bh-int-floors'),
      bhIntFloorsHint: requiredElement('bh-int-floors-hint'),
      bhTaperRow: requiredElement('bh-taper-row'),
      inputBhTaperL: requiredInput('input-bh-taper-l'),
      inputBhTaperR: requiredInput('input-bh-taper-r'),
    },
    zones: {
      hierarchyEmpty: requiredElement('hierarchy-empty'),
      zoneNavigation: requiredElement('zone-navigation'),
      zoneRows: requiredElement('zone-rows'),
      zoneCount: requiredElement('zone-count'),
      zonePrompt: requiredElement('zone-prompt'),
      zoneHighlightBarEl: requiredElement('zone-highlight-bar'),
      zoneHighlightNameEl: requiredElement('zone-highlight-name'),
      btnClearZoneHighlight: requiredButton('btn-clear-zone-highlight'),
      btnAddZone: requiredButton('btn-add-zone'),
      btnAddMech: requiredButton('btn-add-mech'),
      zonesListEl: requiredElement('zones-list'),
    },
    btnDuplicate: requiredButton('btn-duplicate'),
    btnRemove: requiredButton('btn-remove'),
    btnClose: requiredButton('btn-close-editor'),
    btnExpand: requiredButton('btn-editor-expand'),
  };
}

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'selection' | 'store' | 'uiPrefs' | 'edits' | 'syncAllViews'
 *   | 'announce' | 'commands' | 'panelState' | 'getWindows'
 *   | 'buildings'>} options
 */
export function mountEditor({
  selection, store, uiPrefs, edits, syncAllViews, announce,
  commands, panelState, getWindows, buildings,
}) {
  const { duplicateBuildingByKey, removeBuildingByKey, rerollBuilding } = buildings;
  /** @type {import('../../types/editor.js').EditorActions} */
  const editorActions = {
    ...createEditorActions({ store, selection, commands, edits, announce }),
    onSync: () => syncAllViews(),
    onRerollName: () => rerollBuilding(selection.buildingKey),
    onAddZone: /** @param {import('../../types/domain.js').AddedKind} kind */ (kind) => {
      if (!selection.buildingKey) return;
      if (edits.addZone(selection.buildingKey, kind, { selectAdded: true })) {
        announce(kind === 'mechanical' ? 'Added mechanical floor zone.' : 'Added occupied floor zone.');
      }
    },
    onDuplicate: () => {
      if (selection.buildingKey) duplicateBuildingByKey(selection.buildingKey);
    },
    onRemove: () => removeBuildingByKey(selection.buildingKey),
  };

  const editorUI = createBuildingEditorController({
    ...editorControls(),
    getHighlightedZoneKey: () => selection.zoneKey,
    getZonePositionMode: () => uiPrefs.get().defaults.zonePositionMode || 'align',
    callbacks: {
      onHighlightZone: /** @param {string | null} zoneKey */ (zoneKey) => {
        selection.selectZone(zoneKey);
        syncAllViews();
      },
      ...editorActions,
      onRequestClose: () => {
        getWindows().setWindowOpen('editor', false);
      },
      onToggleExpand: () => {
        panelState.sheetExpanded = !panelState.sheetExpanded;
        getWindows().syncPanelLayout();
      },
    },
  });

  return { editorUI, editorActions };
}
