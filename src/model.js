// Skyline domain model facade — re-exports modular math, schema, geometry, generator, and store.

export {
  BUILDING_LAYERS,
  HEIGHT_DISTRIBUTIONS,
  INTERNAL_BUILDING_LAYERS,
  LIMITS,
  MECH_STYLES,
  RANDOM_DEFAULTS,
  ZONE_DIVIDER_MODES,
  ZONE_KINDS,
  ZONE_POSITION_MODES,
} from './constants.js';
export { DAYTIME_TONES } from './palettes.js';

export {
  clamp,
  roundTo,
  createSeededRng,
  generateRandomSeedString,
  sampleNormal,
  sampleTruncatedNormal,
} from './math.js';

export {
  MECH_DEFAULTS,
  normalizeLayer,
  getLayerOrder,
  getNextOccupiedZoneLabel,
  getNextMechanicalZoneLabel,
  normalizeZone,
  normalizeTaperGroup,
  extractZoneTemplate,
  resolveInheritedZoneWidthAndAlign,
  resolveInheritedZoneSpec,
  computeRecommendedEquilateralFloors,
  normalizeBulkhead,
  createDefaultZonesForTarget,
  normalizeBuilding,
  normalizeRandomConfig,
} from './buildingSchema.js';

export {
  resolveZoneHorizontalEnvelope,
  getZoneSpanAtY,
  getBulkheadRect,
  getTaperGroupResolvedAngle,
  computeBuildingFloors,
  computeBuildingMetrics,
  computeStructureMetrics,
  getBuildingsBounds,
  getOrderedActiveLayers,
  hitTestBuildings,
} from './buildingGeometry.js';

export { generateRandomSkyline } from './skylineGenerator.js';
export { createBuildingStore } from './buildingStore.js';
