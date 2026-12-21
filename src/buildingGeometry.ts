// Pure building, floor-stack, bulkhead, bounds, and spatial hit-test geometry.
// Precomputes per-zone horizontal envelopes (`xLeft`, `xRight`, `width`, `segments`, `voids`)
// so future per-zone setbacks and open-air sky-garden cutouts plug in without changing
// renderer, handle, or hit-test contracts.

import type {
  Building, Bulkhead, BulkheadGeometry, Floor, Footprint, HorizontalEnvelope, Profile, Span,
  Taper, TaperGroup, Zone, ZoneGeometry,
} from './types/domain.js';
import { getLayerOrder } from './building/general.js';
import { clamp, normalizeZoneOffset, roundTo } from './math.js';
import { BUILDING_LAYERS, LIMITS } from './constants.js';

function unsupportedTaper(group: never): never {
  throw new TypeError(`Unsupported Taper Set: ${String(group)}`);
}

export function getOrderedActiveLayers(buildings: readonly Pick<Building, 'layer'>[]): string[] {
  if (!Array.isArray(buildings) || buildings.length === 0) {
    return [...BUILDING_LAYERS];
  }
  const seen = new Set<string>();
  for (let i = 0; i < buildings.length; i++) {
    seen.add(buildings[i].layer || 'foreground');
  }
  return Array.from(seen).sort((a, b) => {
    const diff = getLayerOrder(a) - getLayerOrder(b);
    if (diff !== 0) return diff;
    if (a === 'background') return -1;
    if (b === 'background') return 1;
    return a.localeCompare(b);
  });
}

/**
 * Resolves the horizontal massing envelope for a single zone in world coordinates.
 * - `xLeft`, `xRight`, `width`: outer structural envelope of this zone
 * - `segments`: array of solid horizontal extrusion spans `[{ xLeft, xRight, width }]`
 * - `voids`: array of open-air cutouts carved from the extrusion (empty until sky gardens)
 */
export function resolveZoneHorizontalEnvelope(
  zone: Partial<Footprint>, { baseX = 0, baseWidth = 0 } = {}
): HorizontalEnvelope {
  const siteWidth = Math.max(0, Number(baseWidth) || 0);
  const rawZoneWidth =
    zone && zone.width !== undefined && zone.width !== null && Number.isFinite(Number(zone.width))
      ? Number(zone.width)
      : siteWidth;
  const width = roundTo(clamp(rawZoneWidth, 0, siteWidth), 2);
  const offsetRatio = normalizeZoneOffset(zone?.offsetRatio);
  const slack = Math.max(0, siteWidth - width);
  const xLeft = roundTo(baseX + slack * offsetRatio, 2);
  const xRight = roundTo(xLeft + width, 2);

  return {
    xLeft,
    xRight,
    width,
    offsetRatio,
    segments: width > 0 ? [{ xLeft, xRight, width }] : [],
    voids: [],
  };
}

/**
 * Pure helper: linear horizontal span `[xLeft, xRight, width]` inside a tapered/straight zone at `worldY`.
 */
export function getZoneSpanAtY(zoneGeometry: Profile, worldY: number): Span {
  const baseLeft = Number.isFinite(zoneGeometry?.baseLeft) ? zoneGeometry.baseLeft : Number(zoneGeometry?.xLeft || 0);
  const baseRight = Number.isFinite(zoneGeometry?.baseRight) ? zoneGeometry.baseRight : Number(zoneGeometry?.xRight || baseLeft);
  const topLeft = Number.isFinite(zoneGeometry?.topLeft) ? zoneGeometry.topLeft : baseLeft;
  const topRight = Number.isFinite(zoneGeometry?.topRight) ? zoneGeometry.topRight : baseRight;
  const yBottom = Number(zoneGeometry?.yBottom || 0);
  const yTop = Number.isFinite(zoneGeometry?.yTop) ? zoneGeometry.yTop : yBottom;
  const spanY = yTop - yBottom;
  const t = spanY > 0.001 ? clamp((worldY - yBottom) / spanY, 0, 1) : 0;
  const xLeft = roundTo(baseLeft + (topLeft - baseLeft) * t, 2);
  const xRight = roundTo(baseRight + (topRight - baseRight) * t, 2);
  return { xLeft, xRight, width: roundTo(Math.max(0, xRight - xLeft), 2) };
}

type TaperBounds = Pick<Profile, 'baseLeft' | 'baseRight'> & Partial<Taper> & {
  height: number;
  boundLeft?: number;
  boundRight?: number;
  minTopWidth?: number;
};

