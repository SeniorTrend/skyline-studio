import { normalizeBuilding } from '../../src/model.js';

export function makeLcgRng(seedStart = 42) {
  let seed = seedStart;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function makeBuilding(overrides = {}) {
  return normalizeBuilding({
    key: 'b-test',
    name: 'Test Tower',
    x: 200,
    width: 60,
    zones: [
      { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 9.0 },
      { key: 'z2', kind: 'occupied', floors: 40, floorHeight: 4.0 },
    ],
    ...overrides,
  });
}
