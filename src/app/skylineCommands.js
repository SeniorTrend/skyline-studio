// @ts-check
/** @import * as Session from '../types/session.js' */
/** @import * as Domain from '../types/domain.js' */
// Headless application use-case / command layer (zero DOM or Canvas dependencies).
// Centralizes building CRUD, zone inheritance memory, name rerolling, and seeded randomization
// so Classic UI, Pro Ribbon UI, context menus, and Node unit tests share one business-logic API.

import { LIMITS } from '../constants.js';
import { clamp, generateRandomSeedString, roundTo } from '../math.js';
import {
  createDefaultZonesForTarget,
  extractZoneTemplate,
  resolveInheritedZoneSpec,
} from '../buildingSchema.js';
import { generateRandomSkyline } from '../skylineGenerator.js';
import { generateBuildingName } from '../nameBank.js';

/** @param {Session.CommandOptions} options */
export function createSkylineCommands({ store, uiPrefs }) {
  /** @type {Record<string, Partial<Record<Domain.AddedKind, string>>>} */
  const lastZoneKeyByBuilding = Object.create(null);
  /** @type {Record<string, Domain.Footprint>} */
  const lastCreatedZoneByBuilding = Object.create(null);
  /** @type {{mode: 'copy' | 'cut', snapshot: ReturnType<typeof snapshotBuildingForClipboard>, pasteCount: number} | null} */
  let clipboard = null; // { mode: 'copy' | 'cut', snapshot, pasteCount }

  /** @param {Domain.Building} src */
  function snapshotBuildingForClipboard(src) {
    return {
      name: src.name,
      x: src.x,
      width: src.width,
      layer: src.layer,
      tone: src.tone,
      showZoneDividers: src.showZoneDividers,
      taperGroups: (src.taperGroups || []).map((g) => ({ ...g })),
      zones: src.zones.map((z) => ({ ...z })),
      bulkhead: { ...src.bulkhead },
    };
  }

  /** @param {string} key */
  function copyBuilding(key) {
    const src = store.getByKey(key);
    if (!src) return { ok: false, reason: 'not_found', building: null };
    clipboard = {
      mode: 'copy',
      snapshot: snapshotBuildingForClipboard(src),
      pasteCount: 0,
    };
    return { ok: true, building: src };
  }

  /** @param {string} key */
  function cutBuilding(key) {
    const result = removeBuilding(key);
    if (result.removed) {
      clipboard = {
        mode: 'cut',
        snapshot: snapshotBuildingForClipboard(result.removed),
        pasteCount: 0,
      };
    }
    return result;
  }

  function getBuildingAvailability() {
    const count = store.getAll().length;
    const atLimit = count >= LIMITS.MAX_BUILDINGS_PER_SAVE;
    return { count, atLimit, canPaste: hasClipboard() && !atLimit };
  }

  /** @param {string | null} key */
  function getSelectionAvailability(key) {
    const building = key ? store.getByKey(key) : null;
    const availability = getBuildingAvailability();
    return {
      ...availability,
      canEdit: Boolean(building && !building.locked),
      canCopy: Boolean(building),
      canDuplicate: Boolean(building && !availability.atLimit),
    };
  }

  /** @param {{worldX?: number | null, rng?: () => number}} [options] */
  function pasteBuilding({ worldX = null, rng = Math.random } = {}) {
    if (!clipboard?.snapshot) return { ok: false, reason: 'empty', building: null };
    if (getBuildingAvailability().atLimit) {
      return { ok: false, reason: 'cap_reached', building: null };
    }
    const snap = clipboard.snapshot;
    const existingNames = new Set(store.getAll().map((b) => b.name));
    const name = existingNames.has(snap.name)
      ? generateBuildingName({ existingNames, rng })
      : snap.name;

    let targetX;
    if (worldX !== null && Number.isFinite(Number(worldX))) {
      targetX = roundTo(Number(worldX) - snap.width / 2, 0);
    } else if (clipboard.mode === 'cut' && clipboard.pasteCount === 0) {
      targetX = snap.x;
    } else {
      targetX = roundTo(snap.x + (snap.width + 16) * (clipboard.pasteCount + 1), 1);
    }

    const pasted = store.add(
      {
        name,
        x: targetX,
        width: snap.width,
        layer: snap.layer,
        tone: snap.tone,
        showZoneDividers: snap.showZoneDividers,
        taperGroups: (snap.taperGroups || []).map((g) => ({ ...g })),
        zones: snap.zones.map((z) => ({ ...z })),
        bulkhead: { ...snap.bulkhead },
      },
      rng
    );
    if (!pasted) return { ok: false, reason: 'cap_reached', building: null };
    clipboard.pasteCount += 1;
    return { ok: true, building: pasted };
  }

  function getClipboard() {
    return clipboard ? { mode: clipboard.mode, name: clipboard.snapshot.name } : null;
  }

  function hasClipboard() {
    return Boolean(clipboard?.snapshot);
  }

  function clearClipboard() {
    clipboard = null;
  }

  /**
   * @param {string} buildingKey
   * @param {Domain.Zone} zone
   */
  function rememberZoneTemplate(buildingKey, zone) {
    if (!zone || (zone.kind !== 'occupied' && zone.kind !== 'mechanical')) return null;
    const template = extractZoneTemplate(zone);
    if (!lastZoneKeyByBuilding[buildingKey]) lastZoneKeyByBuilding[buildingKey] = {};
    lastZoneKeyByBuilding[buildingKey][zone.kind] = zone.key;
    // Absolute placement and Taper Set references belong to this building only.
    const portable = { ...template };
    delete portable.width;
    delete portable.offsetRatio;
    delete portable.taperGroupKey;
    uiPrefs?.update({ lastZoneGlobal: { [zone.kind]: portable } });
    return template;
  }

  function clearZoneMemory() {
    for (const k of Object.keys(lastZoneKeyByBuilding)) {
      delete lastZoneKeyByBuilding[k];
    }
    for (const k of Object.keys(lastCreatedZoneByBuilding)) {
      delete lastCreatedZoneByBuilding[k];
    }
  }

  /**
   * @param {string} buildingKey
   * @param {Domain.AddedKind} kind
   */
  function addInheritedZone(buildingKey, kind) {
    const building = store.getByKey(buildingKey);
    if (!building || building.locked) return null;
    const prefs = uiPrefs?.get?.() || {};
    // Resolve the current zone so changes to its Taper Set are immediately visible.
    const rememberedKey = lastZoneKeyByBuilding[buildingKey]?.[kind];
    const remembered = building.zones.find(zone => zone.key === rememberedKey && zone.kind === kind);
    const spec = resolveInheritedZoneSpec({
      building,
      kind,
      rememberedZone: remembered,
      lastZoneGlobal: prefs.lastZoneGlobal,
      lastCreatedZone: lastCreatedZoneByBuilding[buildingKey] || null,
      defaults: prefs.defaults,
    });
    const updated = store.addZone(buildingKey, spec);
    if (!updated) return null;
    const added = updated?.zones?.[updated.zones.length - 1] || null;
    if (added) {
      rememberZoneTemplate(buildingKey, added);
      lastCreatedZoneByBuilding[buildingKey] = {
        width: added.width,
        offsetRatio: added.offsetRatio,
      };
    }
    return {
      building: updated,
      zone: added,
      widthCapped: Boolean(spec._widthCapped),
      capWidth: spec._capWidth ?? null,
    };
  }

  /** @param {number | null} [worldX] */
  function addRandomBuilding(worldX = null, rng = Math.random) {
    if (getBuildingAvailability().atLimit) {
      return { ok: false, reason: 'cap_reached', building: null };
    }
    const targetHeight = roundTo(70 + rng() * 230, 0);
    const width = roundTo(32 + rng() * 30, 0);
    const floorHeight = roundTo(
      LIMITS.DEFAULT_MIN_FLOOR_HEIGHT +
        rng() * (LIMITS.DEFAULT_MAX_FLOOR_HEIGHT - LIMITS.DEFAULT_MIN_FLOOR_HEIGHT),
      1
    );
    const lobbyHeight = roundTo(
      clamp(floorHeight + 2.0 + rng() * 3.0, floorHeight + 1.0, 12.0),
      1
    );

    const created = store.add(
      {
        x: worldX !== null ? roundTo(worldX - width / 2, 0) : undefined,
        width,
        zones: createDefaultZonesForTarget({ targetHeight, floorHeight, lobbyHeight }),
      },
      rng
    );
    if (!created) return { ok: false, reason: 'cap_reached', building: null };
    return { ok: true, building: created };
  }

  /** @param {string} key */
  function duplicateBuilding(key, rng = Math.random) {
    const src = store.getByKey(key);
    if (!src) return { ok: false, reason: 'not_found', building: null };
    const existingNames = new Set(store.getAll().map((b) => b.name));
    const copy = store.add(
      {
        name: generateBuildingName({ existingNames, rng }),
        x: roundTo(src.x + src.width + 16, 1),
        width: src.width,
        layer: src.layer,
        tone: src.tone,
        showZoneDividers: src.showZoneDividers,
        taperGroups: (src.taperGroups || []).map((g) => ({ ...g })),
        zones: src.zones.map((z) => ({ ...z })),
        bulkhead: { ...src.bulkhead },
      },
      rng
    );
    if (!copy) return { ok: false, reason: 'cap_reached', building: null };
    return { ok: true, building: copy };
  }

  /** @param {string} key */
  function removeBuilding(key) {
    const target = store.getByKey(key);
    if (!target) return { ok: false, reason: 'not_found', removed: null };
    if (target.locked) return { ok: false, reason: 'locked', removed: null };
    store.remove(key);
    delete lastZoneKeyByBuilding[key];
    delete lastCreatedZoneByBuilding[key];
    return { ok: true, removed: target };
  }

  /** @param {string} key */
  function rerollBuildingName(key, rng = Math.random) {
    const target = store.getByKey(key);
    if (!target || target.locked) return null;
    const existingNames = new Set(store.getAll().map((b) => b.name));
    const nextName = generateBuildingName({ existingNames, rng });
    return store.update(key, { name: nextName, hasCustomName: false, userEdited: true });
  }

  /** @param {Domain.GeneratorConfig} config */
  function randomizeSkyline(config, { useFreshSeed = false, rng = Math.random } = {}) {
    const nextConfig = {
      ...config,
      seed: useFreshSeed ? generateRandomSeedString(rng) : config.seed,
    };
    const buildings = generateRandomSkyline({
      count: nextConfig.count,
      minHeight: nextConfig.minHeight,
      maxHeight: nextConfig.maxHeight,
      distribution: nextConfig.distribution,
      mean: nextConfig.mean,
      stdDev: nextConfig.stdDev,
      includeBackgroundLayer: nextConfig.includeBackgroundLayer,
      seed: nextConfig.seed,
    });
    store.replaceAll(buildings);
    clearZoneMemory();
    return { buildings, config: nextConfig };
  }

  return {
    rememberZoneTemplate,
    clearZoneMemory,
    addInheritedZone,
    addRandomBuilding,
    duplicateBuilding,
    removeBuilding,
    rerollBuildingName,
    randomizeSkyline,
    copyBuilding,
    cutBuilding,
    pasteBuilding,
    getClipboard,
    hasClipboard,
    getBuildingAvailability,
    getSelectionAvailability,
    clearClipboard,
  };
}
