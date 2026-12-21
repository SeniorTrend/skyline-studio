import type {
  BuildingGeneral, Bulkhead, BulkheadInput, FloorSettings, Footprint,
  ResolvedStructure, StructureInput, TaperGroup, TaperInput,
} from '../types/domain.js';
import { LIMITS } from '../constants.js';
import { clamp, hasNumericInput, roundTo } from '../math.js';
import { computeBuildingFloors } from '../buildingGeometry.js';
import { buildingHeightRatio, createDefaultZonesForTarget } from '../buildingDefaults.js';
import { normalizeTaperAngle, normalizeZoneStack } from './zones.js';

export function normalizeTaperGroup(raw: TaperInput, index = 0): TaperGroup {
  const mode = raw?.mode === 'targetTopWidth' ? 'targetTopWidth' : 'angle';
  const symmetric = raw?.symmetric !== false;
  const taperLeftDeg = normalizeTaperAngle(raw?.taperLeftDeg, 1);
  const taperRightDeg = symmetric ? taperLeftDeg : normalizeTaperAngle(raw?.taperRightDeg, 1);
  const rawTargetTop = raw?.targetTopWidth;
  const targetTopWidth =
    hasNumericInput(rawTargetTop)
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

export function computeRecommendedEquilateralFloors(
  topZone: FloorSettings & Partial<Footprint> & { topWidth?: number }, bulkheadHeight = 6
) {
  const maxAbsorb = Math.max(0, Math.round(topZone?.floors ?? 1) - 1);
  if (maxAbsorb <= 0) return 0;
  const baseW = Number(topZone?.topWidth ?? topZone?.width ?? 20);
  const fh = Math.max(1, Number(topZone?.floorHeight || 4.0));
  const hEq = (baseW * Math.sqrt(3)) / 2;
  return clamp(Math.round((hEq - Number(bulkheadHeight || 0)) / fh), 0, maxAbsorb);
}

export function normalizeBulkhead(
  raw: BulkheadInput | undefined, buildingWidth: number, roofHeight: number, topZone: FloorSettings | null = null
): Bulkhead {
  const maxWidth = Math.max(LIMITS.MIN_BULKHEAD_WIDTH, roundTo(buildingWidth - 2, 1));
  const minWidth = Math.min(LIMITS.MIN_BULKHEAD_WIDTH, maxWidth);
  const defaultWidth = roundTo(clamp(buildingWidth * 0.38, minWidth, maxWidth), 1);

  const heightScale = buildingHeightRatio(roofHeight);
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
  const taperLeftDeg = normalizeTaperAngle(raw?.taperLeftDeg);
  const taperRightDeg = normalizeTaperAngle(raw?.taperRightDeg);
  const integrateEquilateral = Boolean(raw?.integrateEquilateral);
  const apexTriangle = integrateEquilateral ? false : Boolean(raw?.apexTriangle);
  const maxAbsorb = Math.max(0, Math.round(topZone?.floors ?? 1) - 1);
  let integratedFloors = 0;
  if (integrateEquilateral && maxAbsorb > 0) {
    const requestedFloors = raw?.integratedFloors;
    if (hasNumericInput(requestedFloors)) {
      integratedFloors = clamp(Math.round(Number(requestedFloors)), 0, maxAbsorb);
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
    ...(raw?.parapet === true && !integrateEquilateral && !apexTriangle ? { parapet: true } : {}),
  };
}

function normalizeTaperGroups(rawTaperGroups: readonly TaperInput[]): TaperGroup[] {
  const seenGroupKeys = new Set<string>();
  const taperGroups: TaperGroup[] = [];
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
  return taperGroups;
}

/**
 * Resolve the roof against the last zone's actual span. Only an integrated
 * crown needs a second pass through the floors.
 */
export function resolveStructure(
  raw: StructureInput, { x, width }: Pick<BuildingGeneral, 'x' | 'width'>
): ResolvedStructure {
  const rawZones =
    Array.isArray(raw.zones) && raw.zones.length > 0
      ? raw.zones
      : createDefaultZonesForTarget({
          targetHeight: raw.height ?? undefined,
          floorHeight: raw.floorHeight ?? undefined,
          lobbyHeight: raw.lobbyHeight ?? undefined,
        });

  const zones = normalizeZoneStack(rawZones, width);
  const taperGroups = normalizeTaperGroups(Array.isArray(raw.taperGroups) ? raw.taperGroups : []);
  const validGroupKeys = new Set(taperGroups.map((g) => g.key));
  const cleanedZones = zones.map((z) =>
    z.taperGroupKey && !validGroupKeys.has(z.taperGroupKey) ? { ...z, taperGroupKey: null } : z
  );

  const pre = computeBuildingFloors(cleanedZones, raw.floors, { x, width }, null, taperGroups);
  const preTopZone = cleanedZones[cleanedZones.length - 1];
  const initialTopGeometry = pre.zoneGeometries.at(-1);
  const baseWidth = initialTopGeometry && initialTopGeometry.width > 0 ? initialTopGeometry.width : width;
  const topZoneWidth = initialTopGeometry && initialTopGeometry.topWidth > 0 ? initialTopGeometry.topWidth : baseWidth;
  const bulkhead = normalizeBulkhead(raw.bulkhead, topZoneWidth, pre.roofHeight, preTopZone);
  const computed = bulkhead.integrateEquilateral
    ? computeBuildingFloors(cleanedZones, raw.floors, { x, width }, bulkhead, taperGroups)
    : pre;
  const { floors, zoneGeometries, roofHeight } = computed;

  const firstLobby = zoneGeometries.find((z) => z.kind === 'lobby');
  const firstOccupied =
    cleanedZones.find((z) => z.kind === 'occupied') || cleanedZones[cleanedZones.length - 1];

  return {
    showZoneDividers: Boolean(raw.showZoneDividers),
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
