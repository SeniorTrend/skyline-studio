// @ts-check
/** @import { Building } from '../types/domain.js' */
/** @import * as Interaction from '../types/interaction.js' */
// Pure geometry calculations for interactive building resize handles & smart snapping.

import { LIMITS } from '../constants.js';
import { computeStructureMetrics } from '../buildingGeometry.js';
import { clamp, roundTo } from '../math.js';

/** @param {Building} building */
export function findRoofResizeZone(building) {
  for (let i = building.zones.length - 1; i >= 0; i--) {
    if (building.zones[i].kind === 'occupied') return building.zones[i];
  }
  return building.zones[building.zones.length - 1];
}

/**
 * Pure helper (#17-#19, #26-#29): Determines what left/right width handles resize:
 * - General sub-tab -> 'site' (Site Width only, respecting siteWidthLocked)
 * - Structure sub-tab (or default):
 *   - Highlighted zone active -> that highlighted zone
 *   - Setbacks present & no highlight -> highest occupied/mechanical zone
 *   - Uniform tower -> 'global' (all zones + site width together)
 * @param {Building | null} building
 * @param {{activeTab?: string, highlightedZoneKey?: string | null}} [options]
 * @returns {Interaction.WidthTarget}
 */
export function resolveWidthDragTarget(building, { activeTab = 'structure', highlightedZoneKey = null } = {}) {
  if (!building) return { mode: 'site', zoneKey: null };
  if (activeTab === 'general') {
    return { mode: 'site', zoneKey: null };
  }
  if (highlightedZoneKey && building.zones.some((z) => z.key === highlightedZoneKey)) {
    return { mode: 'zone', zoneKey: highlightedZoneKey };
  }
  const struct = computeStructureMetrics(building);
  if (struct.hasSetbacks || struct.hasTaper) {
    for (let i = building.zones.length - 1; i >= 0; i--) {
      if (building.zones[i].kind !== 'lobby') {
        return { mode: 'zone', zoneKey: building.zones[i].key };
      }
    }
    return { mode: 'zone', zoneKey: building.zones[building.zones.length - 1]?.key || null };
  }
  return { mode: 'global', zoneKey: null };
}

/**
 * Computes Smart Guide snapping for horizontal building drags.
 * @param {Building | null} movingBuilding
 * @param {number} candidateX
 * @param {Building[]} allBuildings
 * Snaps to neighboring building edges or standard 10 m gap within `snapThreshold` m.
 */
export function computeSmartSnapX(
  movingBuilding,
  candidateX,
  allBuildings,
  { snapThreshold = 3, standardGap = 10 } = {}
) {
  if (!movingBuilding || !Array.isArray(allBuildings)) {
    return { x: candidateX, guides: [] };
  }
  const w = movingBuilding.width;
  let bestDist = snapThreshold + 0.001;
  let bestX = candidateX;
  let bestGuide = null;

  for (const other of allBuildings) {
    if (!other || other.key === movingBuilding.key || other.hidden) continue;
    const oLeft = other.x;
    const oRight = other.x + other.width;
    const candidates = [
      { targetX: oLeft, guideX: oLeft, label: 'Align L' },
      { targetX: oRight - w, guideX: oRight, label: 'Align R' },
      { targetX: oRight, guideX: oRight, label: '0 m' },
      { targetX: oLeft - w, guideX: oLeft, label: '0 m' },
      { targetX: oRight + standardGap, guideX: oRight + standardGap / 2, label: `${standardGap} m gap` },
      { targetX: oLeft - w - standardGap, guideX: oLeft - standardGap / 2, label: `${standardGap} m gap` },
    ];
    for (const c of candidates) {
      const dist = Math.abs(candidateX - c.targetX);
      if (dist < bestDist) {
        bestDist = dist;
        bestX = roundTo(c.targetX, 1);
        bestGuide = { x: c.guideX, label: c.label };
      }
    }
  }

  return {
    x: bestX,
    guides: bestGuide ? [bestGuide] : [],
  };
}

/**
 * @param {Building} initial
 * @param {string} buildingKey
 * @param {Interaction.HandleKind} handleKind
 * @param {Interaction.WidthTarget | null} widthDragTarget
 * @param {Interaction.Point} world
 * @returns {Interaction.ResizePatch}
 */
