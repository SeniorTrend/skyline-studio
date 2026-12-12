// Pure geometry calculations for interactive building resize handles & smart snapping.

import { LIMITS } from '../constants.js';
import { computeStructureMetrics } from '../buildingGeometry.js';
import { clamp, roundTo } from '../math.js';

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
 */
export function resolveWidthDragTarget(building, { activeTab = 'structure', highlightedZoneId = null } = {}) {
  if (!building) return { mode: 'site', zoneId: null };
  if (activeTab === 'general') {
    return { mode: 'site', zoneId: null };
  }
  if (highlightedZoneId && building.zones.some((z) => z.id === highlightedZoneId)) {
    return { mode: 'zone', zoneId: highlightedZoneId };
  }
  const struct = computeStructureMetrics(building);
  if (struct.hasSetbacks || struct.hasTaper) {
    for (let i = building.zones.length - 1; i >= 0; i--) {
      if (building.zones[i].kind !== 'lobby') {
        return { mode: 'zone', zoneId: building.zones[i].id };
      }
    }
    return { mode: 'zone', zoneId: building.zones[building.zones.length - 1]?.id || null };
  }
  return { mode: 'global', zoneId: null };
}

/**
 * Pure helper: Computes Smart Guide snapping for horizontal building drags.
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
    if (!other || other.id === movingBuilding.id || other.hidden) continue;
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
 * Computes the model patch for an active RESIZING_HANDLE interaction.
 * Returns null if the handle or target zone is not applicable.
 */
export function computeResizeHandlePatch(
  { handleKind, buildingId, targetZoneId, widthDragTarget = null, initial },
  world
) {
  if (!initial) return null;

  if (handleKind === 'resize-height' && targetZoneId) {
    const zInit = initial.zones.find((z) => z.id === targetZoneId);
    if (!zInit) return null;
    const otherHeight = initial.height - zInit.floors * zInit.floorHeight;
    const maxZoneSpan = Math.max(zInit.floorHeight, LIMITS.MAX_BUILDING_HEIGHT - otherHeight);
    const desiredZoneSpan = clamp(world.y - otherHeight, zInit.floorHeight, maxZoneSpan);
    const nextFloors = clamp(
      Math.round(desiredZoneSpan / zInit.floorHeight),
      LIMITS.MIN_ZONE_FLOORS,
      LIMITS.MAX_ZONE_FLOORS
    );
    return { type: 'zone', buildingId, zoneId: targetZoneId, patch: { floors: nextFloors } };
  }

  if (handleKind === 'resize-width-right' || handleKind === 'resize-width-left') {
    const mode = widthDragTarget?.mode || 'site';
    const zoneId = widthDragTarget?.zoneId || null;

    if (mode === 'zone' && zoneId) {
      const zmInit = initial.zoneMetrics?.find((z) => z.id === zoneId);
      const zLeft = zmInit ? zmInit.xLeft : initial.x;
      const zRight = zmInit ? zmInit.xRight : initial.x + initial.width;
      const nextWidth =
        handleKind === 'resize-width-right'
          ? Math.round(clamp(world.x - zLeft, LIMITS.MIN_ZONE_WIDTH, LIMITS.MAX_WIDTH))
          : Math.round(clamp(zRight - world.x, LIMITS.MIN_ZONE_WIDTH, LIMITS.MAX_WIDTH));
      return { type: 'zone', buildingId, zoneId, patch: { width: nextWidth } };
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
        return { type: 'building', buildingId, patch: { width: nextWidth, zones: nextZones } };
      }
      return { type: 'building', buildingId, patch: { width: nextWidth } };
    }

    const fixedRight = initial.x + initial.width;
    const nextWidth = Math.round(clamp(fixedRight - world.x, minW, LIMITS.MAX_WIDTH));
    const nextX = roundTo(fixedRight - nextWidth, 1);
    if (mode === 'global') {
      const nextZones = initial.zones.map((z) => ({ ...z, width: nextWidth }));
      return { type: 'building', buildingId, patch: { x: nextX, width: nextWidth, zones: nextZones } };
    }
    return { type: 'building', buildingId, patch: { x: nextX, width: nextWidth } };
  }

  if (handleKind === 'resize-lobby' && targetZoneId) {
    const zInit = initial.zones.find((z) => z.id === targetZoneId);
    if (!zInit) return null;
    const desiredPerFloor = clamp(
      world.y / zInit.floors,
      LIMITS.MIN_ZONE_FLOOR_HEIGHT,
      LIMITS.MAX_ZONE_FLOOR_HEIGHT
    );
    const snapped = Math.round(desiredPerFloor * 2) / 2;
    return { type: 'zone', buildingId, zoneId: targetZoneId, patch: { floorHeight: snapped } };
  }

  return null;
}
