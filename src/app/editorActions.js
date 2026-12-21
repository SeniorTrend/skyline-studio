// @ts-check
/** @import {Building, BuildingInput, TaperInput, ZoneInput} from '../types/domain.js' */

/** @param {Pick<import('../types/controllers.js').StudioServices,
 * 'store' | 'selection' | 'commands' | 'edits' | 'announce'>} options */
export function createEditorActions({ store, selection, commands, edits, announce }) {
  /**
   * @param {string | ((building: Building) => string)} label
   * @param {(building: Building) => Building | null} mutate
   */
  function edit(label, mutate) {
    return edits.edit(selection.buildingKey, label, mutate);
  }

  return {
    /** @param {BuildingInput} patch */
    onUpdate(patch) {
      edit(b => 'Edit ' + b.name, b => store.update(b.key, { ...patch, userEdited: true }));
    },
    onAddTaperGroup() {
      edit('Add Taper Set', b => store.addTaperGroup(b.key));
    },
    /** @param {string} groupKey @param {TaperInput} patch */
    onUpdateTaperGroup(groupKey, patch) {
      edit('Edit Taper Set', b => store.updateTaperGroup(b.key, groupKey, patch));
    },
    /** @param {string} groupKey */
    onRemoveTaperGroup(groupKey) {
      edit('Remove Taper Set', b => store.removeTaperGroup(b.key, groupKey));
    },
    /** @param {string} groupKey */
    onAssignTaperGroup(groupKey, { includeLobby = false } = {}) {
      const changed = edit('Assign Taper Set', b => store.assignTaperGroupToZones(b.key, groupKey, { includeLobby }));
      if (changed) announce(includeLobby
        ? 'Applied Taper Set to all zones including Lobby.'
        : 'Applied Taper Set to all zones above Lobby.');
    },
    /** @param {string} zoneKey @param {ZoneInput} patch */
    onUpdateZone(zoneKey, patch) {
      edit(b => 'Edit ' + b.name + ' Zone', b => {
        const updated = store.updateZone(b.key, zoneKey, patch);
        const zone = updated?.zones.find(item => item.key === zoneKey);
        if (zone) commands.rememberZoneTemplate(b.key, zone);
        return updated;
      });
    },
    /** @param {string} zoneKey @param {number} delta */
    onMoveZone(zoneKey, delta) {
      edit(b => 'Reorder ' + b.name + ' Zone', b => store.moveZone(b.key, zoneKey, delta));
    },
    /** @param {string} zoneKey @param {string} label */
    onRemoveZone(zoneKey, label) {
      if (edit('Remove ' + label, b => store.removeZone(b.key, zoneKey))) {
        announce('Removed ' + label + '.');
      }
    },
  };
}