function resolveTaperedTopSpan({
  baseLeft,
  baseRight,
  height,
  taperLeftDeg = 0,
  taperRightDeg = 0,
  boundLeft = -Infinity,
  boundRight = Infinity,
  minTopWidth = LIMITS.MIN_ZONE_TOP_WIDTH,
}: TaperBounds) {
  const baseW = Math.max(0, baseRight - baseLeft);
  const radL = (Number(taperLeftDeg || 0) * Math.PI) / 180;
  const radR = (Number(taperRightDeg || 0) * Math.PI) / 180;
  const left = Math.tan(radL);
  const right = Math.tan(radR);
  const rawTopLeft = baseLeft + height * left;
  const rawTopRight = baseRight - height * right;
  let topLeft = Math.max(boundLeft, rawTopLeft);
  let topRight = Math.min(boundRight, rawTopRight);
  const effectiveMinTop = Math.min(Math.max(0, minTopWidth), baseW);

  if (topRight - topLeft < effectiveMinTop) {
    if (topLeft <= baseLeft && topRight < topLeft + effectiveMinTop) {
      // Left wall flared outward (or vertical) while right wall crossed it: preserve left flare, stop right wall at minTopWidth
      topRight = Math.min(boundRight, topLeft + effectiveMinTop);
      if (topRight - topLeft < effectiveMinTop) {
        topLeft = Math.max(boundLeft, topRight - effectiveMinTop);
      }
    } else if (topRight >= baseRight && topLeft > topRight - effectiveMinTop) {
      // Right wall flared outward (or vertical) while left wall crossed it: preserve right flare, stop left wall at minTopWidth
      topLeft = Math.max(boundLeft, topRight - effectiveMinTop);
      if (topRight - topLeft < effectiveMinTop) {
        topRight = Math.min(boundRight, topLeft + effectiveMinTop);
      }
    } else {
      const inL = Math.max(0, topLeft - baseLeft);
      const inR = Math.max(0, baseRight - topRight);
      const totalIn = inL + inR;
      const avail = Math.max(0, baseW - effectiveMinTop);
      if (totalIn > 1e-6) {
        topLeft = baseLeft + avail * (inL / totalIn);
        topRight = baseRight - avail * (inR / totalIn);
      } else {
        const center = (baseLeft + baseRight) / 2;
        topLeft = center - effectiveMinTop / 2;
        topRight = center + effectiveMinTop / 2;
      }
    }
  }

  const limited = topLeft !== rawTopLeft || topRight !== rawTopRight;
  topLeft = roundTo(clamp(topLeft, boundLeft, boundRight), 2);
  topRight = roundTo(clamp(topRight, topLeft, boundRight), 2);
  return {
    gradient: limited ? null : { left, right },
    topLeft,
    topRight,
    topWidth: roundTo(Math.max(0, topRight - topLeft), 2),
  };
}

