// @ts-check
// Defaults shared by normalization, inheritance and generation.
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
