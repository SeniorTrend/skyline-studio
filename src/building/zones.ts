import type { FloorSettings, Footprint, MechanicalAppearance, Zone, ZoneInput, ZoneKind, ZoneProfile } from '../types/domain.js';
import { FACADE_SCREENS, LIMITS, MECH_STYLES, ZONE_DIVIDER_MODES, ZONE_KINDS } from '../constants.js';
import { clamp, hasNumericInput, normalizeZoneOffset, roundTo } from '../math.js';
import { MECH_DEFAULTS } from '../buildingDefaults.js';

export function getNextOccupiedZoneLabel(zones: readonly Zone[]) {
  const occupiedCount = zones.filter((z) => z.kind === 'occupied').length;
  const letter = String.fromCharCode(65 + (occupiedCount % 26));
  return `Zone ${letter}`;
}

export function getNextMechanicalZoneLabel(zones: readonly Zone[]) {
  const mechCount = zones.filter((z) => z.kind === 'mechanical').length;
  return mechCount === 0 ? 'Mechanical' : `Mechanical ${mechCount + 1}`;
}

function normalizeMechanicalAppearance(raw: ZoneInput): MechanicalAppearance {
  const mechStyle = raw.mechStyle && MECH_STYLES.includes(raw.mechStyle) ? raw.mechStyle : MECH_DEFAULTS.STYLE;
  const rawBarW = raw.barWidthRatio;
  const rawSpanW = raw.barcodeSpanRatio;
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
      Number(raw.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO),
      LIMITS.MIN_BAR_HEIGHT_RATIO,
      LIMITS.MAX_BAR_HEIGHT_RATIO
    ),
    2
  );
  const barcodeFacadeWidth = roundTo(
    clamp(
      Number(raw.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH),
      LIMITS.MIN_BARCODE_FACADE_W,
      LIMITS.MAX_BARCODE_FACADE_W
    ),
    1
  );
  const barcodeLouverWidth = roundTo(
    clamp(
      Number(raw.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH),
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

  return { mechStyle, barWidthRatio, barHeightRatio, barcodeFacadeWidth, barcodeLouverWidth, barcodeSpanRatio };
}

export function isZoneKind(value: string): value is ZoneKind {
  return ZONE_KINDS.some(kind => kind === value);
}

/**
 * Saved zones and crowns default to vertical edges. Taper Sets start at one degree.
 */
export function normalizeTaperAngle(value: unknown, fallback = 0) {
  if (!hasNumericInput(value)) return fallback;
  return roundTo(clamp(Number(value), LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1);
}

function normalizeFloorSettings(raw: ZoneInput, kind: ZoneKind): FloorSettings {
  const defaultHeight = { lobby: 7.5, mechanical: 6, occupied: 4 }[kind];
  const defaultCount = kind === 'occupied' ? 12 : 1;
  const maxHeight = kind === 'mechanical' ? LIMITS.MAX_MECH_FLOOR_HEIGHT : LIMITS.MAX_ZONE_FLOOR_HEIGHT;
  const floors = hasNumericInput(raw.floors) ? Number(raw.floors) : defaultCount;
  const height = hasNumericInput(raw.floorHeight) ? Number(raw.floorHeight) : defaultHeight;
  return {
    floors: Math.round(clamp(floors, LIMITS.MIN_ZONE_FLOORS, LIMITS.MAX_ZONE_FLOORS)),
    floorHeight: roundTo(clamp(height, LIMITS.MIN_ZONE_FLOOR_HEIGHT, maxHeight), 1),
  };
}

function normalizeZoneProfile(raw: ZoneInput): Footprint & ZoneProfile {
  const width = hasNumericInput(raw.width)
    ? roundTo(clamp(Number(raw.width), LIMITS.MIN_ZONE_WIDTH, LIMITS.MAX_WIDTH), 1)
    : null;
  return {
    width,
    offsetRatio: roundTo(normalizeZoneOffset(raw.offsetRatio), 2),
    taperLeftDeg: normalizeTaperAngle(raw.taperLeftDeg),
    taperRightDeg: normalizeTaperAngle(raw.taperRightDeg),
    taperGroupKey: String(raw.taperGroupKey ?? '').trim() || null,
    followBelow: Boolean(raw.followBelow),
  };
}

export function normalizeZone(source: ZoneInput | null | undefined, index = 0): Zone {
  const raw = source ?? {};
  const rawKind = typeof raw.kind === 'string' ? raw.kind.trim() : '';
  const isKnownKind = isZoneKind(rawKind);
  const kind = isKnownKind ? rawKind : 'occupied';
  const fallbackLabel = { lobby: 'Lobby', mechanical: 'Mechanical', occupied: null }[kind]
    ?? `Zone ${String.fromCharCode(65 + (index % 26))}`;
  const dividerMode = raw.dividerMode && ZONE_DIVIDER_MODES.includes(raw.dividerMode) ? raw.dividerMode : 'none';

  return {
    key: String(raw.key || `zone-${index + 1}`),
    label: String(raw.label || fallbackLabel).trim() || fallbackLabel,
    kind,
    ...normalizeFloorSettings(raw, kind),
    ...normalizeZoneProfile(raw),
    dividerMode,
    // Preserve the inactive style when changing a mechanical band to occupied and back.
    ...normalizeMechanicalAppearance(raw),
    ...(raw.facadeScreen && FACADE_SCREENS.includes(raw.facadeScreen) ? { facadeScreen: raw.facadeScreen } : {}),
    ...(rawKind && !isKnownKind ? { unknownKind: rawKind } : {}),
  };
}

/**
 * Adding a zone has different occupied defaults from reading a partial save.
 * Fit only the new zone so existing storeys are never displaced by the height cap.
 */
export function createZoneForStack(zones: readonly Zone[], key: string, spec: ZoneInput): Zone | null {
  const kind = ZONE_KINDS.find(value => value === spec.kind) ?? 'occupied';
  const input = { ...spec, key, kind };
  if (kind === 'occupied') {
    input.label ||= getNextOccupiedZoneLabel(zones);
    input.floors ??= 8;
    input.floorHeight ??= 4.2;
  } else if (kind === 'mechanical') {
    input.label ||= getNextMechanicalZoneLabel(zones);
  }
  const height = zones.reduce((sum, zone) => sum + zone.floors * zone.floorHeight, 0);
  return fitZoneToHeightBudget(normalizeZone(input, zones.length), height);
}

// Normalization rounds floor heights to tenths of a metre. Compare and divide in
// those exact units so 1000 - 990.1 can hold all three 3.3 m floors.
export function fitZoneToHeightBudget(
  zone: Zone, otherHeight: number, preserve: 'floorHeight' | 'floors' = 'floorHeight'
): Zone | null {
  const available = Math.round((LIMITS.MAX_BUILDING_HEIGHT - otherHeight) * 10);
  const minimum = Math.round(LIMITS.MIN_ZONE_FLOOR_HEIGHT * 10);
  if (available < minimum) return null;

  const height = Math.round(zone.floorHeight * 10);
  if (zone.floors * height <= available) return zone;
  if (preserve === 'floors' && zone.floors * minimum <= available) {
    return { ...zone, floorHeight: Math.floor(available / zone.floors) / 10 };
  }
  const floors = Math.floor(available / height);
  if (floors >= LIMITS.MIN_ZONE_FLOORS) return { ...zone, floors };
  return { ...zone, floors: LIMITS.MIN_ZONE_FLOORS, floorHeight: available / 10 };
}

export function normalizeZoneStack(rawZones: readonly ZoneInput[], width: number): Zone[] {
  const seenZoneKeys = new Set<string>();
  const zones: Zone[] = [];
  let runningHeight = 0;

  for (let index = 0; index < rawZones.length; index++) {
    const normalizedZone = normalizeZone(rawZones[index], index);
    let zoneKey = normalizedZone.key;
    let suffix = 2;
    while (seenZoneKeys.has(zoneKey)) {
      zoneKey = `${normalizedZone.key}-${suffix++}`;
    }
    seenZoneKeys.add(zoneKey);

    const fit = fitZoneToHeightBudget(normalizedZone, runningHeight);
    if (!fit) continue;

    const minZoneW = Math.min(LIMITS.MIN_ZONE_WIDTH, width);
    const resolvedZoneWidth =
      normalizedZone.width === null ? width : roundTo(clamp(normalizedZone.width, minZoneW, width), 1);

    const finalZone = {
      ...fit,
      key: zoneKey,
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
