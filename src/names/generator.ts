// Procedural urban building name generator with 4 real-world naming strategies
// (address, complex, intersection, landmark) and main-avenue selector.

import type { RandomSource } from '../types/domain.js';
import {
  BUILDING_ORDINALS,
  COMPLEX_ROOTS,
  COMPLEX_TYPES,
  DIRECTIONALS,
  INTERSECTION_PAIRS,
  NUMBERED_CROSS_STREETS,
  STANDALONE_ROOTS,
  STANDALONE_THOROUGHFARES,
  STANDALONE_TYPOLOGIES,
  STREET_BASES,
  THE_PROPER_NAMES,
  TWO_WORD_TYPOLOGIES,
} from './lexicons.js';
import { formatNumberedComplex, getExistingComplexTracks } from './complexParser.js';

type NameOptions = {
  rng?: RandomSource;
  existingNames?: Set<string> | readonly string[];
  kind?: 'auto' | 'address' | 'complex' | 'intersection' | 'landmark';
};

function pick<T>(list: readonly T[], rng: RandomSource): T {
  return list[Math.floor(rng() * list.length)];
}

/**
 * Picks a plausible main thoroughfare running along the skyline elevation,
 * along with whether its civic numbering ascends or descends left-to-right.
 */
export function pickMainAvenue(rng: RandomSource = Math.random): {
  street: string, direction: 'asc' | 'desc', startNumber: number
} {
  const useStandalone = rng() < 0.22;
  let street: string;
  if (useStandalone) {
    street = pick(STANDALONE_THOROUGHFARES, rng);
  } else if (rng() < 0.16) {
    const dir = rng() < 0.5 ? 'West' : 'East';
    street = `${dir} ${pick(NUMBERED_CROSS_STREETS, rng)}`;
  } else {
    const base = pick(STREET_BASES, rng);
    const suffix = pick(base.suffixes, rng);
    street = `${base.name} ${suffix}`;
  }
  const direction = rng() < 0.5 ? 'asc' : 'desc';
  const startNumber =
    direction === 'asc'
      ? Math.round((40 + rng() * 320) / 5) * 5
      : Math.round((480 + rng() * 640) / 5) * 5;
  return { street, direction, startNumber };
}

function generateCivicStreetNumber(rng: RandomSource) {
  const bucket = rng();
  if (bucket < 0.22) {
    const raw = 10 + Math.floor(rng() * 88);
    return rng() < 0.45 ? Math.round(raw / 5) * 5 : raw;
  }
  if (bucket < 0.85) {
    const base = 100 + Math.floor(rng() * 880);
    return rng() < 0.55 ? Math.round(base / 5) * 5 : base;
  }
  return 1000 + Math.floor(rng() * 90) * 5;
}

function generateAddressName(rng: RandomSource) {
  const num = generateCivicStreetNumber(rng);
  const sub = rng();
  if (sub < 0.2) {
    return `${num} ${pick(STANDALONE_THOROUGHFARES, rng)}`;
  }
  if (sub < 0.34) {
    const dir = rng() < 0.5 ? 'West' : 'East';
    return `${num} ${dir} ${pick(NUMBERED_CROSS_STREETS, rng)}`;
  }
  const street = pick(STREET_BASES, rng);
  const suffix = pick(street.suffixes, rng);
  const style = rng();
  if (style < 0.26) return `${num} ${pick(DIRECTIONALS, rng)} ${street.name}`;
  if (style < 0.52) return `${num} ${street.name}`;
  return `${num} ${street.name} ${suffix}`;
}

function generateComplexName(existing: ReadonlySet<string>, rng: RandomSource) {
  const existingTracks = getExistingComplexTracks(existing).filter(
    (t) => t.maxNumber < BUILDING_ORDINALS.length
  );
  const formatRoll = rng();

  if (existingTracks.length > 0 && formatRoll < 0.45) {
    const track = pick(existingTracks, rng);
    return formatNumberedComplex(track.style, track.maxNumber + 1, track.complexName);
  }

  const root = pick(COMPLEX_ROOTS, rng);
  const type = pick(COMPLEX_TYPES, rng);
  const complexName = root.endsWith(type) ? root : `${root} ${type}`;
  const styleRoll = rng();
  if (styleRoll < 0.36) return formatNumberedComplex('ordinal', 1, complexName);
  if (styleRoll < 0.58) return formatNumberedComplex('building', 1, complexName);
  if (styleRoll < 0.78) return formatNumberedComplex('tower', 1, complexName);
  return `${complexName} ${pick(DIRECTIONALS, rng)}`;
}

function generateIntersectionName(rng: RandomSource) {
  if (rng() < 0.65) {
    const [a, b] = pick(INTERSECTION_PAIRS, rng);
    return `${a} & ${b}`;
  }
  const s1 = pick(STREET_BASES, rng).name;
  let s2 = pick(STREET_BASES, rng).name;
  if (s2 === s1) s2 = 'Front';
  return `${s1} & ${s2}`;
}

function generateLandmarkName(rng: RandomSource) {
  const landmarkRoll = rng();
  if (landmarkRoll < 0.8) {
    const root = pick(STANDALONE_ROOTS, rng);
    const typology = pick(TWO_WORD_TYPOLOGIES, rng);
    return root === typology ? `${root} Building` : `${root} ${typology}`;
  }
  if (landmarkRoll < 0.92) {
    return pick(THE_PROPER_NAMES, rng);
  }
  const root = pick(STANDALONE_ROOTS, rng);
  const typology = pick(STANDALONE_TYPOLOGIES, rng);
  if (root === typology || root.endsWith(typology)) {
    return `The ${root} Building`;
  }
  return rng() < 0.35 ? `The ${root} ${typology}` : `${root} ${typology}`;
}

/**
 * Generates an original urban building name across diverse real-world conventions:
 *  - 'address', 'complex', 'intersection', 'landmark', or 'auto'
 */
export function generateBuildingName(options: NameOptions = {}): string {
  const rng = options.rng || Math.random;
  const existing =
    options.existingNames instanceof Set
      ? options.existingNames
      : new Set(options.existingNames || []);
  const requestedKind = options.kind || 'auto';

  for (let attempt = 0; attempt < 32; attempt++) {
    let kind = requestedKind;
    if (kind === 'auto') {
      const r = rng();
      if (r < 0.44) kind = 'landmark';
      else if (r < 0.72) kind = 'address';
      else if (r < 0.91) kind = 'complex';
      else kind = 'intersection';
    }

    let candidate: string;
    if (kind === 'address') candidate = generateAddressName(rng);
    else if (kind === 'complex') candidate = generateComplexName(existing, rng);
    else if (kind === 'intersection') candidate = generateIntersectionName(rng);
    else candidate = generateLandmarkName(rng);

    if (!existing.has(candidate)) {
      return candidate;
    }
  }

  const fallbackStreet = pick(STREET_BASES, rng);
  let num = 100 + Math.floor(rng() * 890);
  while (existing.has(`${num} ${fallbackStreet.name} ${fallbackStreet.suffixes[0]}`)) {
    num += 2;
  }
  return `${num} ${fallbackStreet.name} ${fallbackStreet.suffixes[0]}`;
}