export function getBulkheadRect(
  building: Pick<Building, 'x' | 'width' | 'height' | 'bulkhead' | 'zoneGeometries'>
): BulkheadGeometry {
  const bulkhead = building.bulkhead;
  const topZone =
    Array.isArray(building.zoneGeometries) && building.zoneGeometries.length > 0
      ? building.zoneGeometries[building.zoneGeometries.length - 1]
      : null;

  if (bulkhead.integrateEquilateral && topZone) {
    const absorbedFloors = clamp(Math.floor(bulkhead.integratedFloors || 0), 0, Math.max(0, topZone.floors - 1));
    const crownBaseY = roundTo(topZone.yBottom + (topZone.floors - absorbedFloors) * topZone.floorHeight, 2);
    const crownBaseSpan = getZoneSpanAtY(topZone, crownBaseY);
    const yTop = roundTo(building.height + bulkhead.height, 2);
    const apexX = roundTo((crownBaseSpan.xLeft + crownBaseSpan.xRight) / 2, 2);
    return {
      x: crownBaseSpan.xLeft,
      width: crownBaseSpan.width,
      baseLeft: crownBaseSpan.xLeft,
      baseRight: crownBaseSpan.xRight,
      baseWidth: crownBaseSpan.width,
      topLeft: apexX,
      topRight: apexX,
      topWidth: 0,
      yBottom: crownBaseY,
      yTop,
      height: roundTo(yTop - crownBaseY, 2),
      isTriangle: true,
      isIntegrated: true,
      integratedFloors: absorbedFloors,
    };
  }

  const baseLeft = topZone && Number.isFinite(topZone.xLeft) ? topZone.xLeft : building.x;
  const roofLeft = topZone && Number.isFinite(topZone.topLeft) ? topZone.topLeft : baseLeft;
  const baseWidth = topZone && Number.isFinite(topZone.width) && topZone.width > 0 ? topZone.width : building.width;
  const roofWidth = topZone && Number.isFinite(topZone.topWidth) && topZone.topWidth > 0 ? topZone.topWidth : baseWidth;

  const effWidth = roundTo(clamp(bulkhead.width, Math.min(LIMITS.MIN_BULKHEAD_WIDTH, roofWidth), Math.max(1, roofWidth)), 1);
  const availableSlack = Math.max(0, roofWidth - effWidth);
  const left = roundTo(roofLeft + availableSlack * bulkhead.offsetRatio, 2);
  const right = roundTo(left + effWidth, 2);
  const roofRight = roundTo(roofLeft + roofWidth, 2);

  let topLeft = left;
  let topRight = right;
  let topWidth = effWidth;
  if (bulkhead.apexTriangle) {
    const mid = roundTo((left + right) / 2, 2);
    topLeft = mid;
    topRight = mid;
    topWidth = 0;
  } else if (Math.abs(bulkhead.taperLeftDeg || 0) > 0.01 || Math.abs(bulkhead.taperRightDeg || 0) > 0.01) {
    const tapered = resolveTaperedTopSpan({
      baseLeft: left,
      baseRight: right,
      height: bulkhead.height,
      taperLeftDeg: bulkhead.taperLeftDeg || 0,
      taperRightDeg: bulkhead.taperRightDeg || 0,
      boundLeft: roofLeft,
      boundRight: roofRight,
      minTopWidth: 0,
    });
    topLeft = tapered.topLeft;
    topRight = tapered.topRight;
    topWidth = tapered.topWidth;
  }

  return {
    x: left,
    width: effWidth,
    baseLeft: left,
    baseRight: right,
    baseWidth: effWidth,
    topLeft,
    topRight,
    topWidth,
    yBottom: building.height,
    yTop: roundTo(building.height + bulkhead.height, 2),
    height: bulkhead.height,
    isTriangle: topWidth <= 0.05,
    isIntegrated: false,
    integratedFloors: 0,
  };
}

export function getTaperGroupResolvedAngle(
  building: Pick<Building, 'taperGroups' | 'zoneGeometries'>, groupKey: string
) {
  const taperGroup = (building?.taperGroups || []).find((g) => g.key === groupKey);
  const members = (building?.zoneGeometries || []).filter((zoneGeometry) => zoneGeometry.taperGroupKey === groupKey);
  const totalHeight = roundTo(
    members.reduce((sum, zoneGeometry) => sum + (zoneGeometry.height || 0), 0),
    2
  );
  if (!taperGroup) {
    return { leftDeg: 0, rightDeg: 0, memberCount: 0, totalHeight: 0 };
  }
  if (members.length === 0) {
    return {
      leftDeg: taperGroup.taperLeftDeg,
      rightDeg: taperGroup.symmetric ? taperGroup.taperLeftDeg : taperGroup.taperRightDeg,
      memberCount: 0,
      totalHeight: 0,
    };
  }
  return {
    leftDeg: members[0].taperLeftDeg ?? taperGroup.taperLeftDeg,
    rightDeg: members[0].taperRightDeg ?? (taperGroup.symmetric ? taperGroup.taperLeftDeg : taperGroup.taperRightDeg),
    memberCount: members.length,
    totalHeight,
  };
}

type FloorLighting = Pick<Floor, 'index' | 'lit'>;

function collectFloorLighting(previousFloors: readonly FloorLighting[]) {
  const previousLighting = new Map<number, boolean>();
  if (Array.isArray(previousFloors)) {
    for (const floor of previousFloors) {
      if (floor && typeof floor.index === 'number') {
        previousLighting.set(floor.index, Boolean(floor.lit));
      }
    }
  }
  return previousLighting;
}

// Group calculations belong to this resolution pass. Never write a solved
// width or angle back to the authored Taper Set.
type TaperRun = {
  group: TaperGroup;
  firstIndex: number;
  totalHeight: number;
  startWidth?: number;
};

