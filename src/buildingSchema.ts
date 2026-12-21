import type { Building, BuildingInput, GeneratorConfig, GeneratorInput } from './types/domain.js';
import { HEIGHT_DISTRIBUTIONS, LIMITS, RANDOM_DEFAULTS } from './constants.js';
import { clamp } from './math.js';
import { normalizeGeneral } from './building/general.js';
import { normalizeFacade } from './building/facade.js';
import { resolveStructure } from './building/structure.js';

export { createDefaultZonesForTarget, MECH_DEFAULTS } from './buildingDefaults.js';
export { extractZoneTemplate, resolveInheritedZoneSpec, resolveInheritedZoneWidthAndAlign } from './buildingInheritance.js';
export { normalizeLayer, getLayerOrder } from './building/general.js';
export { normalizeZone, getNextOccupiedZoneLabel, getNextMechanicalZoneLabel } from './building/zones.js';
export { normalizeTaperGroup, normalizeBulkhead, computeRecommendedEquilateralFloors } from './building/structure.js';

export function normalizeBuilding(raw: BuildingInput, fallbackKey = 'bldg-1'): Building {
  const general = normalizeGeneral(raw, fallbackKey);
  return { ...general, ...normalizeFacade(raw), ...resolveStructure(raw, general) };
}

function configNumber(value: number | string | undefined, fallback: number) {
  if (value === '' || value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

// The generator and saved settings use the same bounds and distribution names.
export function resolveGenerationRange(raw: GeneratorInput) {
  const count = Math.round(clamp(
    Number(raw.count ?? RANDOM_DEFAULTS.COUNT), LIMITS.MIN_RANDOM_COUNT, LIMITS.MAX_RANDOM_COUNT
  ));
  const minHeight = clamp(
    Number(raw.minHeight ?? RANDOM_DEFAULTS.MIN_HEIGHT), LIMITS.MIN_BUILDING_HEIGHT, LIMITS.MAX_BUILDING_HEIGHT
  );
  const maxHeight = clamp(
    Number(raw.maxHeight ?? RANDOM_DEFAULTS.MAX_HEIGHT), minHeight, LIMITS.MAX_BUILDING_HEIGHT
  );
  const distribution = raw.distribution && HEIGHT_DISTRIBUTIONS.includes(raw.distribution)
    ? raw.distribution
    : RANDOM_DEFAULTS.DISTRIBUTION;
  const includeBackgroundLayer = typeof raw.includeBackgroundLayer === 'boolean'
    ? raw.includeBackgroundLayer
    : RANDOM_DEFAULTS.INCLUDE_BACKGROUND_LAYER;
  return { count, minHeight, maxHeight, distribution, includeBackgroundLayer };
}

// Persisted settings use fixed defaults for missing and blank fields. Direct
// generator calls can derive the mean and deviation from the height range.
export function normalizeRandomConfig(raw: GeneratorInput = {}, fallbackSeed = ''): GeneratorConfig {
  const { count, minHeight, maxHeight, distribution, includeBackgroundLayer } = resolveGenerationRange({
    count: configNumber(raw?.count, RANDOM_DEFAULTS.COUNT),
    minHeight: configNumber(raw?.minHeight, RANDOM_DEFAULTS.MIN_HEIGHT),
    maxHeight: configNumber(raw?.maxHeight, RANDOM_DEFAULTS.MAX_HEIGHT),
    distribution: raw?.distribution,
    includeBackgroundLayer: raw?.includeBackgroundLayer,
  });
  const mean = clamp(configNumber(raw?.mean, RANDOM_DEFAULTS.MEAN_HEIGHT), minHeight, maxHeight);
  const stdDev = Math.max(5, configNumber(raw?.stdDev, RANDOM_DEFAULTS.STD_DEV));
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
