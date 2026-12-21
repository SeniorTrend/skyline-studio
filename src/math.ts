// Pure numeric utilities and deterministic PRNG / statistical sampling helpers.

import { RANDOM_DEFAULTS } from './constants.js';

// Saved numeric fields may be blank or contain numbers encoded as strings.
export function hasNumericInput(value: unknown): boolean {
  return value != null && value !== '' && Number.isFinite(Number(value));
}

// Missing placement centers the zone. Zero anchors it on the left.
export function normalizeZoneOffset(value: unknown): number {
  const offset = Number(value ?? 0.5);
  return Number.isFinite(offset) ? clamp(offset, 0, 1) : 0.5;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Deterministic numeric or string seed -> Mulberry32 PRNG returning [0, 1).
 */
export function createSeededRng(seedInput: number | string = RANDOM_DEFAULTS.MIN_SEED): () => number {
  const str = String(seedInput ?? RANDOM_DEFAULTS.MIN_SEED).trim() || String(RANDOM_DEFAULTS.MIN_SEED);
  let state: number;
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
 */
export function generateRandomSeedString(rng = Math.random): string {
  const span = RANDOM_DEFAULTS.MAX_SEED - RANDOM_DEFAULTS.MIN_SEED;
  const num = Math.floor(RANDOM_DEFAULTS.MIN_SEED + rng() * span);
  return String(num);
}

/**
 * Box-Muller standard normal sample N(0, 1) using the provided deterministic PRNG.
 */
export function sampleNormal(rng: () => number, mean = 0, stdDev = 1): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * stdDev;
}

/**
 * Truncated normal sample inside [min, max] with rejection sampling + fallback clamp.
 */
export function sampleTruncatedNormal(
  rng: () => number, mean: number, stdDev: number, min: number, max: number
): number {
  if (max <= min) return min;
  const safeStd = Math.max(1, stdDev);
  for (let attempt = 0; attempt < 16; attempt++) {
    const val = sampleNormal(rng, mean, safeStd);
    if (val >= min && val <= max) return val;
  }
  return clamp(sampleNormal(rng, mean, safeStd), min, max);
}
