// Building, zone, bulkhead, and random-generator schema normalization and inheritance rules.

import {
  BUILDING_LAYERS,
  HEIGHT_DISTRIBUTIONS,
  INTERNAL_BUILDING_LAYERS,
  LIMITS,
  MECH_STYLES,
  RANDOM_DEFAULTS,
  ZONE_DIVIDER_MODES,
  ZONE_KINDS,
} from './constants.js';
import { clampArchitecturalColor, DAYTIME_TONES, isCustomHexTone } from './palettes.js';
import { clamp, roundTo } from './math.js';
import { computeBuildingFloors } from './buildingGeometry.js';

export function normalizeLayer(raw) {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < LIMITS.MAX_LAYERS) {
    return INTERNAL_BUILDING_LAYERS[raw];
  }
  if (typeof raw === 'string') {
    if (BUILDING_LAYERS.includes(raw) || INTERNAL_BUILDING_LAYERS.includes(raw)) {
      return raw;
    }
  }
  return 'foreground';
}

export function getLayerOrder(layer) {
  if (layer === 'background') return 0;
  if (layer === 'foreground') return 1;
  const idx = INTERNAL_BUILDING_LAYERS.indexOf(layer);
  return idx >= 0 ? idx : 1;
}

export const MECH_DEFAULTS = Object.freeze({
  STYLE: 'barcode',
  BAR_WIDTH_RATIO: 0.58,
  BAR_HEIGHT_RATIO: 0.68,
  BARCODE_FACADE_WIDTH: 3.0,
  BARCODE_LOUVER_WIDTH: 2.0,
  BARCODE_SPAN_RATIO: 1.0,
});

export function getNextOccupiedZoneLabel(zones) {
  const occupiedCount = zones.filter((z) => z.kind === 'occupied').length;
  const letter = String.fromCharCode(65 + (occupiedCount % 26));
  return `Zone ${letter}`;
}

export function getNextMechanicalZoneLabel(zones) {
  const mechCount = zones.filter((z) => z.kind === 'mechanical').length;
  return mechCount === 0 ? 'Mechanical' : `Mechanical ${mechCount + 1}`;
}

