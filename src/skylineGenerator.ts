// Deterministic procedural skyline generator (normal, uniform, and skyline distributions).

import type { Building, GeneratorLayer, GeneratorOptions, GeneratorSettings, RandomSource } from './types/domain.js';
import { LIMITS, RANDOM_DEFAULTS } from './constants.js';
import { DAYTIME_TONES } from './palettes.js';
import { generateBuildingName, pickMainAvenue } from './nameBank.js';
import { clamp, createSeededRng, roundTo, sampleTruncatedNormal } from './math.js';
import { buildingHeightRatio, createDefaultZonesForTarget } from './buildingDefaults.js';
import { normalizeBuilding, resolveGenerationRange } from './buildingSchema.js';

function randomSource({ rng, seed }: GeneratorSettings): RandomSource {
  if (typeof rng === 'function') return rng;
  if (seed !== undefined && seed !== '') return createSeededRng(seed);
  return Math.random;
}

/** Keep the legacy (count, rng) form and the order of draws for saved seeds. */
export function generateRandomSkyline(
  countOrOptions: GeneratorOptions | null = RANDOM_DEFAULTS.COUNT, legacyRng: RandomSource | null = null
): Building[] {
  const options: GeneratorSettings = countOrOptions && typeof countOrOptions === 'object'
    ? countOrOptions
    : { count: countOrOptions ?? RANDOM_DEFAULTS.COUNT, rng: legacyRng ?? undefined };
  const { count, minHeight, maxHeight, distribution, includeBackgroundLayer } = resolveGenerationRange(options);
  const rng = randomSource(options);
  const heightSpan = Math.max(0, maxHeight - minHeight);
  const effectiveMean = options.mean !== undefined && Number.isFinite(Number(options.mean))
    ? clamp(Number(options.mean), minHeight, maxHeight)
    : roundTo(minHeight + heightSpan * 0.42, 0);
  const effectiveStdDev = options.stdDev !== undefined && Number.isFinite(Number(options.stdDev))
    ? Math.max(5, Number(options.stdDev))
    : Math.max(15, roundTo(heightSpan * 0.24, 0));

  const buildings: Building[] = [];
  const usedNames = new Set<string>();
  const foregroundCount = includeBackgroundLayer && count >= 4 ? Math.ceil(count * 0.62) : count;
  const backgroundCount = count - foregroundCount;
  const mainAvenue = pickMainAvenue(rng);
  let avenueCursorNum = mainAvenue.startNumber;

  function nextAvenueAddress(): string | null {
    const step = Math.max(10, Math.round((15 + rng() * 55) / 5) * 5);
    let num = avenueCursorNum;
    for (let guard = 0; guard < 12; guard++) {
      const candidate = `${num} ${mainAvenue.street}`;
      if (!usedNames.has(candidate) && num >= 2) {
        avenueCursorNum =
          mainAvenue.direction === 'asc' ? num + step : Math.max(10, num - step);
        return candidate;
      }
      num = mainAvenue.direction === 'asc' ? num + 5 : Math.max(2, num - 5);
    }
    return null;
  }

  function sampleHeightForIndex(i: number, total: number) {
    if (distribution === 'normal') {
      return roundTo(
        sampleTruncatedNormal(rng, effectiveMean, effectiveStdDev, minHeight, maxHeight),
        0
      );
    }
    if (distribution === 'uniform') {
      return roundTo(minHeight + rng() * heightSpan, 0);
    }
    // 'skyline': classic center-peaked urban silhouette
    const t = total > 1 ? i / (total - 1) : 0.5;
    const centerBias = 1 - Math.abs(t - 0.5) * 1.4;
    if (total === 1) return roundTo(minHeight + heightSpan * (0.4 + rng() * 0.6), 0);
    if (i === Math.floor(total * 0.5)) {
      return roundTo(minHeight + heightSpan * (0.85 + rng() * 0.15), 0);
    }
    if (i === 0 || i === total - 1) {
      return roundTo(minHeight + heightSpan * (rng() * 0.25), 0);
    }
    const baseRatio = 0.05 + Math.max(0, centerBias) * 0.55 + (rng() - 0.25) * 0.5;
    return roundTo(clamp(minHeight + heightSpan * baseRatio, minHeight, maxHeight), 0);
  }

  function buildLayerPass(layer: GeneratorLayer, layerCount: number, startX: number) {
    let cursorX = startX;
    for (let i = 0; i < layerCount; i++) {
      const targetHeight = sampleHeightForIndex(i, layerCount);
      const tallFactor = buildingHeightRatio(targetHeight);
      const width = roundTo(clamp(26 + tallFactor * 26 + rng() * 34, LIMITS.MIN_WIDTH, 110), 0);
      const floorHeight = roundTo(
        LIMITS.DEFAULT_MIN_FLOOR_HEIGHT +
          rng() * (LIMITS.DEFAULT_MAX_FLOOR_HEIGHT - LIMITS.DEFAULT_MIN_FLOOR_HEIGHT),
        1
      );
      const heightBonus = tallFactor * 7.0;
      const lobbyHeight = roundTo(
        clamp(floorHeight + 2.0 + heightBonus + rng() * 1.5, floorHeight + 1.0, 15.0),
        1
      );

      const tone = DAYTIME_TONES[Math.floor(rng() * DAYTIME_TONES.length)].key;
      let name: string | null = null;
      if (layer === 'foreground' && rng() < 0.44 && avenueCursorNum >= 10) {
        name = nextAvenueAddress();
      }
      if (!name) {
        name = generateBuildingName({ existingNames: usedNames, rng });
      }
      usedNames.add(name);

      const zones = createDefaultZonesForTarget({ targetHeight, floorHeight, lobbyHeight });
      const bulkheadWidth = roundTo(clamp(width * (0.32 + rng() * 0.16), 6, width - 3), 1);
      const bulkheadHeight = roundTo(
        clamp(
          4.5 + tallFactor * 12.5 + rng() * 1.5,
          LIMITS.MIN_BULKHEAD_HEIGHT,
          LIMITS.MAX_BULKHEAD_HEIGHT
        ),
        1
      );
      const bulkheadOffset = roundTo(0.32 + rng() * 0.36, 2);

      const key = `bldg-${buildings.length + 1}`;
      buildings.push(
        normalizeBuilding(
          {
            key,
            name,
            x: cursorX,
            width,
            layer,
            tone,
            zones,
            bulkhead: { width: bulkheadWidth, height: bulkheadHeight, offsetRatio: bulkheadOffset },
          },
          key
        )
      );

      const gap = layer === 'background' ? 18 + rng() * 36 : 12 + rng() * 24;
      cursorX += width + roundTo(gap, 0);
    }
  }

  if (backgroundCount > 0) {
    buildLayerPass('background', backgroundCount, 118);
  }
  buildLayerPass('foreground', foregroundCount, 92);

  return buildings;
}