function indexTaperGroups(zones: readonly Zone[], taperGroups: readonly TaperGroup[]) {
  const runs = new Map<string, TaperRun>();
  if (!Array.isArray(taperGroups) || !taperGroups.length) return runs;
  for (const group of taperGroups) {
    runs.set(group.key, { group, firstIndex: zones.length, totalHeight: 0 });
  }
  for (const [index, zone] of zones.entries()) {
    if (!zone.taperGroupKey) continue;
    const run = runs.get(zone.taperGroupKey);
    if (!run) continue;
    run.firstIndex = Math.min(index, run.firstIndex);
    run.totalHeight += roundTo(zone.floors * zone.floorHeight, 2);
  }
  return runs;
}

export function computeBuildingFloors(
  zones: readonly Zone[],
  previousFloors: readonly FloorLighting[] = [],
  envelope: Pick<Building, 'x' | 'width'> | null = null,
  bulkhead: Bulkhead | null = null,
  taperGroups: readonly TaperGroup[] = []
) {
  const previousLighting = collectFloorLighting(previousFloors);

  const baseX = envelope && Number.isFinite(envelope.x) ? envelope.x : 0;
  const baseWidth = envelope && Number.isFinite(envelope.width) ? envelope.width : 0;
  const siteRight = baseX + baseWidth;

  const runs = indexTaperGroups(zones, taperGroups);
  const floors: Floor[] = [];
  const zoneGeometries: ZoneGeometry[] = [];
  let cursorY = 0;

  for (let zoneIndex = 0; zoneIndex < zones.length; zoneIndex++) {
    const zone = zones[zoneIndex];
    const yStart = roundTo(cursorY, 2);
    const run = zone.taperGroupKey ? runs.get(zone.taperGroupKey) : undefined;
    const bearing = resolveZoneBearing(zone, zoneIndex, run);
    const { horizontalEnvelope, width, xLeft, xRight, effectiveFollowBelow } = bearing;
    const taper = resolveZoneTaper(zone, run, width);
    const { zoneHeight, taperLeftDeg, taperRightDeg } = taper;
    const { topLeft, topRight, topWidth, taperStartIndex, slope } = resolveZoneWall(
      zoneIndex, yStart, bearing, taper
    );
    const slack = Math.max(0, baseWidth - width);
    const effectiveOffsetRatio =
      slack > 0.001 ? roundTo(clamp((xLeft - baseX) / slack, 0, 1), 2) : horizontalEnvelope.offsetRatio;

    appendZoneFloors(zone, zoneIndex, yStart, zoneHeight, xLeft, xRight, topLeft, topRight, slope);

    const yEnd = roundTo(cursorY, 2);
    zoneGeometries.push({
      ...zone,
      zoneIndex,
      taperStartIndex,
      dividerMode: zone.dividerMode || 'none',
      taperLeftDeg: roundTo(taperLeftDeg, 2),
      taperRightDeg: roundTo(taperRightDeg, 2),
      taperGroupKey: run?.group.key ?? null,
      followBelow: Boolean(zone.followBelow),
      effectiveFollowBelow,
      xLeft,
      xRight,
      width,
      baseLeft: xLeft,
      baseRight: xRight,
      baseWidth: width,
      topLeft,
      topRight,
      topWidth,
      minX: roundTo(Math.min(xLeft, topLeft), 2),
      maxX: roundTo(Math.max(xRight, topRight), 2),
      offsetRatio: effectiveOffsetRatio,
      segments: width > 0 ? [{ xLeft, xRight, width }] : [],
      voids: horizontalEnvelope.voids,
      yBottom: yStart,
      yTop: yEnd,
      height: roundTo(yEnd - yStart, 2),
    });
  }

  return { floors, zoneGeometries, roofHeight: roundTo(cursorY, 2) };

  function resolveZoneBearing(zone: Zone, zoneIndex: number, run: TaperRun | undefined) {
    const isGroupContinuation = Boolean(run?.group.followBelow && zoneIndex > run.firstIndex);
    const effectiveFollowBelow = zoneIndex > 0 && (Boolean(zone.followBelow) || isGroupContinuation);

    const horizontalEnvelope = resolveZoneHorizontalEnvelope(zone, { baseX, baseWidth });
    let width = horizontalEnvelope.width;
    let xLeft = horizontalEnvelope.xLeft;
    let xRight = horizontalEnvelope.xRight;

    if (effectiveFollowBelow && zoneGeometries.length > 0) {
      // Flush Join: base locks cleanly to top span of zone directly underneath
      const prev = zoneGeometries[zoneIndex - 1];
      xLeft = roundTo(clamp(prev.topLeft, baseX, siteRight), 2);
      xRight = roundTo(clamp(prev.topRight, xLeft, siteRight), 2);
      width = roundTo(Math.max(0, xRight - xLeft), 2);
    } else if (zoneIndex > 0 && zones[zoneIndex - 1].kind !== 'lobby' && zoneGeometries.length > 0) {
      // Anti-floating structural bearing guard (above Lobby undercut exemption)
      const prev = zoneGeometries[zoneIndex - 1];
      const prevL = prev.topLeft;
      const prevR = prev.topRight;
      const prevW = prev.topWidth;
      const minOverlap = Math.min(LIMITS.MIN_BEARING_OVERLAP, width, prevW);
      if (xRight < prevL + minOverlap) {
        xLeft = roundTo(clamp(prevL + minOverlap - width, baseX, siteRight - width), 2);
        xRight = roundTo(xLeft + width, 2);
      } else if (xLeft > prevR - minOverlap) {
        xLeft = roundTo(clamp(prevR - minOverlap, baseX, siteRight - width), 2);
        xRight = roundTo(xLeft + width, 2);
      }
    }
    return { horizontalEnvelope, width, xLeft, xRight, effectiveFollowBelow };
  }

  function resolveZoneTaper(zone: Zone, run: TaperRun | undefined, width: number) {
    const zoneHeight = roundTo(zone.floors * zone.floorHeight, 2);
    let taperLeftDeg = Number(zone.taperLeftDeg || 0);
    let taperRightDeg = Number(zone.taperRightDeg || 0);
    if (run) {
      const taperGroup = run.group;
      if (taperGroup.mode === 'targetTopWidth') {
        run.startWidth ??= width;
        const totalH = Math.max(0.1, run.totalHeight || zoneHeight);
        const targetW = clamp(taperGroup.targetTopWidth, LIMITS.MIN_ZONE_TOP_WIDTH, LIMITS.MAX_WIDTH);
        const deltaW = run.startWidth - targetW;
        // Only round the displayed angle. A fitted wall should end at the requested width.
        const solvedDeg = clamp(
          (Math.atan2(deltaW / 2, totalH) * 180) / Math.PI,
          LIMITS.MIN_TAPER_DEG,
          LIMITS.MAX_TAPER_DEG
        );
        taperLeftDeg = solvedDeg;
        taperRightDeg = solvedDeg;
      } else if (taperGroup.mode === 'angle') {
        taperLeftDeg = Number(taperGroup.taperLeftDeg || 0);
        taperRightDeg = taperGroup.symmetric ? taperLeftDeg : Number(taperGroup.taperRightDeg || 0);
      } else {
        return unsupportedTaper(taperGroup);
      }
    }
    return { zoneHeight, taperLeftDeg, taperRightDeg };
  }

  function resolveZoneWall(
    index: number, yStart: number,
    { xLeft, xRight, width, effectiveFollowBelow }: ReturnType<typeof resolveZoneBearing>,
    { zoneHeight, taperLeftDeg, taperRightDeg }: ReturnType<typeof resolveZoneTaper>
  ) {
    if (!taperLeftDeg && !taperRightDeg) {
      return { topLeft: xLeft, topRight: xRight, topWidth: width, taperStartIndex: null, slope: null };
    }

    // Measure from the first joined floor. Chaining the rounded widths of
    // short zones changes the wall whenever a storey is subdivided.
    const previous = zoneGeometries[index - 1];
    const previousStart = previous?.taperStartIndex;
    const continues = effectiveFollowBelow && previousStart != null &&
      previous.taperGroupKey === zones[index].taperGroupKey &&
      previous.taperLeftDeg === roundTo(taperLeftDeg, 2) && previous.taperRightDeg === roundTo(taperRightDeg, 2);
    const startIndex = continues ? previousStart : index;
    const origin = zoneGeometries[startIndex];
    const baseLeft = origin?.baseLeft ?? xLeft;
    const baseRight = origin?.baseRight ?? xRight;
    const yBottom = origin?.yBottom ?? yStart;
    const { topLeft, topRight, topWidth, gradient } = resolveTaperedTopSpan({
      baseLeft, baseRight, height: roundTo(yStart + zoneHeight - yBottom, 2),
      taperLeftDeg, taperRightDeg, boundLeft: baseX, boundRight: siteRight,
    });
    // A site or minimum-width constraint ends the straight segment.
    return {
      topLeft, topRight, topWidth,
      taperStartIndex: gradient ? startIndex : null,
      slope: gradient && { baseLeft, baseRight, yBottom, ...gradient },
    };
  }

  function appendZoneFloors(
    zone: Zone, zoneIndex: number, yStart: number, zoneHeight: number,
    xLeft: number, xRight: number, topLeft: number, topRight: number,
    slope: { baseLeft: number, baseRight: number, yBottom: number, left: number, right: number } | null
  ) {
    const isTopIntegrated = Boolean(bulkhead?.integrateEquilateral && zoneIndex === zones.length - 1);
    const absorbedFloors = isTopIntegrated
      ? clamp(Math.floor(bulkhead?.integratedFloors || 0), 0, Math.max(0, zone.floors - 1))
      : 0;
    const crownStartIndex = zone.floors - absorbedFloors;
    const crownBaseY = roundTo(yStart + crownStartIndex * zone.floorHeight, 2);
    const crownTipY = roundTo(yStart + zoneHeight + Number(bulkhead?.height || 0), 2);
    const crownBaseSpan = isTopIntegrated && absorbedFloors > 0
      ? getZoneSpanAtY(
          { yBottom: yStart, yTop: yStart + zoneHeight, baseLeft: xLeft, baseRight: xRight, topLeft, topRight },
          crownBaseY
        )
      : null;
    const crownApexX = crownBaseSpan ? roundTo((crownBaseSpan.xLeft + crownBaseSpan.xRight) / 2, 2) : 0;

    for (let floorIndex = 0; floorIndex < zone.floors; floorIndex++) {
      const yBottom = roundTo(cursorY, 2);
      const yTop = roundTo(cursorY + zone.floorHeight, 2);
      const inIntegratedCrown = Boolean(crownBaseSpan && floorIndex >= crownStartIndex);

      let floorLeft;
      let floorRight;
      let floorTopLeft;
      let floorTopRight;
      if (inIntegratedCrown && crownBaseSpan) {
        const crownH = Math.max(0.001, crownTipY - crownBaseY);
        const uBot = clamp((yBottom - crownBaseY) / crownH, 0, 1);
        const uTop = clamp((yTop - crownBaseY) / crownH, 0, 1);
        floorLeft = roundTo(crownBaseSpan.xLeft + (crownApexX - crownBaseSpan.xLeft) * uBot, 2);
        floorRight = roundTo(crownBaseSpan.xRight + (crownApexX - crownBaseSpan.xRight) * uBot, 2);
        floorTopLeft = roundTo(crownBaseSpan.xLeft + (crownApexX - crownBaseSpan.xLeft) * uTop, 2);
        floorTopRight = roundTo(crownBaseSpan.xRight + (crownApexX - crownBaseSpan.xRight) * uTop, 2);
      } else if (slope) {
        floorLeft = roundTo(slope.baseLeft + slope.left * (yBottom - slope.yBottom), 2);
        floorRight = roundTo(slope.baseRight - slope.right * (yBottom - slope.yBottom), 2);
        floorTopLeft = roundTo(slope.baseLeft + slope.left * (yTop - slope.yBottom), 2);
        floorTopRight = roundTo(slope.baseRight - slope.right * (yTop - slope.yBottom), 2);
      } else {
        const tBot = floorIndex / zone.floors;
        const tTop = (floorIndex + 1) / zone.floors;
        floorLeft = roundTo(xLeft + (topLeft - xLeft) * tBot, 2);
        floorRight = roundTo(xRight + (topRight - xRight) * tBot, 2);
        floorTopLeft = roundTo(xLeft + (topLeft - xLeft) * tTop, 2);
        floorTopRight = roundTo(xRight + (topRight - xRight) * tTop, 2);
      }

      const globalIndex = floors.length;
      floors.push({
        index: globalIndex,
        zoneKey: zone.key,
        zoneIndex,
        zoneLabel: zone.label,
        zoneKind: zone.kind,
        xLeft: floorLeft,
        xRight: floorRight,
        topLeft: floorTopLeft,
        topRight: floorTopRight,
        width: roundTo(Math.max(0, floorRight - floorLeft), 2),
        yBottom,
        yTop,
        height: zone.floorHeight,
        isLobby: zone.kind === 'lobby',
        isMechanical: zone.kind === 'mechanical',
        inIntegratedCrown,
        lit: zone.kind === 'mechanical' ? false : (previousLighting.get(globalIndex) ?? false),
      });
      cursorY = yTop;
    }
  }
}

