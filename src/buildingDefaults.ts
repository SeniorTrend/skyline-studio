// Defaults shared by normalization, inheritance and generation.
import type { FloorSettings, Zone } from './types/domain.js';
import { LIMITS } from './constants.js';
import { clamp, roundTo } from './math.js';

export const MECH_DEFAULTS = Object.freeze({
  STYLE: 'barcode',
  BAR_WIDTH_RATIO: 0.58,
  BAR_HEIGHT_RATIO: 0.68,
  BARCODE_FACADE_WIDTH: 3.0,
  BARCODE_LOUVER_WIDTH: 2.0,
  BARCODE_SPAN_RATIO: 1.0,
});

// Generation and bulkhead sizing use the same structural height range.
export function buildingHeightRatio(height: number) {
  const { MIN_BUILDING_HEIGHT, MAX_BUILDING_HEIGHT } = LIMITS;
  return clamp((height - MIN_BUILDING_HEIGHT) / (MAX_BUILDING_HEIGHT - MIN_BUILDING_HEIGHT), 0, 1);
}

type DefaultZone = FloorSettings & Pick<Zone, 'key' | 'label'> & { kind: 'lobby' | 'occupied' };

export function createDefaultZonesForTarget({
  targetHeight = 140,
  floorHeight = 4.0,
  lobbyHeight = 8.0,
} = {}): DefaultZone[] {
  const fh = roundTo(
    clamp(floorHeight, LIMITS.DEFAULT_MIN_FLOOR_HEIGHT, LIMITS.DEFAULT_MAX_FLOOR_HEIGHT),
    1
  );
  const lh = roundTo(clamp(lobbyHeight, fh + 1.0, LIMITS.MAX_ZONE_FLOOR_HEIGHT), 1);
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
