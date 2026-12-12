import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { APP_VERSION, LIMITS, RANDOM_DEFAULTS } from '../src/constants.js';
import {
  computeBuildingFloors,
  createSeededRng,
  generateRandomSeedString,
  generateRandomSkyline,
} from '../src/model.js';
import { makeLcgRng } from './helpers/fixtures.js';

describe('skyline generator', () => {
  test('null options preserve the default count and legacy random source', () => {
    const actual = generateRandomSkyline(null, makeLcgRng(42));
    const expected = generateRandomSkyline(RANDOM_DEFAULTS.COUNT, makeLcgRng(42));
    assert.equal(actual.length, RANDOM_DEFAULTS.COUNT);
    assert.deepEqual(actual.map(b => b.name), expected.map(b => b.name));
  });

  test('generates zero mechanical floors, compulsory bulkheads, and unique procured names', () => {
    const list = generateRandomSkyline(13, makeLcgRng(77));
    assert.equal(list.length, 13);
    const names = new Set(list.map((b) => b.name));
    assert.equal(names.size, 13);

    for (const b of list) {
      assert.equal(b.hasMechanical, false);
      assert.ok(b.bulkhead.height >= LIMITS.MIN_BULKHEAD_HEIGHT);
      assert.equal(b.zones[0].kind, 'lobby');
      assert.equal(b.zones[1].kind, 'occupied');
      const { floors } = computeBuildingFloors(b.zones);
      assert.equal(floors.length, b.floors.length);
    }
  });

  test('seeded randomization is deterministic and respects custom count and 1 km height range', () => {
    const r1 = createSeededRng('SKY-4821');
    const r2 = createSeededRng('SKY-4821');
    assert.equal(r1(), r2());
    assert.equal(r1(), r2());

    const opts = { count: 9, minHeight: 120, maxHeight: 950, seed: 'megatall-1km' };
    const runA = generateRandomSkyline(opts);
    const runB = generateRandomSkyline(opts);
    const runC = generateRandomSkyline({ ...opts, seed: 'different-seed' });

    assert.equal(runA.length, 9);
    assert.deepEqual(runA, runB, 'identical seed + settings must produce identical skyline');
    assert.notDeepEqual(
      runA.map((b) => b.name),
      runC.map((b) => b.name),
      'different seeds must produce different skylines'
    );
    assert.ok(Math.max(...runA.map((b) => b.height)) >= 750, 'should generate megatalls up to maxHeight');
    assert.ok(runA.every((b) => b.height <= LIMITS.MAX_BUILDING_HEIGHT));
    assert.ok(runA.every((b) => !b.hasMechanical && b.bulkhead.height >= LIMITS.MIN_BULKHEAD_HEIGHT));
  });

  test('defaults to 50-400m normal distribution and generates large numeric seeds', () => {
    assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/, 'APP_VERSION should be valid semver');
    assert.equal(RANDOM_DEFAULTS.MIN_HEIGHT, 50);
    assert.equal(RANDOM_DEFAULTS.MAX_HEIGHT, 400);
    assert.equal(RANDOM_DEFAULTS.DISTRIBUTION, 'normal');

    const seed = generateRandomSeedString();
    assert.match(seed, /^\d{9,10}$/, `expected 9-10 digit numeric seed, got "${seed}"`);
    assert.ok(Number(seed) >= RANDOM_DEFAULTS.MIN_SEED);

    const defaultRand = generateRandomSkyline({ seed });
    assert.equal(defaultRand.length, RANDOM_DEFAULTS.COUNT);
    assert.ok(Math.max(...defaultRand.map((b) => b.height)) <= 405);
  });

  test('normal height distribution clusters around mean and populates both layers', () => {
    const hundred = generateRandomSkyline({
      count: 100,
      minHeight: 50,
      maxHeight: 400,
      distribution: 'normal',
      mean: 220,
      stdDev: 55,
      includeBackgroundLayer: true,
      seed: '1555555555',
    });
    assert.equal(hundred.length, 100);
    const avg = hundred.reduce((sum, b) => sum + b.height, 0) / hundred.length;
    assert.ok(avg > 170 && avg < 270, `normal mean should cluster near 220m, got ${avg.toFixed(1)}m`);
    assert.ok(hundred.some((b) => b.layer === 'background'), 'should populate background layer');
    assert.ok(hundred.some((b) => b.layer === 'foreground'), 'should populate foreground layer');
  });

  test('assigns monotonic ascending or descending street numbers along a main avenue', () => {
    const bldgs = generateRandomSkyline({ count: 30, seed: '771122334' });
    const fg = bldgs.filter((b) => b.layer === 'foreground').sort((a, b) => a.x - b.x);
    const byStreet = new Map();
    for (const b of fg) {
      const m = /^(\d+)\s+(\S.*)$/.exec(b.name);
      if (!m) continue;
      const num = Number(m[1]);
      const street = m[2];
      if (!byStreet.has(street)) byStreet.set(street, []);
      byStreet.get(street).push(num);
    }
    const mainEntry = [...byStreet.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    assert.ok(
      mainEntry && mainEntry[1].length >= 3,
      'Expected at least 3 foreground buildings on the main avenue'
    );
    const nums = mainEntry[1];
    const isAsc = nums.every((n, i) => i === 0 || n > nums[i - 1]);
    const isDesc = nums.every((n, i) => i === 0 || n < nums[i - 1]);
    assert.ok(isAsc || isDesc, `Expected monotonic street numbers on ${mainEntry[0]}, got ${nums.join(', ')}`);
  });
});