/**
 * Computes CTBUH-style architectural height & floor count metrics for a normalized building:
 * - roof: main horizontal structural roof slab elevation (`building.height`)
 * - architecturalHeight: height to architectural top (roof + integral parapets/crowns/spires;
 *   excludes utilitarian mechanical bulkheads, antennas, masts, and signage)
 * - tip: absolute highest point including functional-technical equipment (bulkheads, antennas, masts)
 * - topFloor: CTBUH Highest Occupied Floor — floor-slab elevation (`yBottom`) of the topmost
 *   non-mechanical floor
 * - floorCountInclMech / floorCountExclMech: total vs. occupied/lobby floor counts
 */
export function computeBuildingMetrics(building: Pick<Building, 'height' | 'totalHeight' | 'bulkhead' | 'floors'> & {
  parapetHeight?: number;
  crownHeight?: number;
  spireHeight?: number;
  antennaHeight?: number;
}) {
  const roof = roundTo(Number(building?.height || 0), 2);
  const bulkheadHeight = Number(building?.bulkhead?.height || 0);
  const architecturalCap = building?.bulkhead?.integrateEquilateral || building?.bulkhead?.parapet;
  const integratedCrownH = architecturalCap ? Math.max(0, bulkheadHeight) : 0;
  const archExtension =
    integratedCrownH +
    Number(building?.parapetHeight || 0) +
    Number(building?.crownHeight || 0) +
    Number(building?.spireHeight || 0);
  const antennaHeight = Number(building?.antennaHeight || 0);

  const architecturalHeight = roundTo(roof + Math.max(0, archExtension), 2);
  const highestEquipment = Math.max(
    architecturalHeight,
    roof + Math.max(0, bulkheadHeight),
    roof + Math.max(0, antennaHeight)
  );
  const tip = roundTo(
    Number.isFinite(building?.totalHeight)
      ? Math.max(building.totalHeight, highestEquipment)
      : highestEquipment,
    2
  );

  const floors = Array.isArray(building?.floors) ? building.floors : [];
  let floorCountExclMech = 0;
  let topFloor = 0;
  for (let i = 0; i < floors.length; i++) {
    const floor = floors[i];
    if (!floor.isMechanical) {
      floorCountExclMech += 1;
      if (Number.isFinite(floor.yBottom) && floor.yBottom >= topFloor) {
        topFloor = floor.yBottom;
      }
    }
  }

  return {
    architecturalHeight,
    tip,
    roof,
    topFloor: roundTo(topFloor, 2),
    floorCountInclMech: floors.length,
    floorCountExclMech,
  };
}