export function normalizeTaperGroup(raw, index = 0) {
  const mode = raw?.mode === 'targetTopWidth' ? 'targetTopWidth' : 'angle';
  const symmetric = raw?.symmetric !== false;
  const rawLeft = raw?.taperLeftDeg;
  const taperLeftDeg =
    rawLeft !== undefined && rawLeft !== null && rawLeft !== '' && Number.isFinite(Number(rawLeft))
      ? roundTo(clamp(Number(rawLeft), LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1)
      : 1;
  const rawRight = raw?.taperRightDeg;
  const taperRightDeg = symmetric
    ? taperLeftDeg
    : rawRight !== undefined && rawRight !== null && rawRight !== '' && Number.isFinite(Number(rawRight))
      ? roundTo(clamp(Number(rawRight), LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1)
      : 1;
  const rawTargetTop = raw?.targetTopWidth;
  const targetTopWidth =
    rawTargetTop !== undefined &&
    rawTargetTop !== null &&
    rawTargetTop !== '' &&
    Number.isFinite(Number(rawTargetTop))
      ? roundTo(clamp(Number(rawTargetTop), LIMITS.MIN_ZONE_TOP_WIDTH, LIMITS.MAX_WIDTH), 1)
      : 24;
  const fallbackName = `Set ${String.fromCharCode(65 + (index % 26))}`;

  return {
    id: String(raw?.id || `tg-${index + 1}`),
    name: String(raw?.name || fallbackName).trim() || fallbackName,
    mode,
    symmetric,
    taperLeftDeg,
    taperRightDeg,
    targetTopWidth,
    followBelow: raw?.followBelow !== false,
  };
}

export function normalizeZone(raw, index = 0) {
  const rawKind = typeof raw?.kind === 'string' ? raw.kind.trim() : '';
  const isKnownKind = ZONE_KINDS.includes(rawKind);
  const kind = isKnownKind ? rawKind : 'occupied';
  const unknownKind = rawKind && !isKnownKind ? rawKind : null;
  const defaultFloorHeight =
    kind === 'lobby' ? 7.5 : kind === 'mechanical' ? 6.0 : 4.0;
  const floors = Math.round(
    clamp(
      Number(raw?.floors ?? (kind === 'occupied' ? 12 : 1)),
      LIMITS.MIN_ZONE_FLOORS,
      LIMITS.MAX_ZONE_FLOORS
    )
  );
  const maxFloorH =
    kind === 'mechanical' ? LIMITS.MAX_MECH_FLOOR_HEIGHT : LIMITS.MAX_ZONE_FLOOR_HEIGHT;
  const floorHeight = roundTo(
    clamp(
      Number(raw?.floorHeight ?? defaultFloorHeight),
      LIMITS.MIN_ZONE_FLOOR_HEIGHT,
      maxFloorH
    ),
    1
  );
  const fallbackLabel =
    kind === 'lobby'
      ? 'Lobby'
      : kind === 'mechanical'
        ? 'Mechanical'
        : `Zone ${String.fromCharCode(65 + (index % 26))}`;

  const mechStyle = MECH_STYLES.includes(raw?.mechStyle) ? raw.mechStyle : MECH_DEFAULTS.STYLE;
  const dividerMode = ZONE_DIVIDER_MODES.includes(raw?.dividerMode) ? raw.dividerMode : 'none';
  const rawBarW = raw?.barWidthRatio;
  const rawSpanW = raw?.barcodeSpanRatio;
  const barWidthRatio = roundTo(
    clamp(
      Number(rawBarW ?? rawSpanW ?? MECH_DEFAULTS.BAR_WIDTH_RATIO),
      LIMITS.MIN_BAR_WIDTH_RATIO,
      LIMITS.MAX_BAR_WIDTH_RATIO
    ),
    2
  );
  const barHeightRatio = roundTo(
    clamp(
      Number(raw?.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO),
      LIMITS.MIN_BAR_HEIGHT_RATIO,
      LIMITS.MAX_BAR_HEIGHT_RATIO
    ),
    2
  );
  const barcodeFacadeWidth = roundTo(
    clamp(
      Number(raw?.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH),
      LIMITS.MIN_BARCODE_FACADE_W,
      LIMITS.MAX_BARCODE_FACADE_W
    ),
    1
  );
  const barcodeLouverWidth = roundTo(
    clamp(
      Number(raw?.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH),
      LIMITS.MIN_BARCODE_LOUVER_W,
      LIMITS.MAX_BARCODE_LOUVER_W
    ),
    1
  );
  const barcodeSpanRatio = roundTo(
    clamp(
      Number(rawSpanW ?? rawBarW ?? MECH_DEFAULTS.BARCODE_SPAN_RATIO),
      LIMITS.MIN_BARCODE_SPAN_RATIO,
      LIMITS.MAX_BARCODE_SPAN_RATIO
    ),
    2
  );

  const rawWidth = raw?.width;
  const width =
    rawWidth !== undefined && rawWidth !== null && rawWidth !== '' && Number.isFinite(Number(rawWidth))
      ? roundTo(clamp(Number(rawWidth), LIMITS.MIN_ZONE_WIDTH, LIMITS.MAX_WIDTH), 1)
      : null;
  const offsetRatio = roundTo(
    clamp(
      raw?.offsetRatio !== undefined && raw?.offsetRatio !== null && Number.isFinite(Number(raw.offsetRatio))
        ? Number(raw.offsetRatio)
        : 0.5,
      0,
      1
    ),
    2
  );
  const rawTL = raw?.taperLeftDeg;
  const taperLeftDeg =
    rawTL !== undefined && rawTL !== null && rawTL !== '' && Number.isFinite(Number(rawTL))
      ? roundTo(clamp(Number(rawTL), LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1)
      : 0;
  const rawTR = raw?.taperRightDeg;
  const taperRightDeg =
    rawTR !== undefined && rawTR !== null && rawTR !== '' && Number.isFinite(Number(rawTR))
      ? roundTo(clamp(Number(rawTR), LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1)
      : 0;
  const taperGroupId =
    raw?.taperGroupId !== undefined && raw?.taperGroupId !== null && String(raw.taperGroupId).trim()
      ? String(raw.taperGroupId).trim()
      : null;
  const followBelow = Boolean(raw?.followBelow);

  return {
    id: String(raw?.id || `zone-${index + 1}`),
    label: String(raw?.label || fallbackLabel).trim() || fallbackLabel,
    kind,
    floors,
    floorHeight,
    width,
    offsetRatio,
    taperLeftDeg,
    taperRightDeg,
    taperGroupId,
    followBelow,
    dividerMode,
    mechStyle,
    barWidthRatio,
    barHeightRatio,
    barcodeFacadeWidth,
    barcodeLouverWidth,
    barcodeSpanRatio,
    ...(unknownKind ? { unknownKind } : {}),
  };
}

export function extractZoneTemplate(zone) {
  if (!zone) return null;
  const sharedSpan =
    zone.mechStyle === 'bar'
      ? (zone.barWidthRatio ?? zone.barcodeSpanRatio ?? MECH_DEFAULTS.BAR_WIDTH_RATIO)
      : (zone.barcodeSpanRatio ?? zone.barWidthRatio ?? MECH_DEFAULTS.BARCODE_SPAN_RATIO);
  return {
    floors: zone.floors,
    floorHeight: zone.floorHeight,
    dividerMode: ZONE_DIVIDER_MODES.includes(zone.dividerMode) ? zone.dividerMode : 'none',
    mechStyle: MECH_STYLES.includes(zone.mechStyle) ? zone.mechStyle : MECH_DEFAULTS.STYLE,
    barWidthRatio: sharedSpan,
    barHeightRatio: zone.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO,
    barcodeFacadeWidth: zone.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH,
    barcodeLouverWidth: zone.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH,
    barcodeSpanRatio: sharedSpan,
  };
}

/**
 * Pure helper (#36): Resolves width & horizontal alignment for a new zone of ANY kind.
 * 1. Inherits width + offsetRatio from the last created zone on this building (fallback: zone directly below).
 * 2. Caps width at the zone below (never creates a default cantilever).
 *    Lobby exemption: if the zone below is the Lobby, caps at structure/site width instead.
 * 3. Re-applies alignment relative to the zone below, shifting before shrinking to stay inside it.
 */
export function resolveInheritedZoneWidthAndAlign({
  building = null,
  lastCreatedZone = null,
} = {}) {
  const siteWidth = Number(building?.width || 42);
  const bx = Number(building?.x || 0);
  const zones = Array.isArray(building?.zones) ? building.zones : [];
  const zms = Array.isArray(building?.zoneMetrics) ? building.zoneMetrics : [];
  const minW = Math.min(LIMITS.MIN_ZONE_WIDTH, siteWidth);

  const zoneBelow = zones.length > 0 ? zones[zones.length - 1] : null;
  const zmBelow = zms.length > 0 ? zms[zms.length - 1] : null;

  // Lobby undercut exemption: if zone below is Lobby, cap at structure/site width
  const isBelowLobby = zoneBelow?.kind === 'lobby';
  let capWidth = siteWidth;
  let capLeft = bx;
  let capRight = bx + siteWidth;
  if (zoneBelow && !isBelowLobby) {
    const rawCapW =
      zmBelow && Number.isFinite(zmBelow.topWidth)
        ? zmBelow.topWidth
        : Number(zoneBelow.width ?? siteWidth);
    capWidth = roundTo(clamp(rawCapW, minW, siteWidth), 1);
    if (zmBelow) {
      capLeft = Number.isFinite(zmBelow.topLeft) ? zmBelow.topLeft : zmBelow.xLeft;
      capRight = Number.isFinite(zmBelow.topRight) ? zmBelow.topRight : zmBelow.xRight;
    } else {
      const bOff = clamp(Number(zoneBelow.offsetRatio ?? 0.5), 0, 1);
      capLeft = bx + Math.max(0, siteWidth - capWidth) * bOff;
      capRight = capLeft + capWidth;
    }
  }

  const source = lastCreatedZone || zoneBelow;
  const rawWidth =
    source && source.width !== undefined && source.width !== null && Number.isFinite(Number(source.width))
      ? Number(source.width)
      : capWidth;
  const rawOffset =
    source && source.offsetRatio !== undefined && source.offsetRatio !== null && Number.isFinite(Number(source.offsetRatio))
      ? clamp(Number(source.offsetRatio), 0, 1)
      : 0.5;

  const capped = rawWidth > capWidth + 0.05;
  const width = roundTo(clamp(Math.min(rawWidth, capWidth), minW, capWidth), 1);

  // Align inside [capLeft, capRight], shifting before shrinking so it never overhangs
  const slackInCap = Math.max(0, capRight - capLeft - width);
  let targetLeft = capLeft + slackInCap * rawOffset;
  if (targetLeft < capLeft) targetLeft = capLeft;
  if (targetLeft + width > capRight) targetLeft = Math.max(capLeft, capRight - width);

  const slackInSite = Math.max(0, siteWidth - width);
  const offsetRatio =
    slackInSite > 0.001 ? roundTo(clamp((targetLeft - bx) / slackInSite, 0, 1), 2) : 0.5;

  return { width, offsetRatio, capped, capWidth };
}

/**
 * Resolves inherited zone properties for a new zone of `kind` ('occupied' | 'mechanical').
 * Priority:
 *  1. Last edited/added zone of this kind on the same building (`lastZoneByBuilding[building.id][kind]`)
 *  2. Most recent existing zone of this kind on the same building
 *  3. Global last edited/added zone of this kind (`lastZoneGlobal[kind]`)
 *  4. General Settings defaults
 * Width & alignment are resolved independently via `resolveInheritedZoneWidthAndAlign` (#36).
 */
export function resolveInheritedZoneSpec({
  building = null,
  kind = 'occupied',
  lastZoneByBuilding = null,
  lastZoneGlobal = null,
  lastCreatedZone = null,
  defaults = null,
} = {}) {
  const inherit = defaults?.inheritLastZone !== false;
  let tpl = null;
  const widthInfo = building
    ? resolveInheritedZoneWidthAndAlign({ building, lastCreatedZone })
    : { width: null, offsetRatio: 0.5, capped: false, capWidth: null };

  if (inherit) {
    const bId = building?.id;
    if (bId && lastZoneByBuilding && lastZoneByBuilding[bId]?.[kind]) {
      tpl = lastZoneByBuilding[bId][kind];
    } else if (building?.zones?.length) {
      for (let i = building.zones.length - 1; i >= 0; i--) {
        if (building.zones[i].kind === kind) {
          tpl = extractZoneTemplate(building.zones[i]);
          break;
        }
      }
    }
    if (!tpl && lastZoneGlobal?.[kind]) {
      tpl = lastZoneGlobal[kind];
    }
  }

  if (tpl) {
    const sharedW =
      tpl.barWidthRatio ??
      tpl.barcodeSpanRatio ??
      (kind === 'mechanical' ? MECH_DEFAULTS.BAR_WIDTH_RATIO : MECH_DEFAULTS.BARCODE_SPAN_RATIO);
    return {
      kind,
      floors: tpl.floors,
      floorHeight: tpl.floorHeight,
      width: widthInfo.width,
      offsetRatio: widthInfo.offsetRatio,
      _widthCapped: widthInfo.capped,
      _capWidth: widthInfo.capWidth,
      dividerMode: tpl.dividerMode ?? 'none',
      mechStyle: tpl.mechStyle ?? defaults?.mechStyle ?? MECH_DEFAULTS.STYLE,
      barWidthRatio: sharedW,
      barHeightRatio: tpl.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO,
      barcodeFacadeWidth: tpl.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH,
      barcodeLouverWidth: tpl.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH,
      barcodeSpanRatio: sharedW,
    };
  }

  if (kind === 'mechanical') {
    const style = defaults?.mechStyle ?? MECH_DEFAULTS.STYLE;
    return {
      kind: 'mechanical',
      floors: defaults?.mechFloors ?? 1,
      floorHeight: defaults?.mechFloorHeight ?? 5.5,
      width: widthInfo.width,
      offsetRatio: widthInfo.offsetRatio,
      _widthCapped: widthInfo.capped,
      _capWidth: widthInfo.capWidth,
      dividerMode: 'none',
      mechStyle: style,
      barWidthRatio: MECH_DEFAULTS.BAR_WIDTH_RATIO,
      barHeightRatio: MECH_DEFAULTS.BAR_HEIGHT_RATIO,
      barcodeFacadeWidth: MECH_DEFAULTS.BARCODE_FACADE_WIDTH,
      barcodeLouverWidth: MECH_DEFAULTS.BARCODE_LOUVER_WIDTH,
      barcodeSpanRatio:
        style === 'bar' ? MECH_DEFAULTS.BAR_WIDTH_RATIO : MECH_DEFAULTS.BARCODE_SPAN_RATIO,
    };
  }

  return {
    kind: 'occupied',
    floors: defaults?.occupiedFloors ?? 10,
    floorHeight: defaults?.occupiedFloorHeight ?? 3.8,
    width: widthInfo.width,
    offsetRatio: widthInfo.offsetRatio,
    _widthCapped: widthInfo.capped,
    _capWidth: widthInfo.capWidth,
    dividerMode: 'none',
  };
}

export function computeRecommendedEquilateralFloors(topZone, bulkheadHeight = 6) {
  const maxAbsorb = Math.max(0, Math.round(topZone?.floors ?? 1) - 1);
  if (maxAbsorb <= 0) return 0;
  const baseW = Number(topZone?.topWidth ?? topZone?.width ?? 20);
  const fh = Math.max(1, Number(topZone?.floorHeight || 4.0));
  const hEq = (baseW * Math.sqrt(3)) / 2;
  return clamp(Math.round((hEq - Number(bulkheadHeight || 0)) / fh), 0, maxAbsorb);
}

export function normalizeBulkhead(raw, buildingWidth, roofHeight, topZone = null) {
  const maxWidth = Math.max(LIMITS.MIN_BULKHEAD_WIDTH, roundTo(buildingWidth - 2, 1));
  const minWidth = Math.min(LIMITS.MIN_BULKHEAD_WIDTH, maxWidth);
  const defaultWidth = roundTo(clamp(buildingWidth * 0.38, minWidth, maxWidth), 1);

  const heightScale = clamp((roofHeight - 50) / 950, 0, 1);
  const defaultHeight = roundTo(4.5 + heightScale * 13.5, 1);

  const width = roundTo(clamp(Number(raw?.width ?? defaultWidth), minWidth, maxWidth), 1);
  const height = roundTo(
    clamp(
      Number(raw?.height ?? defaultHeight),
      LIMITS.MIN_BULKHEAD_HEIGHT,
      LIMITS.MAX_BULKHEAD_HEIGHT
    ),
    1
  );
  const offsetRatio = roundTo(clamp(Number(raw?.offsetRatio ?? 0.5), 0.05, 0.95), 2);
  const taperLeftDeg = Number.isFinite(Number(raw?.taperLeftDeg))
    ? roundTo(clamp(Number(raw.taperLeftDeg), LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1)
    : 0;
  const taperRightDeg = Number.isFinite(Number(raw?.taperRightDeg))
    ? roundTo(clamp(Number(raw.taperRightDeg), LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1)
    : 0;
  const integrateEquilateral = Boolean(raw?.integrateEquilateral);
  const apexTriangle = integrateEquilateral ? false : Boolean(raw?.apexTriangle);
  const maxAbsorb = Math.max(0, Math.round(topZone?.floors ?? 1) - 1);
  let integratedFloors = 0;
  if (integrateEquilateral && maxAbsorb > 0) {
    if (
      raw?.integratedFloors !== undefined &&
      raw?.integratedFloors !== null &&
      raw.integratedFloors !== '' &&
      Number.isFinite(Number(raw.integratedFloors))
    ) {
      integratedFloors = clamp(Math.round(Number(raw.integratedFloors)), 0, maxAbsorb);
    } else {
      const hEq = (buildingWidth * Math.sqrt(3)) / 2;
      integratedFloors = clamp(
        Math.round((hEq - height) / (topZone?.floorHeight || 4.0)),
        0,
        maxAbsorb
      );
    }
  }

  return {
    width,
    height,
    offsetRatio,
    taperLeftDeg,
    taperRightDeg,
    apexTriangle,
    integrateEquilateral,
    integratedFloors,
  };
}

export function createDefaultZonesForTarget({
  targetHeight = 140,
  floorHeight = 4.0,
  lobbyHeight = 8.0,
} = {}) {
  const fh = roundTo(
    clamp(floorHeight, LIMITS.DEFAULT_MIN_FLOOR_HEIGHT, LIMITS.DEFAULT_MAX_FLOOR_HEIGHT),
    1
  );
  const lh = roundTo(clamp(lobbyHeight, fh + 1.0, 16.0), 1);
  const clampedTarget = clamp(
    targetHeight,
    LIMITS.MIN_BUILDING_HEIGHT,
    LIMITS.MAX_BUILDING_HEIGHT
  );
  const upperFloors = Math.max(
    1,
    Math.min(LIMITS.MAX_ZONE_FLOORS, Math.round((clampedTarget - lh) / fh))
  );

  return [
    { id: 'zone-1', label: 'Lobby', kind: 'lobby', floors: 1, floorHeight: lh },
    { id: 'zone-2', label: 'Zone A', kind: 'occupied', floors: upperFloors, floorHeight: fh },
  ];
}

export function normalizeBuilding(raw, fallbackId = 'bldg-1') {
  const width = roundTo(clamp(Number(raw.width ?? 42), LIMITS.MIN_WIDTH, LIMITS.MAX_WIDTH), 1);
  const x = roundTo(clamp(Number(raw.x ?? 100), LIMITS.MIN_X, LIMITS.MAX_X), 1);

  const rawZones =
    Array.isArray(raw.zones) && raw.zones.length > 0
      ? raw.zones
      : createDefaultZonesForTarget({
          targetHeight: Number(raw.height ?? 140),
          floorHeight: Number(raw.floorHeight ?? 4.0),
          lobbyHeight: Number(raw.lobbyHeight ?? 8.0),
        });

  const seenZoneIds = new Set();
  const zones = [];
  let runningHeight = 0;

  for (let idx = 0; idx < rawZones.length; idx++) {
    const nz = normalizeZone(rawZones[idx], idx);
    let uid = nz.id;
    let suffix = 2;
    while (seenZoneIds.has(uid)) {
      uid = `${nz.id}-${suffix++}`;
    }
    seenZoneIds.add(uid);

    // Enforce 1 km (1000 m) structural roof ceiling across all zones
    const remainingBudget = Math.max(0, LIMITS.MAX_BUILDING_HEIGHT - runningHeight);
    let clampedFloors = nz.floors;
    let clampedFloorHeight = nz.floorHeight;
    if (clampedFloors * clampedFloorHeight > remainingBudget + 1e-6) {
      if (zones.length === 0) {
        clampedFloors = Math.max(1, Math.floor(LIMITS.MAX_BUILDING_HEIGHT / clampedFloorHeight));
      } else {
        const fitFloors = Math.floor(remainingBudget / clampedFloorHeight);
        if (fitFloors >= 1) {
          clampedFloors = fitFloors;
        } else {
          clampedFloors = 1;
          clampedFloorHeight = roundTo(
            Math.max(LIMITS.MIN_ZONE_FLOOR_HEIGHT, remainingBudget),
            1
          );
          if (runningHeight + clampedFloorHeight > LIMITS.MAX_BUILDING_HEIGHT) {
            continue;
          }
        }
      }
    }

    const minZoneW = Math.min(LIMITS.MIN_ZONE_WIDTH, width);
    const resolvedZoneWidth =
      nz.width === null ? width : roundTo(clamp(nz.width, minZoneW, width), 1);

    const finalZone = {
      ...nz,
      id: uid,
      floors: clampedFloors,
      floorHeight: clampedFloorHeight,
      width: resolvedZoneWidth,
    };
    zones.push(finalZone);
    runningHeight = roundTo(runningHeight + finalZone.floors * finalZone.floorHeight, 2);
  }

  if (zones.length === 0) {
    const fallbackZone = normalizeZone(rawZones[0], 0);
    zones.push({
      ...fallbackZone,
      width: fallbackZone.width === null ? width : roundTo(clamp(fallbackZone.width, Math.min(LIMITS.MIN_ZONE_WIDTH, width), width), 1),
    });
  }

  const rawTaperGroups = Array.isArray(raw.taperGroups) ? raw.taperGroups : [];
  const seenGroupIds = new Set();
  const taperGroups = [];
  for (let gi = 0; gi < rawTaperGroups.length; gi++) {
    const ntg = normalizeTaperGroup(rawTaperGroups[gi], gi);
    let gid = ntg.id;
    let suffix = 2;
    while (seenGroupIds.has(gid)) {
      gid = `${ntg.id}-${suffix++}`;
    }
    seenGroupIds.add(gid);
    taperGroups.push({ ...ntg, id: gid });
  }
  const validGroupIds = new Set(taperGroups.map((g) => g.id));
  const cleanedZones = zones.map((z) =>
    z.taperGroupId && !validGroupIds.has(z.taperGroupId) ? { ...z, taperGroupId: null } : z
  );

  const pre = computeBuildingFloors(cleanedZones, raw.floors, { x, width }, null, taperGroups);
  const preTopZone = cleanedZones[cleanedZones.length - 1];
  const preTopZm = pre.zoneMetrics.length > 0 ? pre.zoneMetrics[pre.zoneMetrics.length - 1] : null;
  const topZoneWidth =
    preTopZm && preTopZm.topWidth > 0
      ? preTopZm.topWidth
      : preTopZm && preTopZm.width > 0
        ? preTopZm.width
        : width;
  const bulkhead = normalizeBulkhead(raw.bulkhead, topZoneWidth, pre.roofHeight, preTopZone);
  const computed = bulkhead.integrateEquilateral
    ? computeBuildingFloors(cleanedZones, raw.floors, { x, width }, bulkhead, taperGroups)
    : pre;
  const { floors, zoneMetrics, roofHeight } = computed;

  const toneId = DAYTIME_TONES.some((t) => t.id === raw.tone)
    ? raw.tone
    : isCustomHexTone(raw.tone)
      ? clampArchitecturalColor(raw.tone).hex
      : DAYTIME_TONES[0].id;

  const firstLobby = zoneMetrics.find((z) => z.kind === 'lobby');
  const firstOccupied =
    cleanedZones.find((z) => z.kind === 'occupied') || cleanedZones[cleanedZones.length - 1];
  const layer = normalizeLayer(raw.layer);

  return {
    id: String(raw.id || fallbackId),
    name: String(raw.name || '100 Sansome Street').trim() || '100 Sansome Street',
    x,
    width,
    layer,
    tone: toneId,
    showZoneDividers: Boolean(raw.showZoneDividers ?? false),
    siteWidthLocked: raw.siteWidthLocked !== false,
    userEdited: Boolean(raw.userEdited ?? false),
    hasCustomName: Boolean(raw.hasCustomName ?? false),
    hidden: Boolean(raw.hidden ?? false),
    locked: Boolean(raw.locked ?? false),
    taperGroups,
    zones: cleanedZones,
    zoneMetrics,
    bulkhead,
    floors,
    height: roofHeight,
    totalHeight: roundTo(roofHeight + bulkhead.height, 2),
    lobbyHeight: firstLobby ? firstLobby.height : 0,
    floorHeight: firstOccupied ? firstOccupied.floorHeight : 4.0,
    hasMechanical: cleanedZones.some((z) => z.kind === 'mechanical'),
  };
}

/**
 * Shared random-generator configuration normalizer used by generator, storage, and UI panels.
 */
export function normalizeRandomConfig(raw = {}, fallbackSeed = '') {
  const rawCount = raw?.count;
  const count = Math.round(
    clamp(
      rawCount !== undefined && rawCount !== '' && Number.isFinite(Number(rawCount))
        ? Number(rawCount)
        : RANDOM_DEFAULTS.COUNT,
      LIMITS.MIN_RANDOM_COUNT,
      LIMITS.MAX_RANDOM_COUNT
    )
  );
  const rawMin = raw?.minHeight;
  const minHeight = clamp(
    rawMin !== undefined && rawMin !== '' && Number.isFinite(Number(rawMin))
      ? Number(rawMin)
      : RANDOM_DEFAULTS.MIN_HEIGHT,
    LIMITS.MIN_BUILDING_HEIGHT,
    LIMITS.MAX_BUILDING_HEIGHT
  );
  const rawMax = raw?.maxHeight;
  const maxHeight = clamp(
    rawMax !== undefined && rawMax !== '' && Number.isFinite(Number(rawMax))
      ? Number(rawMax)
      : RANDOM_DEFAULTS.MAX_HEIGHT,
    minHeight,
    LIMITS.MAX_BUILDING_HEIGHT
  );
  const distribution = HEIGHT_DISTRIBUTIONS.includes(raw?.distribution)
    ? raw.distribution
    : RANDOM_DEFAULTS.DISTRIBUTION;
  const rawMean = raw?.mean;
  const mean =
    rawMean !== undefined && rawMean !== '' && Number.isFinite(Number(rawMean))
      ? clamp(Number(rawMean), minHeight, maxHeight)
      : clamp(RANDOM_DEFAULTS.MEAN_HEIGHT, minHeight, maxHeight);
  const rawStd = raw?.stdDev;
  const stdDev =
    rawStd !== undefined && rawStd !== '' && Number.isFinite(Number(rawStd))
      ? Math.max(5, Number(rawStd))
      : RANDOM_DEFAULTS.STD_DEV;
  const includeBackgroundLayer =
    typeof raw?.includeBackgroundLayer === 'boolean'
      ? raw.includeBackgroundLayer
      : RANDOM_DEFAULTS.INCLUDE_BACKGROUND_LAYER;
  const seed = String(raw?.seed ?? fallbackSeed).trim() || fallbackSeed;

  return {
    count,
    minHeight,
    maxHeight,
    distribution,
    mean,
    stdDev,
    includeBackgroundLayer,
    seed,
  };
}
