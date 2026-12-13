// @ts-check
/** @import {Building, BuildingInput, TaperInput, ZoneInput} from '../types/domain.js' */
/** @import {Selection, Store} from '../types/session.js' */

/**
 * Both editors use the current selection at invocation time. Only a successful
 * mutation may mark a building edited or create a history entry.
 * @param {{
 *   store: Store, selection: Selection, commands: ReturnType<typeof import('./skylineCommands.js').createSkylineCommands>,
 *   onEdit: (label: string) => void, announce: (message: string) => void
 * }} options
 */
export function createEditorActions({ store, selection, commands, onEdit, announce }) {
  /**
   * @param {string | ((building: Building) => string)} label
   * @param {(building: Building) => Building | null} mutate
   */
  function edit(label, mutate) {
    const current = selection.buildingKey && store.getByKey(selection.buildingKey);
    if (!current) return false;
    if (current.locked) {
      announce(current.name + ' is locked. Unlock it before editing.');
      return false;
    }
    const result = mutate(current);
    if (!result || result === current) return false;
    if (!result.userEdited) store.update(current.key, { userEdited: true });
    onEdit(typeof label === 'function' ? label(current) : label);
    return true;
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
        if (!b.zones.some(zone => zone.key === zoneKey)) return null;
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
        if (selection.zoneKey === zoneKey) selection.zoneKey = null;
        announce('Removed ' + label + '.');
      }
    },
  };
}
