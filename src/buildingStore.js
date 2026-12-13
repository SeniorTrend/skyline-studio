// @ts-check
/** @import * as Domain from './types/domain.js' */
// Reactive in-memory building store with zone CRUD, lobby protection, bounds, and hit-testing.

import { LIMITS, ZONE_KINDS } from './constants.js';
import { DAYTIME_TONES } from './palettes.js';
import { generateBuildingName } from './nameBank.js';
import { roundTo } from './math.js';
import { getBuildingsBounds, hitTestBuildings } from './buildingGeometry.js';
import {
  MECH_DEFAULTS,
  createDefaultZonesForTarget,
  getNextMechanicalZoneLabel,
  getNextOccupiedZoneLabel,
  normalizeBuilding,
  normalizeLayer,
  normalizeTaperGroup,
  normalizeZone,
} from './buildingSchema.js';

/**
 * @param {Domain.BuildingInput[]} [initialBuildings]
 * @param {{ maxBuildings?: number }} [options]
 */
export function createBuildingStore(
  initialBuildings = [],
  { maxBuildings = LIMITS.MAX_BUILDINGS_PER_SAVE } = {}
) {
  const effectiveMax =
    maxBuildings === Infinity
      ? Infinity
      : Math.max(1, Math.floor(Number(maxBuildings) || LIMITS.MAX_BUILDINGS_PER_SAVE));
  const layerVersions = Object.create(null);

  /** @param {string} layer */
  function bumpLayer(layer) {
    if (!layer) return;
    layerVersions[layer] = (layerVersions[layer] || 0) + 1;
  }

  let buildings = initialBuildings
    .slice(0, effectiveMax)
    .map((b, i) => normalizeBuilding(b, `bldg-${i + 1}`));
  for (const b of buildings) bumpLayer(b.layer);
  let nextSeq = buildings.length + 1;

  function getAll() {
    return buildings;
  }

  /** @param {string} key */
  function getByKey(key) {
    return buildings.find((b) => b.key === key) || null;
  }

  function nextKey() {
    let key = `bldg-${nextSeq++}`;
    while (buildings.some((b) => b.key === key)) {
      key = `bldg-${nextSeq++}`;
    }
    return key;
  }

  /** @param {Domain.Building} building */
  function nextZoneKey(building) {
    let n = building.zones.length + 1;
    while (building.zones.some((z) => z.key === `zone-${n}`)) {
      n += 1;
    }
    return `zone-${n}`;
  }

  function findSuggestedX() {
    if (buildings.length === 0) return 120;
    const rightmost = Math.max(...buildings.map((b) => b.x + b.width));
    return roundTo(rightmost + 20, 1);
  }

  /** @param {Domain.BuildingInput} [partial] */
  function add(partial = {}, rng = Math.random) {
    if (buildings.length >= effectiveMax) return null;
    const key = nextKey();
    const width = partial.width ?? 44;
    const x = partial.x ?? findSuggestedX();
    const layer = normalizeLayer(partial.layer);
    const tone = partial.tone ?? DAYTIME_TONES[buildings.length % DAYTIME_TONES.length].key;

    const existingNames = new Set(buildings.map((b) => b.name));
    const name = partial.name || generateBuildingName({ existingNames, rng });

    const zones =
      Array.isArray(partial.zones) && partial.zones.length > 0
        ? partial.zones
        : createDefaultZonesForTarget({
            targetHeight: partial.height ?? 140,
            floorHeight: partial.floorHeight ?? 4.0,
            lobbyHeight: partial.lobbyHeight ?? 8.0,
          });

    const building = normalizeBuilding(
      {
        key,
        name,
        x,
        width,
        layer,
        tone,
        zones,
        taperGroups: Array.isArray(partial.taperGroups)
          ? partial.taperGroups.map((g) => ({ ...g }))
          : [],
        bulkhead: partial.bulkhead,
        showZoneDividers: Boolean(partial.showZoneDividers),
        siteWidthLocked: partial.siteWidthLocked !== false,
      },
      key
    );
    buildings = [...buildings, building];
    bumpLayer(building.layer);
    return building;
  }

  /**
   * @param {string} key
   * @param {Domain.BuildingInput} patch
   * @returns {Domain.Building | null}
   */
  function update(key, patch) {
    const current = getByKey(key);
    if (!current) return null;
    const updated = mergeBuilding(current, patch);
    buildings = buildings.map(building => building === current ? updated : building);
    bumpLayer(updated.layer);
    if (current.layer !== updated.layer) bumpLayer(current.layer);
    return updated;
  }

  /**
   * Bulkhead patches merge individual dimensions. Zone and Taper Set arrays
   * are replaced as a whole after the keyed edit methods update one record.
   * @param {Domain.Building} b
   * @param {Domain.BuildingInput} patch
   */
  function mergeBuilding(b, patch) {
    const safePatch = { ...patch };
    // Enforce Site Width Lock (#15, #16): locked allows expanding freely up to 200m,
    // but prevents shrinking site below largest structural width
    if (safePatch.width !== undefined) {
      const isLocked =
        safePatch.siteWidthLocked !== undefined
          ? Boolean(safePatch.siteWidthLocked)
          : b.siteWidthLocked !== false;
      if (isLocked && Array.isArray(b.zoneGeometries) && b.zoneGeometries.length > 0) {
        const largestZoneW = Math.max(
          ...b.zoneGeometries.map((z) => Math.max(z.baseWidth || z.width || 0, z.topWidth || 0))
        );
        if (Number(safePatch.width) < largestZoneW) {
          safePatch.width = largestZoneW;
        }
      }
    }
    const mergedBulkhead = safePatch.bulkhead ? { ...b.bulkhead, ...safePatch.bulkhead } : b.bulkhead;
    return normalizeBuilding(
      { ...b, ...safePatch, key: b.key, bulkhead: mergedBulkhead, floors: b.floors },
      b.key
    );
  }

  /**
   * @param {string} buildingKey
   * @param {Domain.ZoneInput} [zoneSpec]
   * @param {number | null} [insertIndex]
   */
  function addZone(buildingKey, zoneSpec = {}, insertIndex = null) {
    const b = getByKey(buildingKey);
    if (!b) return null;
    const kind = ZONE_KINDS.find(value => value === zoneSpec.kind) ?? 'occupied';
    let label = zoneSpec.label;
    if (!label) {
      if (kind === 'mechanical') label = getNextMechanicalZoneLabel(b.zones);
      else if (kind === 'lobby') label = 'Lobby';
      else label = getNextOccupiedZoneLabel(b.zones);
    }

    let defaultHeight = 4.2;
    if (kind === 'mechanical') defaultHeight = 6;
    if (kind === 'lobby') defaultHeight = 7.5;
    const newZone = normalizeZone(
      {
        key: nextZoneKey(b),
        label,
        kind,
        floors: zoneSpec.floors ?? (kind === 'occupied' ? 8 : 1),
        floorHeight: zoneSpec.floorHeight ?? defaultHeight,
        width: zoneSpec.width ?? null,
        offsetRatio: zoneSpec.offsetRatio ?? 0.5,
        taperLeftDeg: zoneSpec.taperLeftDeg ?? 0,
        taperRightDeg: zoneSpec.taperRightDeg ?? 0,
        taperGroupKey: zoneSpec.taperGroupKey ?? null,
        followBelow: Boolean(zoneSpec.followBelow),
        dividerMode: zoneSpec.dividerMode ?? 'none',
        mechStyle: zoneSpec.mechStyle ?? MECH_DEFAULTS.STYLE,
        barWidthRatio: zoneSpec.barWidthRatio ?? zoneSpec.barcodeSpanRatio ?? MECH_DEFAULTS.BAR_WIDTH_RATIO,
        barHeightRatio: zoneSpec.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO,
        barcodeFacadeWidth: zoneSpec.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH,
        barcodeLouverWidth: zoneSpec.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH,
        barcodeSpanRatio: zoneSpec.barcodeSpanRatio ?? zoneSpec.barWidthRatio ?? MECH_DEFAULTS.BARCODE_SPAN_RATIO,
      },
      b.zones.length
    );

    // Clamp only the new zone to remaining 1 km headroom so existing zones are never truncated/dropped
    const existingHeight = b.zones.reduce((sum, z) => sum + z.floors * z.floorHeight, 0);
    const remaining = LIMITS.MAX_BUILDING_HEIGHT - existingHeight;
    if (remaining < LIMITS.MIN_ZONE_FLOOR_HEIGHT) return null;
    if (newZone.floors * newZone.floorHeight > remaining) {
      const fitFloors = Math.floor(remaining / newZone.floorHeight);
      if (fitFloors >= 1) {
        newZone.floors = fitFloors;
      } else {
        newZone.floors = 1;
        newZone.floorHeight = Math.max(LIMITS.MIN_ZONE_FLOOR_HEIGHT, Math.floor(remaining * 10) / 10);
      }
    }

    const nextZones = [...b.zones];
    if (insertIndex !== null && insertIndex >= 0 && insertIndex <= nextZones.length) {
      const safeIndex =
        insertIndex === 0 && nextZones[0]?.kind === 'lobby' && kind !== 'lobby' ? 1 : insertIndex;
      nextZones.splice(safeIndex, 0, newZone);
    } else {
      nextZones.push(newZone);
    }
    return update(buildingKey, { zones: nextZones });
  }

  /**
   * @param {string} buildingKey
   * @param {string} zoneKey
   * @param {Domain.ZoneInput} patch
   */
  function updateZone(buildingKey, zoneKey, patch) {
    const b = getByKey(buildingKey);
    if (!b) return null;
    const otherHeight = b.zones.reduce(
      (sum, z) => (z.key === zoneKey ? sum : sum + z.floors * z.floorHeight),
      0
    );
    const headroom = Math.max(LIMITS.MIN_ZONE_FLOOR_HEIGHT, LIMITS.MAX_BUILDING_HEIGHT - otherHeight);

    const nextZones = b.zones.map((z) => {
      if (z.key !== zoneKey) return z;
      const mergedPatch = { ...patch };
      // Share barcode span length with centered bar width seamlessly
      if (mergedPatch.barWidthRatio !== undefined && mergedPatch.barcodeSpanRatio === undefined) {
        mergedPatch.barcodeSpanRatio = mergedPatch.barWidthRatio;
      } else if (
        mergedPatch.barcodeSpanRatio !== undefined &&
        mergedPatch.barWidthRatio === undefined
      ) {
        mergedPatch.barWidthRatio = mergedPatch.barcodeSpanRatio;
      }
      const safePatch = z.kind === 'lobby' ? { ...mergedPatch, kind: 'lobby' } : mergedPatch;
      const candidate = normalizeZone({ ...z, ...safePatch, key: z.key });
      // Clamp only the edited zone to remaining 1 km headroom so upper zones are never truncated/dropped
      if (candidate.floors * candidate.floorHeight > headroom) {
        if (safePatch.floors !== undefined && safePatch.floorHeight === undefined) {
          candidate.floors = Math.max(1, Math.floor(headroom / candidate.floorHeight));
        } else if (safePatch.floorHeight !== undefined && safePatch.floors === undefined) {
          candidate.floorHeight = Math.max(
            LIMITS.MIN_ZONE_FLOOR_HEIGHT,
            Math.floor((headroom / candidate.floors) * 10) / 10
          );
        } else {
          const fitFloors = Math.floor(headroom / candidate.floorHeight);
          if (fitFloors >= 1) {
            candidate.floors = fitFloors;
          } else {
            candidate.floors = 1;
            candidate.floorHeight = Math.max(LIMITS.MIN_ZONE_FLOOR_HEIGHT, Math.floor(headroom * 10) / 10);
          }
        }
      }
      return candidate;
    });

    // Auto-expand Site Width up to 200 m if a zone is widened beyond current site width (#30)
    let nextSiteWidth = b.width;
    if (patch?.width !== undefined && patch.width !== null && Number.isFinite(Number(patch.width))) {
      const requestedW = Math.min(LIMITS.MAX_WIDTH, Math.max(LIMITS.MIN_ZONE_WIDTH, Number(patch.width)));
      if (requestedW > nextSiteWidth) {
        nextSiteWidth = requestedW;
      }
    }
    return update(buildingKey, { width: nextSiteWidth, zones: nextZones });
  }

  /**
   * @param {string} buildingKey
   * @param {string} zoneKey
   */
  function removeZone(buildingKey, zoneKey) {
    const b = getByKey(buildingKey);
    if (!b || b.zones.length <= 1) return null;
    const target = b.zones.find((z) => z.key === zoneKey);
    if (!target || target.kind === 'lobby') return null;
    const nextZones = b.zones.filter((z) => z.key !== zoneKey);
    if (nextZones.length === b.zones.length) return null;
    return update(buildingKey, { zones: nextZones });
  }

  /**
   * @param {string} buildingKey
   * @param {string} zoneKey
   * @param {number} delta
   */
  function moveZone(buildingKey, zoneKey, delta) {
    const b = getByKey(buildingKey);
    if (!b) return null;
    const idx = b.zones.findIndex((z) => z.key === zoneKey);
    if (idx === -1) return null;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= b.zones.length) return b;
    // Keep ground-floor lobby anchored at index 0
    if (idx === 0 && b.zones[0].kind === 'lobby') return b;
    if (targetIdx === 0 && b.zones[0].kind === 'lobby') return b;
    const nextZones = [...b.zones];
    const [moved] = nextZones.splice(idx, 1);
    nextZones.splice(targetIdx, 0, moved);
    return update(buildingKey, { zones: nextZones });
  }

  /**
   * @param {string} buildingKey
   * @param {Domain.TaperInput} [spec]
   */
  function addTaperGroup(buildingKey, spec = {}) {
    const b = getByKey(buildingKey);
    if (!b) return null;
    const existingKeys = new Set((b.taperGroups || []).map((g) => g.key));
    let n = (b.taperGroups?.length || 0) + 1;
    let key = spec.key && !existingKeys.has(spec.key) ? String(spec.key) : `tg-${n}`;
    while (existingKeys.has(key)) {
      n += 1;
      key = `tg-${n}`;
    }
    const nextGroup = normalizeTaperGroup({ ...spec, key }, b.taperGroups?.length || 0);
    return update(buildingKey, {
      taperGroups: [...(b.taperGroups || []), nextGroup],
    });
  }

  /**
   * @param {string} buildingKey
   * @param {string} groupKey
   * @param {Domain.TaperInput} patch
   */
  function updateTaperGroup(buildingKey, groupKey, patch) {
    const b = getByKey(buildingKey);
    if (!b) return null;
    const nextGroups = (b.taperGroups || []).map((g, idx) =>
      g.key === groupKey ? normalizeTaperGroup({ ...g, ...patch, key: g.key }, idx) : g
    );
    return update(buildingKey, { taperGroups: nextGroups });
  }

  /**
   * @param {string} buildingKey
   * @param {string} groupKey
   */
  function removeTaperGroup(buildingKey, groupKey) {
    const b = getByKey(buildingKey);
    if (!b) return null;
    const nextGroups = (b.taperGroups || []).filter((g) => g.key !== groupKey);
    const nextZones = b.zones.map((z) =>
      z.taperGroupKey === groupKey ? { ...z, taperGroupKey: null } : z
    );
    return update(buildingKey, { taperGroups: nextGroups, zones: nextZones });
  }

  /**
   * @param {string} buildingKey
   * @param {string | null} groupKey
   */
  function assignTaperGroupToZones(buildingKey, groupKey, { includeLobby = false } = {}) {
    const b = getByKey(buildingKey);
    if (!b) return null;
    const targetGroupKey = groupKey || null;
    const nextZones = b.zones.map((z) => {
      if (z.kind === 'lobby') {
        if (includeLobby) return { ...z, taperGroupKey: targetGroupKey };
        return z.taperGroupKey === targetGroupKey ? { ...z, taperGroupKey: null } : z;
      }
      return { ...z, taperGroupKey: targetGroupKey };
    });
    return update(buildingKey, { zones: nextZones });
  }

  /** @param {string} key */
  function remove(key) {
    const target = buildings.find((b) => b.key === key);
    if (!target) return false;
    buildings = buildings.filter((b) => b.key !== key);
    bumpLayer(target.layer);
    return true;
  }

  /** @param {Domain.BuildingInput[]} nextList */
  function replaceAll(nextList) {
    const affected = new Set(buildings.map((b) => b.layer));
    buildings = nextList
      .slice(0, effectiveMax)
      .map((b, i) => normalizeBuilding(b, `bldg-${i + 1}`));
    for (const b of buildings) affected.add(b.layer);
    for (const layer of affected) bumpLayer(layer);
    nextSeq = buildings.length + 1;
    return buildings;
  }

  function getLayerVersions() {
    return { ...layerVersions };
  }

  function getBounds() {
    return getBuildingsBounds(buildings);
  }

  /**
   * @param {number} worldX
   * @param {number} worldY
   */
  function hitTest(worldX, worldY) {
    return hitTestBuildings(buildings, worldX, worldY);
  }

  return {
    getAll,
    getByKey,
    add,
    update,
    addZone,
    updateZone,
    removeZone,
    moveZone,
    addTaperGroup,
    updateTaperGroup,
    removeTaperGroup,
    assignTaperGroupToZones,
    remove,
    replaceAll,
    getLayerVersions,
    getBounds,
    hitTest,
  };
}
