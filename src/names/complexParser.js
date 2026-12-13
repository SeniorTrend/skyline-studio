// @ts-check
// Sequential numbered-complex parsing and formatting ("One X", "Building 2, X", "Tower 3, X").
// Guarantees that N > 1 is only generated when 1..N-1 already exist in the skyline.

import { BUILDING_ORDINALS } from './lexicons.js';

/** @param {string} name */
export function parseNumberedComplexName(name) {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();

  // "One Collyer Quay", "Two Raffles Place", etc.
  for (let i = 0; i < BUILDING_ORDINALS.length; i++) {
    const prefix = `${BUILDING_ORDINALS[i]} `;
    if (trimmed.startsWith(prefix)) {
      return { style: 'ordinal', number: i + 1, complexName: trimmed.slice(prefix.length) };
    }
  }

  // "Building 1, Tamar Wharf" / "Tower 2, Brindley Place"
  const match = /^(Building|Tower)\s+(\d+),\s+(\S.*)$/.exec(trimmed);
  if (match) {
    return {
      style: match[1].toLowerCase(), // 'building' | 'tower'
      number: Number(match[2]),
      complexName: match[3],
    };
  }
  return null;
}

/** @param {string} style @param {number} number @param {string} complexName */
export function formatNumberedComplex(style, number, complexName) {
  if (style === 'ordinal') {
    const ord = BUILDING_ORDINALS[number - 1];
    return ord ? `${ord} ${complexName}` : `Building ${number}, ${complexName}`;
  }
  if (style === 'tower') {
    return `Tower ${number}, ${complexName}`;
  }
  return `Building ${number}, ${complexName}`;
}

/** @param {Set<string>} existingSet */
export function getExistingComplexTracks(existingSet) {
  /** @type {Map<string, {style: string, complexName: string, maxNumber: number}>} */
  const tracks = new Map(); // key: `${style}:${complexName}` -> { style, complexName, maxNumber }
  for (const name of existingSet) {
    const parsed = parseNumberedComplexName(name);
    if (!parsed) continue;
    const key = `${parsed.style}:${parsed.complexName}`;
    const prev = tracks.get(key);
    if (!prev || parsed.number > prev.maxNumber) {
      tracks.set(key, {
        style: parsed.style,
        complexName: parsed.complexName,
        maxNumber: parsed.number,
      });
    }
  }
  return [...tracks.values()];
}
