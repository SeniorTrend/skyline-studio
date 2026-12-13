// @ts-check
/** @import * as Domain from './types/domain.js' */
// Deterministic procedural skyline generator (normal, uniform, and skyline distributions).

import { HEIGHT_DISTRIBUTIONS, LIMITS, RANDOM_DEFAULTS } from './constants.js';
import { DAYTIME_TONES } from './palettes.js';
import { generateBuildingName, pickMainAvenue } from './nameBank.js';
import { clamp, createSeededRng, roundTo, sampleTruncatedNormal } from './math.js';
import { createDefaultZonesForTarget, normalizeBuilding } from './buildingSchema.js';

/**
 * @param {Domain.GeneratorOptions} countOrOptions
 * @param {(() => number) | null} legacyRng
 */
function resolveGenerationOptions(countOrOptions, legacyRng) {
  let count;
  /** @type {number} */
  let minHeight = RANDOM_DEFAULTS.MIN_HEIGHT;
  /** @type {number} */
  let maxHeight = RANDOM_DEFAULTS.MAX_HEIGHT;
  /** @type {Domain.GeneratorConfig['distribution']} */
  let distribution = RANDOM_DEFAULTS.DISTRIBUTION;
  let meanHeight = null;
  let stdDev = null;
  /** @type {boolean} */
  let includeBackgroundLayer = RANDOM_DEFAULTS.INCLUDE_BACKGROUND_LAYER;
  let rng = Math.random;

  if (countOrOptions && typeof countOrOptions === 'object') {
    count = Math.round(
      clamp(
        Number(countOrOptions.count ?? RANDOM_DEFAULTS.COUNT),
        LIMITS.MIN_RANDOM_COUNT,
        LIMITS.MAX_RANDOM_COUNT
      )
    );
    minHeight = clamp(
      Number(countOrOptions.minHeight ?? RANDOM_DEFAULTS.MIN_HEIGHT),
      LIMITS.MIN_BUILDING_HEIGHT,
      LIMITS.MAX_BUILDING_HEIGHT
    );
    maxHeight = clamp(
      Number(countOrOptions.maxHeight ?? RANDOM_DEFAULTS.MAX_HEIGHT),
      minHeight,
      LIMITS.MAX_BUILDING_HEIGHT
    );
    distribution = countOrOptions.distribution && HEIGHT_DISTRIBUTIONS.includes(countOrOptions.distribution)
      ? countOrOptions.distribution
      : RANDOM_DEFAULTS.DISTRIBUTION;
    if (countOrOptions.mean !== undefined && Number.isFinite(Number(countOrOptions.mean))) {
      meanHeight = clamp(Number(countOrOptions.mean), minHeight, maxHeight);
    }
    if (countOrOptions.stdDev !== undefined && Number.isFinite(Number(countOrOptions.stdDev))) {
      stdDev = Math.max(5, Number(countOrOptions.stdDev));
    }
    if (typeof countOrOptions.includeBackgroundLayer === 'boolean') {
      includeBackgroundLayer = countOrOptions.includeBackgroundLayer;
    }
    if (typeof countOrOptions.rng === 'function') {
      rng = countOrOptions.rng;
    } else if (countOrOptions.seed !== undefined && countOrOptions.seed !== '') {
      rng = createSeededRng(countOrOptions.seed);
    }
  } else {
    count = Math.round(
      clamp(
        Number(countOrOptions ?? RANDOM_DEFAULTS.COUNT),
        LIMITS.MIN_RANDOM_COUNT,
        LIMITS.MAX_RANDOM_COUNT
      )
    );
    if (typeof legacyRng === 'function') rng = legacyRng;
  }
  return { count, minHeight, maxHeight, distribution, meanHeight, stdDev, includeBackgroundLayer, rng };
}

/**
 * Generates a deterministic or random skyline with configurable count (up to 100),
 * height range (50-400 m default, up to 1 km), statistical distribution (normal by default),
 * optional two-layer depth, and seed.
 * @param {Domain.GeneratorOptions} [countOrOptions]
 * @param {(() => number) | null} [legacyRng]
 * @returns {Domain.Building[]}
 */
export function generateRandomSkyline(countOrOptions = RANDOM_DEFAULTS.COUNT, legacyRng = null) {
  const {
    count, minHeight, maxHeight, distribution, meanHeight, stdDev, includeBackgroundLayer, rng,
  } = resolveGenerationOptions(countOrOptions, legacyRng);

  const heightSpan = Math.max(0, maxHeight - minHeight);
  const effectiveMean =
    meanHeight !== null ? meanHeight : roundTo(minHeight + heightSpan * 0.42, 0);
  const effectiveStdDev =
    stdDev !== null ? stdDev : Math.max(15, roundTo(heightSpan * 0.24, 0));

  /** @type {Domain.Building[]} */
  const buildings = [];
  const usedNames = new Set();
  const fgCount = includeBackgroundLayer && count >= 4 ? Math.ceil(count * 0.62) : count;
  const bgCount = count - fgCount;
  const mainAvenue = pickMainAvenue(rng);
  let avenueCursorNum = mainAvenue.startNumber;

  function nextAvenueAddress() {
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

  /**
   * @param {number} i
   * @param {number} total
   */
  function sampleHeightForIndex(i, total) {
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

  /**
   * @param {string} layer
   * @param {number} layerCount
   * @param {number} startX
   */
  function buildLayerPass(layer, layerCount, startX) {
    let cursorX = startX;
    for (let i = 0; i < layerCount; i++) {
      const targetHeight = sampleHeightForIndex(i, layerCount);
      const tallFactor = clamp((targetHeight - 50) / 950, 0, 1);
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
      let name = null;
      if (layer === 'foreground' && rng() < 0.44 && avenueCursorNum >= 10) {
        name = nextAvenueAddress();
      }
      if (!name) {
        name = generateBuildingName({ existingNames: usedNames, rng });
      }
      usedNames.add(name);

      const zones = createDefaultZonesForTarget({ targetHeight, floorHeight, lobbyHeight });
      const bhWidth = roundTo(clamp(width * (0.32 + rng() * 0.16), 6, width - 3), 1);
      const bhHeight = roundTo(
        clamp(
          4.5 + tallFactor * 12.5 + rng() * 1.5,
          LIMITS.MIN_BULKHEAD_HEIGHT,
          LIMITS.MAX_BULKHEAD_HEIGHT
        ),
        1
      );
      const bhOffset = roundTo(0.32 + rng() * 0.36, 2);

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
            bulkhead: { width: bhWidth, height: bhHeight, offsetRatio: bhOffset },
          },
          key
        )
      );

      const gap = layer === 'background' ? 18 + rng() * 36 : 12 + rng() * 24;
      cursorX += width + roundTo(gap, 0);
    }
  }

  if (bgCount > 0) {
    buildLayerPass('background', bgCount, 118);
  }
  buildLayerPass('foreground', fgCount, 92);

  return buildings;
}
