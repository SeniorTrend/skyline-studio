// @ts-check
/** @param {Pick<import('../types/session.js').Store, 'getByKey'>} store */
export function createEditorSelection(store) {
  /** @type {{ buildingKey: string | null, zoneKey: string | null }} */
  let current = { buildingKey: null, zoneKey: null };

  // Zone keys are local to a building. Revalidate both keys after edits and history restores.
  /** @param {string | null} buildingKey @param {string | null} zoneKey */
  function select(buildingKey, zoneKey) {
    const building = buildingKey ? store.getByKey(buildingKey) : null;
    current = {
      buildingKey: building?.key ?? null,
      zoneKey: zoneKey && building?.zones.some(zone => zone.key === zoneKey) ? zoneKey : null,
    };
  }

  return {
    get buildingKey() { return current.buildingKey; },
    get zoneKey() { return current.zoneKey; },
    /** @param {string | null} key */
    selectBuilding(key) { select(key, key === current.buildingKey ? current.zoneKey : null); },
    /** @param {string | null} key */
    selectZone(key) { select(current.buildingKey, key); },
    reconcile() { select(current.buildingKey, current.zoneKey); },
    clear() { select(null, null); },
  };
}