function computeWidthPatch(initial, buildingKey, handleKind, widthDragTarget, world) {
  const mode = widthDragTarget?.mode || 'site';
  const zoneKey = widthDragTarget?.zoneKey || null;

  if (mode === 'zone' && zoneKey) {
    const initialZoneGeometry = initial.zoneGeometries?.find((z) => z.key === zoneKey);
    const zoneLeft = initialZoneGeometry ? initialZoneGeometry.xLeft : initial.x;
    const zoneRight = initialZoneGeometry ? initialZoneGeometry.xRight : initial.x + initial.width;
    const nextWidth =
      handleKind === 'resize-width-right'
        ? Math.round(clamp(world.x - zoneLeft, LIMITS.MIN_ZONE_WIDTH, LIMITS.MAX_WIDTH))
        : Math.round(clamp(zoneRight - world.x, LIMITS.MIN_ZONE_WIDTH, LIMITS.MAX_WIDTH));
    return { type: 'zone', buildingKey, zoneKey, patch: { width: nextWidth } };
  }

  const isSiteLocked = mode === 'site' && initial.siteWidthLocked !== false;
  const struct = computeStructureMetrics(initial);
  const minW = isSiteLocked
    ? Math.max(LIMITS.MIN_WIDTH, struct.largestStructuralWidth)
    : LIMITS.MIN_WIDTH;

  if (handleKind === 'resize-width-right') {
    const nextWidth = Math.round(clamp(world.x - initial.x, minW, LIMITS.MAX_WIDTH));
    if (mode === 'global') {
      const nextZones = initial.zones.map((z) => ({ ...z, width: nextWidth }));
      return { type: 'building', buildingKey, patch: { width: nextWidth, zones: nextZones } };
    }
    return { type: 'building', buildingKey, patch: { width: nextWidth } };
  }

  const fixedRight = initial.x + initial.width;
  const nextWidth = Math.round(clamp(fixedRight - world.x, minW, LIMITS.MAX_WIDTH));
  const nextX = roundTo(fixedRight - nextWidth, 1);
  if (mode === 'global') {
    const nextZones = initial.zones.map((z) => ({ ...z, width: nextWidth }));
    return { type: 'building', buildingKey, patch: { x: nextX, width: nextWidth, zones: nextZones } };
  }
  return { type: 'building', buildingKey, patch: { x: nextX, width: nextWidth } };
}

/**
 * Computes the model patch for an active RESIZING_HANDLE interaction.
 * Returns null if the handle or target zone is not applicable.
 * @param {Pick<Interaction.ResizeGesture, 'handleKind' | 'buildingKey' | 'targetZoneKey' | 'widthDragTarget' | 'initial'>} gesture
 * @param {Interaction.Point} world
 * @returns {Interaction.ResizePatch | null}
 */
export function computeResizeHandlePatch(
  { handleKind, buildingKey, targetZoneKey, widthDragTarget = null, initial },
  world
) {
  if (!initial) return null;

  if (handleKind === 'resize-height' && targetZoneKey) {
    const zInit = initial.zones.find((z) => z.key === targetZoneKey);
    if (!zInit) return null;
    const otherHeight = initial.height - zInit.floors * zInit.floorHeight;
    const maxZoneSpan = Math.max(zInit.floorHeight, LIMITS.MAX_BUILDING_HEIGHT - otherHeight);
    const desiredZoneSpan = clamp(world.y - otherHeight, zInit.floorHeight, maxZoneSpan);
    const nextFloors = clamp(
      Math.round(desiredZoneSpan / zInit.floorHeight),
      LIMITS.MIN_ZONE_FLOORS,
      LIMITS.MAX_ZONE_FLOORS
    );
    return { type: 'zone', buildingKey, zoneKey: targetZoneKey, patch: { floors: nextFloors } };
  }

  if (handleKind === 'resize-width-right' || handleKind === 'resize-width-left') {
    return computeWidthPatch(initial, buildingKey, handleKind, widthDragTarget, world);
  }

  if (handleKind === 'resize-lobby' && targetZoneKey) {
    const zInit = initial.zones.find((z) => z.key === targetZoneKey);
    if (!zInit) return null;
    const desiredPerFloor = clamp(
      world.y / zInit.floors,
      LIMITS.MIN_ZONE_FLOOR_HEIGHT,
      LIMITS.MAX_ZONE_FLOOR_HEIGHT
    );
    const snapped = Math.round(desiredPerFloor * 2) / 2;
    return { type: 'zone', buildingKey, zoneKey: targetZoneKey, patch: { floorHeight: snapped } };
  }

  return null;
}
