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
  const rightValid = rawRight != null && rawRight !== '' && Number.isFinite(Number(rawRight));
  const right = rightValid ? roundTo(clamp(Number(rawRight), LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1) : 1;
  const taperRightDeg = symmetric ? taperLeftDeg : right;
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
    key: String(raw?.key || `tg-${index + 1}`),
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
  const defaultFloorHeight = { lobby: 7.5, mechanical: 6, occupied: 4 }[kind];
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
  const fallbackLabel = { lobby: 'Lobby', mechanical: 'Mechanical' }[kind]
    ?? `Zone ${String.fromCharCode(65 + (index % 26))}`;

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
  const taperGroupKey =
    raw?.taperGroupKey !== undefined && raw?.taperGroupKey !== null && String(raw.taperGroupKey).trim()
      ? String(raw.taperGroupKey).trim()
      : null;
  const followBelow = Boolean(raw?.followBelow);

  return {
    key: String(raw?.key || `zone-${index + 1}`),
    label: String(raw?.label || fallbackLabel).trim() || fallbackLabel,
    kind,
    floors,
    floorHeight,
    width,
    offsetRatio,
    taperLeftDeg,
    taperRightDeg,
    taperGroupKey,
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
    width: zone.width ?? null,
    offsetRatio: zone.offsetRatio ?? 0.5,
    taperLeftDeg: zone.taperLeftDeg ?? 0,
    taperRightDeg: zone.taperRightDeg ?? 0,
    taperGroupKey: zone.taperGroupKey ?? null,
    followBelow: Boolean(zone.followBelow),
    dividerMode: ZONE_DIVIDER_MODES.includes(zone.dividerMode) ? zone.dividerMode : 'none',
    mechStyle: MECH_STYLES.includes(zone.mechStyle) ? zone.mechStyle : MECH_DEFAULTS.STYLE,
    barWidthRatio: sharedSpan,
    barHeightRatio: zone.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO,
    barcodeFacadeWidth: zone.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH,
    barcodeLouverWidth: zone.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH,
    barcodeSpanRatio: sharedSpan,
  };
}

function getSupportBounds(zoneBelow, geometryBelow, siteWidth, bx, minW) {
  // Lobby undercut exemption: if zone below is Lobby, cap at structure/site width
  const isBelowLobby = zoneBelow?.kind === 'lobby';
  let capWidth = siteWidth;
  let capLeft = bx;
  let capRight = bx + siteWidth;
  if (zoneBelow && !isBelowLobby) {
    const rawCapW =
      geometryBelow && Number.isFinite(geometryBelow.topWidth)
        ? geometryBelow.topWidth
        : Number(zoneBelow.width ?? siteWidth);
    capWidth = roundTo(clamp(rawCapW, minW, siteWidth), 1);
    if (geometryBelow) {
      capLeft = Number.isFinite(geometryBelow.topLeft) ? geometryBelow.topLeft : geometryBelow.xLeft;
      capRight = Number.isFinite(geometryBelow.topRight) ? geometryBelow.topRight : geometryBelow.xRight;
    } else {
      const bOff = clamp(Number(zoneBelow.offsetRatio ?? 0.5), 0, 1);
      capLeft = bx + Math.max(0, siteWidth - capWidth) * bOff;
      capRight = capLeft + capWidth;
    }
  }
  return { capWidth, capLeft, capRight };
}

/**
 * Pure helper (#36): Resolves width & horizontal alignment for a new zone of ANY kind.
 * 1. Prefer the same kind on this building, then the last created zone, then the zone below.
 * 2. Fit within the support unless the user explicitly allows inherited overhangs.
 *    Lobby exemption: if the zone below is the Lobby, caps at structure/site width instead.
 * 3. Re-applies alignment relative to the zone below, shifting before shrinking to stay inside it.
 */