/**
 * Computes structural massing metrics across all non-bulkhead floor zones.
 */
export function computeStructureMetrics(
  building: Pick<Building, 'x' | 'width' | 'zoneGeometries' | 'bulkhead'>
) {
  const siteWidth = roundTo(Number(building?.width || 0), 1);
  const bx = Number(building?.x || 0);
  const zoneGeometries = Array.isArray(building?.zoneGeometries) ? building.zoneGeometries : [];
  if (zoneGeometries.length === 0) {
    return {
      largestStructuralWidth: siteWidth,
      bulkLeft: bx,
      bulkRight: bx + siteWidth,
      bulkWidth: siteWidth,
      siteWidth,
      siteUtilization: 100,
      hasSetbacks: false,
      hasTaper: false,
      setbackCount: 0,
    };
  }

  let largestStructuralWidth = 0;
  let bulkLeft = Infinity;
  let bulkRight = -Infinity;
  let hasSetbacks = false;
  let hasTaper = Boolean(
    building?.bulkhead?.integrateEquilateral ||
      building?.bulkhead?.apexTriangle ||
      Math.abs(building?.bulkhead?.taperLeftDeg || 0) > 0.05 ||
      Math.abs(building?.bulkhead?.taperRightDeg || 0) > 0.05
  );
  let setbackCount = 0;
  const refW = zoneGeometries[0].width;
  const refL = zoneGeometries[0].xLeft;

  for (let i = 0; i < zoneGeometries.length; i++) {
    const zoneGeometry = zoneGeometries[i];
    const zoneMaxW = Math.max(zoneGeometry.baseWidth ?? zoneGeometry.width ?? 0, zoneGeometry.topWidth ?? 0);
    const zMinX = zoneGeometry.minX ?? Math.min(zoneGeometry.xLeft, zoneGeometry.topLeft ?? zoneGeometry.xLeft);
    const zMaxX = zoneGeometry.maxX ?? Math.max(zoneGeometry.xRight, zoneGeometry.topRight ?? zoneGeometry.xRight);
    if (zoneMaxW > largestStructuralWidth) largestStructuralWidth = zoneMaxW;
    if (zMinX < bulkLeft) bulkLeft = zMinX;
    if (zMaxX > bulkRight) bulkRight = zMaxX;
    if (Math.abs((zoneGeometry.taperLeftDeg || 0)) > 0.05 || Math.abs((zoneGeometry.taperRightDeg || 0)) > 0.05) {
      hasTaper = true;
    }
    if (Math.abs(zoneGeometry.width - refW) > 0.05 || Math.abs(zoneGeometry.xLeft - refL) > 0.05) {
      hasSetbacks = true;
    }
    const prevTopW = i > 0 ? (zoneGeometries[i - 1].topWidth ?? zoneGeometries[i - 1].width) : 0;
    if (i > 0 && zoneGeometries[i - 1].kind !== 'lobby' && zoneGeometry.width < prevTopW - 0.05) {
      setbackCount += 1;
    }
  }

  largestStructuralWidth = roundTo(largestStructuralWidth || siteWidth, 1);
  const bulkWidth = roundTo(Math.max(0, bulkRight - bulkLeft), 1);
  const siteUtilization =
    siteWidth > 0 ? Math.min(100, Math.round((largestStructuralWidth / siteWidth) * 100)) : 100;

  return {
    largestStructuralWidth,
    bulkLeft: roundTo(bulkLeft, 2),
    bulkRight: roundTo(bulkRight, 2),
    bulkWidth,
    siteWidth,
    siteUtilization,
    hasSetbacks,
    hasTaper,
    setbackCount,
  };
}

