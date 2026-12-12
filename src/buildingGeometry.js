// Pure building, floor-stack, bulkhead, bounds, and spatial hit-test geometry.
// Precomputes per-zone horizontal envelopes (`xLeft`, `xRight`, `width`, `segments`, `voids`)
// so future per-zone setbacks and open-air sky-garden cutouts plug in without changing
// renderer, handle, or hit-test contracts.

import { clamp, roundTo } from './math.js';
import { BUILDING_LAYERS, INTERNAL_BUILDING_LAYERS, LIMITS } from './constants.js';

function layerDepthOrder(layer) {
  if (layer === 'background') return 0;
  if (layer === 'foreground') return 1;
  const idx = INTERNAL_BUILDING_LAYERS.indexOf(layer);
  return idx >= 0 ? idx : 1;
}

export function getOrderedActiveLayers(buildings) {
  if (!Array.isArray(buildings) || buildings.length === 0) {
    return [...BUILDING_LAYERS];
  }
  const seen = new Set();
  for (let i = 0; i < buildings.length; i++) {
    seen.add(buildings[i].layer || 'foreground');
  }
  return Array.from(seen).sort((a, b) => {
    const diff = layerDepthOrder(a) - layerDepthOrder(b);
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
export function resolveZoneHorizontalEnvelope(zone, { baseX = 0, baseWidth = 0 } = {}) {
  const siteWidth = Math.max(0, Number(baseWidth) || 0);
  const rawZoneWidth =
    zone && zone.width !== undefined && zone.width !== null && Number.isFinite(Number(zone.width))
      ? Number(zone.width)
      : siteWidth;
  const width = roundTo(clamp(rawZoneWidth, 0, siteWidth), 2);
  const offsetRatio = clamp(
    zone && zone.offsetRatio !== undefined && zone.offsetRatio !== null && Number.isFinite(Number(zone.offsetRatio))
      ? Number(zone.offsetRatio)
      : 0.5,
    0,
    1
  );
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
export function getZoneSpanAtY(zm, worldY) {
  const baseLeft = Number.isFinite(zm?.baseLeft) ? zm.baseLeft : Number(zm?.xLeft || 0);
  const baseRight = Number.isFinite(zm?.baseRight) ? zm.baseRight : Number(zm?.xRight || baseLeft);
  const topLeft = Number.isFinite(zm?.topLeft) ? zm.topLeft : baseLeft;
  const topRight = Number.isFinite(zm?.topRight) ? zm.topRight : baseRight;
  const yBottom = Number(zm?.yBottom || 0);
  const yTop = Number.isFinite(zm?.yTop) ? zm.yTop : yBottom;
  const spanY = yTop - yBottom;
  const t = spanY > 0.001 ? clamp((worldY - yBottom) / spanY, 0, 1) : 0;
  const xLeft = roundTo(baseLeft + (topLeft - baseLeft) * t, 2);
  const xRight = roundTo(baseRight + (topRight - baseRight) * t, 2);
  return { xLeft, xRight, width: roundTo(Math.max(0, xRight - xLeft), 2) };
}

function resolveTaperedTopSpan({
  baseLeft,
  baseRight,
  height,
  taperLeftDeg = 0,
  taperRightDeg = 0,
  boundLeft = -Infinity,
  boundRight = Infinity,
  minTopWidth = LIMITS.MIN_ZONE_TOP_WIDTH,
}) {
  const baseW = Math.max(0, baseRight - baseLeft);
  const radL = (Number(taperLeftDeg || 0) * Math.PI) / 180;
  const radR = (Number(taperRightDeg || 0) * Math.PI) / 180;
  const rawTopLeft = baseLeft + height * Math.tan(radL);
  const rawTopRight = baseRight - height * Math.tan(radR);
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

  topLeft = roundTo(clamp(topLeft, boundLeft, boundRight), 2);
  topRight = roundTo(clamp(topRight, topLeft, boundRight), 2);
  return {
    topLeft,
    topRight,
    topWidth: roundTo(Math.max(0, topRight - topLeft), 2),
  };
}

export function getBulkheadRect(building) {
  const bh = building.bulkhead;
  const topZone =
    Array.isArray(building.zoneMetrics) && building.zoneMetrics.length > 0
      ? building.zoneMetrics[building.zoneMetrics.length - 1]
      : null;

  if (bh.integrateEquilateral && topZone) {
    const nAbsorb = clamp(Math.floor(bh.integratedFloors || 0), 0, Math.max(0, topZone.floors - 1));
    const crownBaseY = roundTo(topZone.yBottom + (topZone.floors - nAbsorb) * topZone.floorHeight, 2);
    const crownBaseSpan = getZoneSpanAtY(topZone, crownBaseY);
    const yTop = roundTo(building.height + bh.height, 2);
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
      integratedFloors: nAbsorb,
    };
  }

  const roofLeft = topZone && Number.isFinite(topZone.topLeft)
    ? topZone.topLeft
    : topZone && Number.isFinite(topZone.xLeft)
      ? topZone.xLeft
      : building.x;
  const roofWidth = topZone && Number.isFinite(topZone.topWidth) && topZone.topWidth > 0
    ? topZone.topWidth
    : topZone && Number.isFinite(topZone.width) && topZone.width > 0
      ? topZone.width
      : building.width;

  const effWidth = roundTo(clamp(bh.width, Math.min(LIMITS.MIN_BULKHEAD_WIDTH, roofWidth), Math.max(1, roofWidth)), 1);
  const availableSlack = Math.max(0, roofWidth - effWidth);
  const left = roundTo(roofLeft + availableSlack * bh.offsetRatio, 2);
  const right = roundTo(left + effWidth, 2);
  const roofRight = roundTo(roofLeft + roofWidth, 2);

  let topLeft = left;
  let topRight = right;
  let topWidth = effWidth;
  if (bh.apexTriangle) {
    const mid = roundTo((left + right) / 2, 2);
    topLeft = mid;
    topRight = mid;
    topWidth = 0;
  } else if (Math.abs(bh.taperLeftDeg || 0) > 0.01 || Math.abs(bh.taperRightDeg || 0) > 0.01) {
    const tapered = resolveTaperedTopSpan({
      baseLeft: left,
      baseRight: right,
      height: bh.height,
      taperLeftDeg: bh.taperLeftDeg || 0,
      taperRightDeg: bh.taperRightDeg || 0,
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
    yTop: roundTo(building.height + bh.height, 2),
    height: bh.height,
    isTriangle: topWidth <= 0.05,
    isIntegrated: false,
    integratedFloors: 0,
  };
}

export function getTaperGroupResolvedAngle(building, groupId) {
  const grp = (building?.taperGroups || []).find((g) => g.id === groupId);
  const members = (building?.zoneMetrics || []).filter((zm) => zm.taperGroupId === groupId);
  const totalHeight = roundTo(
    members.reduce((sum, zm) => sum + (zm.height || 0), 0),
    2
  );
  if (!grp) {
    return { leftDeg: 0, rightDeg: 0, memberCount: 0, totalHeight: 0 };
  }
  if (members.length === 0) {
    return {
      leftDeg: grp.taperLeftDeg,
      rightDeg: grp.symmetric ? grp.taperLeftDeg : grp.taperRightDeg,
      memberCount: 0,
      totalHeight: 0,
    };
  }
  return {
    leftDeg: members[0].taperLeftDeg ?? grp.taperLeftDeg,
    rightDeg: members[0].taperRightDeg ?? (grp.symmetric ? grp.taperLeftDeg : grp.taperRightDeg),
    memberCount: members.length,
    totalHeight,
  };
}

export function computeBuildingFloors(
  zones,
  previousFloors = [],
  envelope = null,
  bulkhead = null,
  taperGroups = []
) {
  const prevLitMap = new Map();
  if (Array.isArray(previousFloors)) {
    for (const fl of previousFloors) {
      if (fl && typeof fl.index === 'number') {
        prevLitMap.set(fl.index, Boolean(fl.lit));
      }
    }
  }

  const baseX = Number.isFinite(envelope?.x) ? envelope.x : 0;
  const baseWidth = Number.isFinite(envelope?.width) ? envelope.width : 0;
  const siteRight = baseX + baseWidth;

  const groupMap = new Map(
    (Array.isArray(taperGroups) ? taperGroups : []).map((g) => [g.id, g])
  );
  const groupFirstIndex = new Map();
  const groupTotalHeight = new Map();
  for (let zi = 0; zi < zones.length; zi++) {
    const z = zones[zi];
    if (!z.taperGroupId || !groupMap.has(z.taperGroupId)) continue;
    if (!groupFirstIndex.has(z.taperGroupId)) {
      groupFirstIndex.set(z.taperGroupId, zi);
    }
    const zh = roundTo(z.floors * z.floorHeight, 2);
    groupTotalHeight.set(z.taperGroupId, (groupTotalHeight.get(z.taperGroupId) || 0) + zh);
  }
  const groupStartWidth = new Map();

  const floors = [];
  const zoneMetrics = [];
  let cursorY = 0;
  let globalIndex = 0;

  for (let zi = 0; zi < zones.length; zi++) {
    const zone = zones[zi];
    const yStart = roundTo(cursorY, 2);
    const grp = zone.taperGroupId ? groupMap.get(zone.taperGroupId) || null : null;
    const isGroupContinuation = Boolean(
      grp && grp.followBelow && groupFirstIndex.get(grp.id) !== undefined && zi > groupFirstIndex.get(grp.id)
    );
    const effectiveFollowBelow = zi > 0 && (Boolean(zone.followBelow) || isGroupContinuation);

    const horiz = resolveZoneHorizontalEnvelope(zone, { baseX, baseWidth });
    let width = horiz.width;
    let xLeft = horiz.xLeft;
    let xRight = horiz.xRight;

    if (effectiveFollowBelow && zoneMetrics.length > 0) {
      // Flush Join: base locks cleanly to top span of zone directly underneath
      const prev = zoneMetrics[zi - 1];
      xLeft = roundTo(clamp(prev.topLeft, baseX, siteRight), 2);
      xRight = roundTo(clamp(prev.topRight, xLeft, siteRight), 2);
      width = roundTo(Math.max(0, xRight - xLeft), 2);
    } else if (zi > 0 && zones[zi - 1].kind !== 'lobby' && zoneMetrics.length > 0) {
      // Anti-floating structural bearing guard (above Lobby undercut exemption)
      const prev = zoneMetrics[zi - 1];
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

    if (grp && !groupStartWidth.has(grp.id)) {
      groupStartWidth.set(grp.id, width);
    }

    const zoneHeight = roundTo(zone.floors * zone.floorHeight, 2);
    let taperLeftDeg = Number(zone.taperLeftDeg || 0);
    let taperRightDeg = Number(zone.taperRightDeg || 0);
    if (grp) {
      if (grp.mode === 'targetTopWidth') {
        const startW = groupStartWidth.get(grp.id) ?? width;
        const totalH = Math.max(0.1, groupTotalHeight.get(grp.id) || zoneHeight);
        const targetW = clamp(grp.targetTopWidth, LIMITS.MIN_ZONE_TOP_WIDTH, LIMITS.MAX_WIDTH);
        const deltaW = startW - targetW;
        const solvedDeg = roundTo(
          clamp(
            (Math.atan2(deltaW / 2, totalH) * 180) / Math.PI,
            LIMITS.MIN_TAPER_DEG,
            LIMITS.MAX_TAPER_DEG
          ),
          2
        );
        taperLeftDeg = solvedDeg;
        taperRightDeg = solvedDeg;
      } else {
        taperLeftDeg = Number(grp.taperLeftDeg || 0);
        taperRightDeg = grp.symmetric ? taperLeftDeg : Number(grp.taperRightDeg || 0);
      }
    }
    const taperedTop =
      Math.abs(taperLeftDeg) > 0.01 || Math.abs(taperRightDeg) > 0.01
        ? resolveTaperedTopSpan({
            baseLeft: xLeft,
            baseRight: xRight,
            height: zoneHeight,
            taperLeftDeg,
            taperRightDeg,
            boundLeft: baseX,
            boundRight: siteRight,
            minTopWidth: LIMITS.MIN_ZONE_TOP_WIDTH,
          })
        : { topLeft: xLeft, topRight: xRight, topWidth: width };

    const { topLeft, topRight, topWidth } = taperedTop;
    const slack = Math.max(0, baseWidth - width);
    const effOffsetRatio =
      slack > 0.001 ? roundTo(clamp((xLeft - baseX) / slack, 0, 1), 2) : horiz.offsetRatio;

    const isTopIntegrated = Boolean(bulkhead?.integrateEquilateral && zi === zones.length - 1);
    const nAbsorb = isTopIntegrated
      ? clamp(Math.floor(bulkhead.integratedFloors || 0), 0, Math.max(0, zone.floors - 1))
      : 0;
    const splitIdx = zone.floors - nAbsorb;
    const crownBaseY = roundTo(yStart + splitIdx * zone.floorHeight, 2);
    const crownTipY = roundTo(yStart + zoneHeight + Number(bulkhead?.height || 0), 2);
    const crownBaseSpan = isTopIntegrated && nAbsorb > 0
      ? getZoneSpanAtY(
          { yBottom: yStart, yTop: yStart + zoneHeight, baseLeft: xLeft, baseRight: xRight, topLeft, topRight },
          crownBaseY
        )
      : null;
    const crownApexX = crownBaseSpan ? roundTo((crownBaseSpan.xLeft + crownBaseSpan.xRight) / 2, 2) : 0;

    for (let fi = 0; fi < zone.floors; fi++) {
      const yBottom = roundTo(cursorY, 2);
      const yTop = roundTo(cursorY + zone.floorHeight, 2);
      const inIntegratedCrown = Boolean(crownBaseSpan && fi >= splitIdx);

      let flLeft;
      let flRight;
      let flTopLeft;
      let flTopRight;
      if (inIntegratedCrown) {
        const crownH = Math.max(0.001, crownTipY - crownBaseY);
        const uBot = clamp((yBottom - crownBaseY) / crownH, 0, 1);
        const uTop = clamp((yTop - crownBaseY) / crownH, 0, 1);
        flLeft = roundTo(crownBaseSpan.xLeft + (crownApexX - crownBaseSpan.xLeft) * uBot, 2);
        flRight = roundTo(crownBaseSpan.xRight + (crownApexX - crownBaseSpan.xRight) * uBot, 2);
        flTopLeft = roundTo(crownBaseSpan.xLeft + (crownApexX - crownBaseSpan.xLeft) * uTop, 2);
        flTopRight = roundTo(crownBaseSpan.xRight + (crownApexX - crownBaseSpan.xRight) * uTop, 2);
      } else {
        const tBot = fi / zone.floors;
        const tTop = (fi + 1) / zone.floors;
        flLeft = roundTo(xLeft + (topLeft - xLeft) * tBot, 2);
        flRight = roundTo(xRight + (topRight - xRight) * tBot, 2);
        flTopLeft = roundTo(xLeft + (topLeft - xLeft) * tTop, 2);
        flTopRight = roundTo(xRight + (topRight - xRight) * tTop, 2);
      }

      floors.push({
        index: globalIndex,
        zoneId: zone.id,
        zoneIndex: zi,
        zoneLabel: zone.label,
        zoneKind: zone.kind,
        xLeft: flLeft,
        xRight: flRight,
        topLeft: flTopLeft,
        topRight: flTopRight,
        width: roundTo(Math.max(0, flRight - flLeft), 2),
        yBottom,
        yTop,
        height: zone.floorHeight,
        isLobby: zone.kind === 'lobby',
        isMechanical: zone.kind === 'mechanical',
        inIntegratedCrown,
        lit: zone.kind === 'mechanical' ? false : (prevLitMap.get(globalIndex) ?? false),
      });
      cursorY = yTop;
      globalIndex += 1;
    }

    const yEnd = roundTo(cursorY, 2);
    zoneMetrics.push({
      id: zone.id,
      zoneIndex: zi,
      label: zone.label,
      kind: zone.kind,
      floors: zone.floors,
      floorHeight: zone.floorHeight,
      dividerMode: zone.dividerMode || 'none',
      mechStyle: zone.mechStyle,
      barWidthRatio: zone.barWidthRatio,
      barHeightRatio: zone.barHeightRatio,
      barcodeFacadeWidth: zone.barcodeFacadeWidth,
      barcodeLouverWidth: zone.barcodeLouverWidth,
      barcodeSpanRatio: zone.barcodeSpanRatio,
      taperLeftDeg,
      taperRightDeg,
      taperGroupId: grp ? grp.id : null,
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
      offsetRatio: effOffsetRatio,
      segments: width > 0 ? [{ xLeft, xRight, width }] : [],
      voids: horiz.voids,
      yBottom: yStart,
      yTop: yEnd,
      height: roundTo(yEnd - yStart, 2),
    });
  }

  return { floors, zoneMetrics, roofHeight: roundTo(cursorY, 2) };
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
export function computeBuildingMetrics(building) {
  const roof = roundTo(Number(building?.height || 0), 2);
  const bulkheadHeight = Number(building?.bulkhead?.height || 0);
  const integratedCrownH = building?.bulkhead?.integrateEquilateral ? Math.max(0, bulkheadHeight) : 0;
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
    const fl = floors[i];
    if (!fl.isMechanical) {
      floorCountExclMech += 1;
      if (Number.isFinite(fl.yBottom) && fl.yBottom >= topFloor) {
        topFloor = fl.yBottom;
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
export function computeStructureMetrics(building) {
  const siteWidth = roundTo(Number(building?.width || 0), 1);
  const bx = Number(building?.x || 0);
  const zms = Array.isArray(building?.zoneMetrics) ? building.zoneMetrics : [];
  if (zms.length === 0) {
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
  const refW = zms[0].width;
  const refL = zms[0].xLeft;

  for (let i = 0; i < zms.length; i++) {
    const zm = zms[i];
    const zoneMaxW = Math.max(zm.baseWidth ?? zm.width ?? 0, zm.topWidth ?? 0);
    const zMinX = zm.minX ?? Math.min(zm.xLeft, zm.topLeft ?? zm.xLeft);
    const zMaxX = zm.maxX ?? Math.max(zm.xRight, zm.topRight ?? zm.xRight);
    if (zoneMaxW > largestStructuralWidth) largestStructuralWidth = zoneMaxW;
    if (zMinX < bulkLeft) bulkLeft = zMinX;
    if (zMaxX > bulkRight) bulkRight = zMaxX;
    if (Math.abs((zm.taperLeftDeg || 0)) > 0.05 || Math.abs((zm.taperRightDeg || 0)) > 0.05) {
      hasTaper = true;
    }
    if (Math.abs(zm.width - refW) > 0.05 || Math.abs(zm.xLeft - refL) > 0.05) {
      hasSetbacks = true;
    }
    const prevTopW = i > 0 ? (zms[i - 1].topWidth ?? zms[i - 1].width) : 0;
    if (i > 0 && zms[i - 1].kind !== 'lobby' && zm.width < prevTopW - 0.05) {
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

export function getBuildingsBounds(buildings) {
  if (!buildings || buildings.length === 0) {
    return { minX: 0, maxX: 1000, maxHeight: 300 };
  }
  const minX = Math.min(...buildings.map((b) => b.x));
  const maxX = Math.max(...buildings.map((b) => b.x + b.width));
  const maxHeight = Math.max(...buildings.map((b) => b.totalHeight));
  return { minX, maxX, maxHeight };
}

function pointHitsZoneSegments(zoneMetric, worldX) {
  if (Array.isArray(zoneMetric.segments) && zoneMetric.segments.length > 0) {
    return zoneMetric.segments.some((seg) => worldX >= seg.xLeft && worldX <= seg.xRight);
  }
  return worldX >= zoneMetric.xLeft && worldX <= zoneMetric.xRight;
}

export function hitTestBuildings(buildings, worldX, worldY) {
  // Paint order: back-to-front ascending by layer depth.
  // Hit-test front-to-back (descending).
  const orderedLayers = getOrderedActiveLayers(buildings);
  for (let li = orderedLayers.length - 1; li >= 0; li--) {
    const targetLayer = orderedLayers[li];
    for (let i = buildings.length - 1; i >= 0; i--) {
      const b = buildings[i];
      if (b.hidden || b.layer !== targetLayer) continue;

      const bh = getBulkheadRect(b);
      if (worldY >= bh.yBottom && worldY <= bh.yTop) {
        const span = getZoneSpanAtY(bh, worldY);
        if (worldX >= span.xLeft && worldX <= span.xRight) {
          return b;
        }
      }

      if (worldY >= 0 && worldY <= b.height) {
        if (Array.isArray(b.zoneMetrics) && b.zoneMetrics.length > 0 && b.zoneMetrics[0].width > 0) {
          for (let zi = 0; zi < b.zoneMetrics.length; zi++) {
            const zm = b.zoneMetrics[zi];
            if (worldY < zm.yBottom || worldY > zm.yTop) continue;
            // Inside an integrated equilateral crown, test the sloped triangle rather than the cut-away top zone corners
            if (bh.isIntegrated && zi === b.zoneMetrics.length - 1 && worldY >= bh.yBottom) {
              continue;
            }
            if (
              Math.abs(zm.taperLeftDeg || 0) > 0.01 ||
              Math.abs(zm.taperRightDeg || 0) > 0.01
            ) {
              const span = getZoneSpanAtY(zm, worldY);
              if (worldX >= span.xLeft && worldX <= span.xRight) {
                return b;
              }
            } else if (pointHitsZoneSegments(zm, worldX)) {
              return b;
            }
          }
        } else if (worldX >= b.x && worldX <= b.x + b.width) {
          return b;
        }
      }
    }
  }
  return null;
}
