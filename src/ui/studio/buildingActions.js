// @ts-check
import { LIMITS } from '../../constants.js';

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'store' | 'commands' | 'selection' | 'selectBuilding' | 'clearHover'
 *   | 'markBuildingsChanged' | 'syncAllViews' | 'getDialogs' | 'announce' | 'getRibbon'>} options
 */
export function buildingActions({
  store, commands, selection, selectBuilding, clearHover, markBuildingsChanged, syncAllViews,
  getDialogs, announce, getRibbon,
}) {
  /** @param {number | null} [worldX] */
  function addBuildingAt(worldX = null) {
    const res = commands.addRandomBuilding(worldX);
    if (!res.building) {
      announce(`Maximum of ${LIMITS.MAX_BUILDINGS_PER_SAVE} buildings per savefile reached.`);
      return;
    }
    markBuildingsChanged();
    selectBuilding(res.building.key, { ensureVisible: true, openEditor: true });
    announce(`Added ${res.building.name}, ${res.building.height} meters tall.`);
  }

  /** @param {string | null} key */
  function duplicateBuildingByKey(key) {
    if (!key) return;
    const res = commands.duplicateBuilding(key);
    if (!res.building) {
      if (res.reason === 'cap_reached') {
        announce(`Maximum of ${LIMITS.MAX_BUILDINGS_PER_SAVE} buildings reached.`);
      }
      return;
    }
    markBuildingsChanged();
    selectBuilding(res.building.key, { ensureVisible: true, openEditor: true });
    announce(`Duplicated building as ${res.building.name}.`);
  }

  /** @param {string} key */
  function forgetBuilding(key) {
    if (selection.buildingKey === key) {
      selection.buildingKey = null;
      selection.zoneKey = null;
    }
    clearHover(key);
  }

  /** @param {string} key */
  function performRemoveBuildingByKey(key) {
    const res = commands.removeBuilding(key);
    if (!res.removed) return;
    forgetBuilding(key);
    markBuildingsChanged({ label: `Delete ${res.removed.name}` });
    syncAllViews();
    announce(`Removed ${res.removed.name}.`);
  }

  /** @param {string | null} key */
  function removeBuildingByKey(key) {
    if (!key) return;
    const target = store.getByKey(key);
    if (!target) return;
    if (target.locked) {
      announce(`${target.name} is locked. Unlock it before deleting.`);
      return;
    }
    if (target.userEdited) {
      getDialogs().openDeleteBuildingConfirm({
        buildingName: target.name,
        onConfirm: () => performRemoveBuildingByKey(key),
      });
      return;
    }
    performRemoveBuildingByKey(key);
  }

  function syncClipboardControls(availability = commands.getBuildingAvailability()) {
    for (const key of ['btn-paste-building', 'btn-paste-top']) {
      const button = document.getElementById(key);
      if (button instanceof HTMLButtonElement) button.disabled = !availability.canPaste;
    }
    getRibbon()?.renderClipboard(availability);
  }

  /** @param {string | null} key */
  function copyBuildingByKey(key) {
    if (!key) return false;
    const res = commands.copyBuilding(key);
    if (!res.building) return false;
    syncClipboardControls();
    announce(`Copied ${res.building.name} to clipboard.`);
    return true;
  }

  /** @param {string | null} key */
  function cutBuildingByKey(key) {
    if (!key) return false;
    const target = store.getByKey(key);
    if (!target) return false;
    if (target.locked) {
      announce(`${target.name} is locked. Unlock it before cutting.`);
      return false;
    }
    const res = commands.cutBuilding(key);
    if (!res.removed) return false;
    forgetBuilding(key);
    markBuildingsChanged({ label: `Cut ${target.name}` });
    syncAllViews();
    announce(`Cut ${res.removed.name} to clipboard.`);
    return true;
  }

  /** @param {number | null} [worldX] */
  function pasteBuildingFromClipboard(worldX = null) {
    const res = commands.pasteBuilding({ worldX });
    if (!res.building) {
      if (res.reason === 'cap_reached') {
        announce(`Maximum of ${LIMITS.MAX_BUILDINGS_PER_SAVE} buildings reached.`);
      }
      return false;
    }
    markBuildingsChanged();
    selectBuilding(res.building.key, { ensureVisible: true, openEditor: true });
    announce(`Pasted ${res.building.name}.`);
    return true;
  }

  /** @param {string | null} key */
  function rerollBuilding(key) {
    if (!key) return;
    const cur = store.getByKey(key);
    if (!cur) return;
    if (cur.locked) {
      announce(cur.name + ' is locked. Unlock it before renaming.');
      return;
    }
    const updated = commands.rerollBuildingName(key);
    if (!updated) return;
    markBuildingsChanged({ label: 'Reroll Name' });
    syncAllViews();
    announce('Renamed building to ' + updated.name + '.');
  }

  return { addBuildingAt, duplicateBuildingByKey, removeBuildingByKey, syncClipboardControls, copyBuildingByKey, cutBuildingByKey, pasteBuildingFromClipboard, rerollBuilding };
}
