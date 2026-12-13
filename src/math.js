// @ts-check
// Pure numeric utilities and deterministic PRNG / statistical sampling helpers.

import { RANDOM_DEFAULTS } from './constants.js';

/** Missing placement centers the zone. Zero anchors it on the left.
 * @param {unknown} value
 */
export function normalizeZoneOffset(value) {
  const offset = Number(value ?? 0.5);
  return Number.isFinite(offset) ? clamp(offset, 0, 1) : 0.5;
}

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 */
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * @param {number} value
 * @param {number} [decimals]
 */
export function roundTo(value, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Deterministic numeric or string seed -> Mulberry32 PRNG returning [0, 1).
 * @param {number | string} [seedInput]
 */
export function createSeededRng(seedInput = RANDOM_DEFAULTS.MIN_SEED) {
  const str = String(seedInput ?? RANDOM_DEFAULTS.MIN_SEED).trim() || String(RANDOM_DEFAULTS.MIN_SEED);
  /** @type {number} */
  let state;
  if (/^\d+$/.test(str)) {
    state = (Number(str) >>> 0) || 1;
  } else {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    state = (h || 1) >>> 0;
  }

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a large numeric seed (9- to 10-digit unsigned integer string).
 * @param {() => number} [rng]
 */
export function generateRandomSeedString(rng = Math.random) {
  const span = RANDOM_DEFAULTS.MAX_SEED - RANDOM_DEFAULTS.MIN_SEED;
  const num = Math.floor(RANDOM_DEFAULTS.MIN_SEED + rng() * span);
  return String(num);
}

/**
 * Box-Muller standard normal sample N(0, 1) using the provided deterministic PRNG.
 * @param {() => number} rng
 * @param {number} [mean]
 * @param {number} [stdDev]
 */
export function sampleNormal(rng, mean = 0, stdDev = 1) {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * stdDev;
}

/**
 * Truncated normal sample inside [min, max] with rejection sampling + fallback clamp.
 * @param {() => number} rng
 * @param {number} mean
 * @param {number} stdDev
 * @param {number} min
 * @param {number} max
 */
export function sampleTruncatedNormal(rng, mean, stdDev, min, max) {
  if (max <= min) return min;
  const safeStd = Math.max(1, stdDev);
  for (let attempt = 0; attempt < 16; attempt++) {
    const val = sampleNormal(rng, mean, safeStd);
    if (val >= min && val <= max) return val;
  }
  return clamp(sampleNormal(rng, mean, safeStd), min, max);
}
