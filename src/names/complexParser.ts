// Sequential numbered-complex parsing and formatting ("One X", "Building 2, X", "Tower 3, X").
// Guarantees that N > 1 is only generated when 1..N-1 already exist in the skyline.

import { BUILDING_ORDINALS } from './lexicons.js';

type ComplexStyle = 'ordinal' | 'building' | 'tower';
type Complex = { style: ComplexStyle, complexName: string };
type ComplexTrack = Complex & { maxNumber: number };

export function parseNumberedComplexName(name: string): (Complex & { number: number }) | null {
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
      style: match[1] === 'Tower' ? 'tower' : 'building',
      number: Number(match[2]),
      complexName: match[3],
    };
  }
  return null;
}

export function formatNumberedComplex(style: ComplexStyle, number: number, complexName: string) {
  if (style === 'ordinal') {
    const ord = BUILDING_ORDINALS[number - 1];
    return ord ? `${ord} ${complexName}` : `Building ${number}, ${complexName}`;
  }
  if (style === 'tower') {
    return `Tower ${number}, ${complexName}`;
  }
  return `Building ${number}, ${complexName}`;
}

export function getExistingComplexTracks(existingSet: ReadonlySet<string>) {
  const tracks = new Map<string, ComplexTrack>();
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