export function getBuildingsBounds(buildings: readonly Pick<Building, 'x' | 'width' | 'totalHeight'>[]) {
  if (!buildings || buildings.length === 0) {
    return { minX: 0, maxX: 1000, maxHeight: 300 };
  }
  const minX = Math.min(...buildings.map((b) => b.x));
  const maxX = Math.max(...buildings.map((b) => b.x + b.width));
  const maxHeight = Math.max(...buildings.map((b) => b.totalHeight));
  return { minX, maxX, maxHeight };
}

function pointHitsZoneSegments(zoneGeometry: HorizontalEnvelope, worldX: number) {
  if (Array.isArray(zoneGeometry.segments) && zoneGeometry.segments.length > 0) {
    return zoneGeometry.segments.some((seg) => worldX >= seg.xLeft && worldX <= seg.xRight);
  }
  return worldX >= zoneGeometry.xLeft && worldX <= zoneGeometry.xRight;
}

function pointHitsZones(zones: readonly ZoneGeometry[], roof: BulkheadGeometry, x: number, y: number) {
  for (const zone of zones) {
    if (y < zone.yBottom || y > zone.yTop) continue;
    // The integrated crown replaces the upper corners of the top zone.
    if (roof.isIntegrated && zone === zones.at(-1) && y >= roof.yBottom) continue;
    if (Math.abs(zone.taperLeftDeg) > 0.01 || Math.abs(zone.taperRightDeg) > 0.01) {
      const span = getZoneSpanAtY(zone, y);
      if (x >= span.xLeft && x <= span.xRight) return true;
    } else if (pointHitsZoneSegments(zone, x)) {
      return true;
    }
  }
  return false;
}

function containsPoint(building: Building, x: number, y: number) {
  const roof = getBulkheadRect(building);
  if (y >= roof.yBottom && y <= roof.yTop) {
    const span = getZoneSpanAtY(roof, y);
    if (x >= span.xLeft && x <= span.xRight) return true;
  }
  if (!(y >= 0 && y <= building.height)) return false;
  const zones = building.zoneGeometries;
  if (!Array.isArray(zones) || (zones[0]?.width ?? 0) <= 0) {
    return x >= building.x && x <= building.x + building.width;
  }
  return pointHitsZones(zones, roof, x, y);
}

export function hitTestBuildings(buildings: readonly Building[], worldX: number, worldY: number): Building | null {
  // Paint order: back-to-front ascending by layer depth.
  // Hit-test front-to-back (descending).
  const orderedLayers = getOrderedActiveLayers(buildings);
  for (let li = orderedLayers.length - 1; li >= 0; li--) {
    const targetLayer = orderedLayers[li];
    for (let i = buildings.length - 1; i >= 0; i--) {
      const b = buildings[i];
      if (b.hidden || b.layer !== targetLayer) continue;

      if (containsPoint(b, worldX, worldY)) return b;
    }
  }
  return null;
}
