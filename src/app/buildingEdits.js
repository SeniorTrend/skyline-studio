// @ts-check
/** @import {Building, AddedKind} from '../types/domain.js' */
import { LIMITS } from '../constants.js';
import { addZoneLabel } from './zoneCommands.js';

/**
 * All edits to an existing building resolve the target at execution time.
 * Drag previews invalidate the scene immediately but the gesture owns the undo step.
 * @param {Pick<import('../types/controllers.js').StudioServices,
 * 'store' | 'selection' | 'commands' | 'announce' | 'markBuildingsChanged' | 'syncAllViews'>} options
 */
export function createBuildingEdits({ store, selection, commands, announce, markBuildingsChanged, syncAllViews }) {
  /**
   * @param {string | null} key
   * @param {string | ((building: Building) => string)} label
   * @param {(building: Building) => Building | null} mutate
   * @param {'edit' | 'drag'} [mode]
   */
  function edit(key, label, mutate, mode = 'edit') {
    const current = key && store.getByKey(key);
    if (!current) return false;
    if (current.locked) {
      announce(current.name + ' is locked. Unlock it before editing.');
      return false;
    }
    const result = mutate(current);
    if (!result || result === current) return false;
    if (!result.userEdited) store.update(current.key, { userEdited: true });
    selection.reconcile();
    markBuildingsChanged({
      label: typeof label === 'function' ? label(current) : label,
      recordHistory: mode === 'edit',
    });
    syncAllViews();
    return true;
  }

  /** @param {string} key @param {AddedKind} kind */
  function addZone(key, kind, { selectAdded = false } = {}) {
    return edit(key, addZoneLabel(kind), () => {
      const result = commands.addZone({ buildingKey: key, kind });
      if (!result.ok) {
        announce('Height capped at ' + LIMITS.MAX_BUILDING_HEIGHT + ' m ceiling — cannot add another zone.');
        return null;
      }
      if (result.widthCapped && result.capWidth) {
        announce('Width capped to ' + result.capWidth + ' m to match the zone below.');
      }
      if (selectAdded && selection.buildingKey === key && result.zone) selection.selectZone(result.zone.key);
      return result.building;
    });
  }

  /** @param {import('../types/interaction.js').ResizePatch} change */
  function applyDrag(change) {
    return edit(change.buildingKey, 'Drag', b => {
      if (change.type === 'zone') return store.updateZone(b.key, change.zoneKey, change.patch);
      return store.update(b.key, { ...change.patch, userEdited: true });
    }, 'drag');
  }

  // Visibility and locking are outliner commands, allowed even for locked buildings.
  /** @param {string} key @param {'locked' | 'hidden'} field */
  function toggle(key, field) {
    const b = store.getByKey(key);
    if (!b) return;
    const locking = field === 'locked';
    const enable = locking ? ['Lock', 'Locked'] : ['Hide', 'Hidden'];
    const disable = locking ? ['Unlock', 'Unlocked'] : ['Show', 'Shown'];
    const [verb, status] = b[field] ? disable : enable;
    store.update(key, { [field]: !b[field] });
    markBuildingsChanged({ label: verb + ' ' + b.name });
    syncAllViews();
    announce(status + ' ' + b.name + '.');
  }

  return {
    edit, addZone, applyDrag,
    /** @param {string} key */
    toggleLocked: key => toggle(key, 'locked'),
    /** @param {string} key */
    toggleHidden: key => toggle(key, 'hidden'),
    /** @param {number} delta */
    nudge: delta => edit(selection.buildingKey, b => 'Nudge ' + b.name,
      b => store.update(b.key, { x: b.x + delta, userEdited: true })),
    /** @param {string} key @param {string} layer */
    moveLayer: (key, layer) => edit(key, b => 'Move ' + b.name + ' Layer',
      b => store.update(b.key, { layer, userEdited: true })),
    /** @param {string | null} key */
    rerollName(key) {
      return edit(key, 'Reroll Name', b => {
        const updated = commands.rerollBuildingName(b.key);
        if (updated) announce('Renamed building to ' + updated.name + '.');
        return updated;
      });
    },
  };
}
