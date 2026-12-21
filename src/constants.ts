// Centralized application constants, geometric limits, camera limits, and randomization defaults.

export const APP_VERSION = '0.9.0';

export const ZONE_KINDS = Object.freeze(['lobby', 'occupied', 'mechanical'] as const);
export const ZONE_DIVIDER_MODES = Object.freeze(['none', 'top', 'bottom', 'both'] as const);
export const ZONE_POSITION_MODES = Object.freeze(['align', 'offset', 'both'] as const);
export const FACADE_SCREENS = Object.freeze(['opening', 'louvres', 'double-louvres'] as const);
export const MECH_STYLES = Object.freeze(['louver', 'barcode', 'bar'] as const);
export const BULKHEAD_ALIGNMENT = Object.freeze({ left: 0.08, center: 0.5, right: 0.92 });
export const BUILDING_LAYERS = Object.freeze(['background', 'foreground'] as const);
export const HEIGHT_DISTRIBUTIONS = Object.freeze(['normal', 'uniform', 'skyline'] as const);

export const LIMITS = Object.freeze({
  MAX_BUILDINGS_PER_SAVE: 100,
  MAX_LAYERS: 10,
  MIN_BUILDING_HEIGHT: 50,
  MAX_BUILDING_HEIGHT: 1000, // 1 km ceiling
  MIN_WIDTH: 16,
  MIN_ZONE_WIDTH: 8,
  MAX_WIDTH: 200,
  DEFAULT_MIN_FLOOR_HEIGHT: 3.5,
  DEFAULT_MAX_FLOOR_HEIGHT: 4.5,
  MIN_ZONE_FLOOR_HEIGHT: 2.8,
  MAX_ZONE_FLOOR_HEIGHT: 16.0,
  MAX_MECH_FLOOR_HEIGHT: 50.0,
  MIN_ZONE_FLOORS: 1,
  MAX_ZONE_FLOORS: 280,
  MIN_BULKHEAD_HEIGHT: 3.5,
  MAX_BULKHEAD_HEIGHT: 24.0,
  MIN_BULKHEAD_WIDTH: 5.0,
  MIN_TAPER_DEG: -25,
  MAX_TAPER_DEG: 45,
  MIN_ZONE_TOP_WIDTH: 4,
  MIN_BEARING_OVERLAP: 8,
  MIN_BAR_WIDTH_RATIO: 0.2,
  MAX_BAR_WIDTH_RATIO: 1.0,
  MIN_BAR_HEIGHT_RATIO: 0.25,
  MAX_BAR_HEIGHT_RATIO: 1.0,
  MIN_BARCODE_FACADE_W: 0.5,
  MAX_BARCODE_FACADE_W: 12.0,
  MIN_BARCODE_LOUVER_W: 0.5,
  MAX_BARCODE_LOUVER_W: 12.0,
  MIN_BARCODE_SPAN_RATIO: 0.2,
  MAX_BARCODE_SPAN_RATIO: 1.0,
  MIN_RANDOM_COUNT: 1,
  MAX_RANDOM_COUNT: 100,
  MIN_X: -2000,
  MAX_X: 12000,
});

export const INTERNAL_BUILDING_LAYERS = Object.freeze(
  Array.from({ length: LIMITS.MAX_LAYERS }, (_, index) => `layer-${index}`)
);

export const RANDOM_DEFAULTS = Object.freeze({
  COUNT: 13,
  MIN_HEIGHT: 50,
  MAX_HEIGHT: 400,
  DISTRIBUTION: 'normal',
  MEAN_HEIGHT: 195,
  STD_DEV: 85,
  INCLUDE_BACKGROUND_LAYER: true,
  MIN_SEED: 100_000_000,
  MAX_SEED: 2_147_483_647,
});

export const CAMERA_LIMITS = Object.freeze({
  MIN_ZOOM: 1.0,
  DEFAULT_ZOOM: 1.0,
  MAX_ZOOM: 2.0,
  DEFAULT_GROUND_MARGIN_PX: 78,
  RULER_WIDTH_PX: 58,
  MIN_BELOW_GROUND_PX: 120,
  BELOW_GROUND_SLACK_PX: 42,
  MAX_OFFSET_Y: 1250,
  MIN_OFFSET_X: -1500,
  MAX_OFFSET_X: 12000,
});
