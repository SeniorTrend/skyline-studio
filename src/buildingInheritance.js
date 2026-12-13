// @ts-check
// A new zone may inherit values. Normalizing a saved zone never consults these rules.
/** @import * as Domain from './types/domain.js' */
import { LIMITS, MECH_STYLES, ZONE_DIVIDER_MODES } from './constants.js';
import { clamp, roundTo } from './math.js';
import { MECH_DEFAULTS } from './buildingDefaults.js';

/**
 * @param {Domain.ZoneTemplate | null | undefined} zone
 * @returns {Domain.ZoneTemplate | null}
 */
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
    dividerMode: zone.dividerMode && ZONE_DIVIDER_MODES.includes(zone.dividerMode) ? zone.dividerMode : 'none',
    mechStyle: zone.mechStyle && MECH_STYLES.includes(zone.mechStyle) ? zone.mechStyle : MECH_DEFAULTS.STYLE,
    barWidthRatio: sharedSpan,
    barHeightRatio: zone.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO,
    barcodeFacadeWidth: zone.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH,
    barcodeLouverWidth: zone.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH,
    barcodeSpanRatio: sharedSpan,
  };
}

/**
 * @param {Domain.Zone | null} zoneBelow
 * @param {Domain.ZoneGeometry | null} geometryBelow
 * @param {number} siteWidth
 * @param {number} bx
 * @param {number} minW
 */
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
 * @param {{building?: Domain.Building | null, lastCreatedZone?: Partial<Domain.Footprint> | null, inheritSetbacks?: boolean, allowOverhangs?: boolean}} [options]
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

/**
 * @param {Domain.Building | null} building
 * @param {Domain.AddedKind} kind
 * @param {Domain.ZoneTemplate | null | undefined} source
 * @param {Domain.ZoneTemplate | null} local
 * @param {boolean} enabled
 * @returns {Partial<Domain.ZoneProfile> | null | undefined}
 */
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
 * @param {Domain.InheritanceOptions} [options]
 * @returns {Domain.ZoneInput & { _widthCapped: boolean, _capWidth: number | null }}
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
  const remembered = building && lastZoneByBuilding?.[building.key]?.[kind];
  const local = remembered ?? extractZoneTemplate(previous);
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