export function resolveInheritedZoneWidthAndAlign({
  building = null,
  lastCreatedZone = null,
  inheritSetbacks = true,
  allowOverhangs = false,
} = {}) {
  const siteWidth = Number(building?.width || 42);
  const bx = Number(building?.x || 0);
  const zones = Array.isArray(building?.zones) ? building.zones : [];
  const zoneGeometries = Array.isArray(building?.zoneGeometries) ? building.zoneGeometries : [];
  const minW = Math.min(LIMITS.MIN_ZONE_WIDTH, siteWidth);

  const zoneBelow = zones.length > 0 ? zones[zones.length - 1] : null;
  const geometryBelow = zoneGeometries.length > 0 ? zoneGeometries[zoneGeometries.length - 1] : null;

  const { capWidth, capLeft, capRight } = getSupportBounds(zoneBelow, geometryBelow, siteWidth, bx, minW);

  // With inheritance off, start on the support span. The lobby allows the full site.
  const source = inheritSetbacks ? (lastCreatedZone || zoneBelow) : null;
  const rawWidth =
    source && source.width !== undefined && source.width !== null && Number.isFinite(Number(source.width))
      ? Number(source.width)
      : capWidth;
  const rawOffset =
    source && source.offsetRatio !== undefined && source.offsetRatio !== null && Number.isFinite(Number(source.offsetRatio))
      ? clamp(Number(source.offsetRatio), 0, 1)
      : 0.5;

  // Explicit overhangs repeat site-relative placement. The geometry solver
  // still enforces structural bearing and the site boundaries.
  if (allowOverhangs && source) {
    const width = clamp(rawWidth, minW, siteWidth);
    return { width, offsetRatio: rawOffset, capped: false, capWidth };
  }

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

function resolveInheritedTaper(building, kind, source, local, enabled) {
  if (!enabled) return null;
  const below = building?.zoneGeometries?.at(-1) ?? building?.zones?.at(-1);
  if (kind === 'mechanical' && below) {
    // Copy solved angles without extending a Taper Set and changing its target slope.
    const sloped = Boolean(below.taperLeftDeg || below.taperRightDeg);
    return {
      taperLeftDeg: below.taperLeftDeg,
      taperRightDeg: below.taperRightDeg,
      followBelow: local?.followBelow ?? sloped,
    };
  }
  return source;
}

/**
 * Resolves inherited zone properties for a new zone of `kind` ('occupied' | 'mechanical').
 * Priority:
 *  1. Last edited/added zone of this kind on the same building (`lastZoneByBuilding[building.key][kind]`)
 *  2. Most recent existing zone of this kind on the same building
 *  3. Global last edited/added zone of this kind (`lastZoneGlobal[kind]`)
 *  4. General Settings defaults
 * Width & alignment are resolved independently via `resolveInheritedZoneWidthAndAlign` (#36).
 */
export function resolveInheritedZoneSpec({
  building = null,
  kind = 'occupied',
  lastZoneByBuilding = null,
  rememberedZone = null,
  lastZoneGlobal = null,
  lastCreatedZone = null,
  defaults = null,
} = {}) {
  const previous = rememberedZone ?? building?.zones?.findLast(zone => zone.kind === kind);
  const local = lastZoneByBuilding?.[building?.key]?.[kind] ?? extractZoneTemplate(previous);
  const source = local ?? lastZoneGlobal?.[kind];
  const template = defaults?.inheritLastZone === false ? null : source;
  const taper = resolveInheritedTaper(building, kind, source, local, defaults?.inheritTapering !== false);
  const group = building?.taperGroups?.find(item => item.key === taper?.taperGroupKey && item.key === local?.taperGroupKey);
  const widthInfo = building
    ? resolveInheritedZoneWidthAndAlign({
        building,
        lastCreatedZone: local?.width != null ? local : lastCreatedZone,
        inheritSetbacks: defaults?.inheritSetbacks !== false,
        allowOverhangs: defaults?.allowInheritedOverhangs === true && local?.width != null,
      })
    : { width: null, offsetRatio: 0.5, capped: false, capWidth: null };
  const geometry = {
    width: widthInfo.width,
    offsetRatio: widthInfo.offsetRatio,
    _widthCapped: widthInfo.capped,
    _capWidth: widthInfo.capWidth,
    taperLeftDeg: taper?.taperLeftDeg ?? 0,
    taperRightDeg: taper?.taperRightDeg ?? 0,
    taperGroupKey: taper && group ? group.key : null,
    followBelow: Boolean(taper?.followBelow),
  };

  if (template) {
    const sharedW =
      template.barWidthRatio ??
      template.barcodeSpanRatio ??
      (kind === 'mechanical' ? MECH_DEFAULTS.BAR_WIDTH_RATIO : MECH_DEFAULTS.BARCODE_SPAN_RATIO);
    return {
      kind,
      floors: template.floors,
      floorHeight: template.floorHeight,
      ...geometry,
      dividerMode: template.dividerMode ?? 'none',
      mechStyle: template.mechStyle ?? defaults?.mechStyle ?? MECH_DEFAULTS.STYLE,
      barWidthRatio: sharedW,
      barHeightRatio: template.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO,
      barcodeFacadeWidth: template.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH,
      barcodeLouverWidth: template.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH,
      barcodeSpanRatio: sharedW,
    };
  }

  if (kind === 'mechanical') {
    const style = defaults?.mechStyle ?? MECH_DEFAULTS.STYLE;
    return {
      kind: 'mechanical',
      floors: defaults?.mechFloors ?? 1,
      floorHeight: defaults?.mechFloorHeight ?? 5.5,
      ...geometry,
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
    ...geometry,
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
    { key: 'zone-1', label: 'Lobby', kind: 'lobby', floors: 1, floorHeight: lh },
    { key: 'zone-2', label: 'Zone A', kind: 'occupied', floors: upperFloors, floorHeight: fh },
  ];
}

function fitZoneToHeightBudget(normalizedZone, runningHeight, isFirstZone) {
  // Enforce 1 km (1000 m) structural roof ceiling across all zones
  const remainingBudget = Math.max(0, LIMITS.MAX_BUILDING_HEIGHT - runningHeight);
  let clampedFloors = normalizedZone.floors;
  let clampedFloorHeight = normalizedZone.floorHeight;
  if (clampedFloors * clampedFloorHeight > remainingBudget + 1e-6) {
    if (isFirstZone) {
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
          return null;
        }
      }
    }
  }
  return { clampedFloors, clampedFloorHeight };
}

function normalizeZoneStack(rawZones, width) {
  const seenZoneKeys = new Set();
  const zones = [];
  let runningHeight = 0;

  for (let idx = 0; idx < rawZones.length; idx++) {
    const normalizedZone = normalizeZone(rawZones[idx], idx);
    let zoneKey = normalizedZone.key;
    let suffix = 2;
    while (seenZoneKeys.has(zoneKey)) {
      zoneKey = `${normalizedZone.key}-${suffix++}`;
    }
    seenZoneKeys.add(zoneKey);

    const fit = fitZoneToHeightBudget(normalizedZone, runningHeight, zones.length === 0);
    if (!fit) continue;
    const { clampedFloors, clampedFloorHeight } = fit;

    const minZoneW = Math.min(LIMITS.MIN_ZONE_WIDTH, width);
    const resolvedZoneWidth =
      normalizedZone.width === null ? width : roundTo(clamp(normalizedZone.width, minZoneW, width), 1);

    const finalZone = {
      ...normalizedZone,
      key: zoneKey,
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
  return zones;
}

export function normalizeBuilding(raw, fallbackKey = 'bldg-1') {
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

  const zones = normalizeZoneStack(rawZones, width);

  const rawTaperGroups = Array.isArray(raw.taperGroups) ? raw.taperGroups : [];
  const seenGroupKeys = new Set();
  const taperGroups = [];
  for (let groupIndex = 0; groupIndex < rawTaperGroups.length; groupIndex++) {
    const normalizedGroup = normalizeTaperGroup(rawTaperGroups[groupIndex], groupIndex);
    let groupKey = normalizedGroup.key;
    let suffix = 2;
    while (seenGroupKeys.has(groupKey)) {
      groupKey = `${normalizedGroup.key}-${suffix++}`;
    }
    seenGroupKeys.add(groupKey);
    taperGroups.push({ ...normalizedGroup, key: groupKey });
  }
  const validGroupKeys = new Set(taperGroups.map((g) => g.key));
  const cleanedZones = zones.map((z) =>
    z.taperGroupKey && !validGroupKeys.has(z.taperGroupKey) ? { ...z, taperGroupKey: null } : z
  );

  const pre = computeBuildingFloors(cleanedZones, raw.floors, { x, width }, null, taperGroups);
  const preTopZone = cleanedZones[cleanedZones.length - 1];
  const initialTopGeometry = pre.zoneGeometries.length > 0 ? pre.zoneGeometries[pre.zoneGeometries.length - 1] : null;
  const baseWidth = initialTopGeometry?.width > 0 ? initialTopGeometry.width : width;
  const topZoneWidth = initialTopGeometry?.topWidth > 0 ? initialTopGeometry.topWidth : baseWidth;
  const bulkhead = normalizeBulkhead(raw.bulkhead, topZoneWidth, pre.roofHeight, preTopZone);
  const computed = bulkhead.integrateEquilateral
    ? computeBuildingFloors(cleanedZones, raw.floors, { x, width }, bulkhead, taperGroups)
    : pre;
  const { floors, zoneGeometries, roofHeight } = computed;

  let toneKey = DAYTIME_TONES[0].key;
  if (DAYTIME_TONES.some((t) => t.key === raw.tone)) toneKey = raw.tone;
  else if (isCustomHexTone(raw.tone)) toneKey = clampArchitecturalColor(raw.tone).hex;

  const firstLobby = zoneGeometries.find((z) => z.kind === 'lobby');
  const firstOccupied =
    cleanedZones.find((z) => z.kind === 'occupied') || cleanedZones[cleanedZones.length - 1];
  const layer = normalizeLayer(raw.layer);

  return {
    key: String(raw.key || fallbackKey),
    name: String(raw.name || '100 Sansome Street').trim() || '100 Sansome Street',
    x,
    width,
    layer,
    tone: toneKey,
    showZoneDividers: Boolean(raw.showZoneDividers ?? false),
    siteWidthLocked: raw.siteWidthLocked !== false,
    userEdited: Boolean(raw.userEdited ?? false),
    hasCustomName: Boolean(raw.hasCustomName ?? false),
    hidden: Boolean(raw.hidden ?? false),
    locked: Boolean(raw.locked ?? false),
    taperGroups,
    zones: cleanedZones,
    zoneGeometries,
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
