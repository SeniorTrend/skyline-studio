import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  COMPLEX_ROOTS,
  STREET_BASES,
  generateBuildingName,
  parseNumberedComplexName,
} from '../src/nameBank.js';
import { createSeededRng } from '../src/model.js';
import { makeLcgRng } from './helpers/fixtures.js';

describe('nameBank', () => {
  test('numbered complexes require a nonempty name after the separator', () => {
    assert.deepEqual(parseNumberedComplexName('Tower 2,   North Wharf'), {
      style: 'tower', number: 2, complexName: 'North Wharf',
    });
    assert.equal(parseNumberedComplexName('Building 1, ' + ' '.repeat(10000) + 'A\nB'), null);
  });

  test('produces authentic street addresses, numbered complexes, and unique sequential names', () => {
    assert.ok(STREET_BASES.length >= 50, 'name bank should contain a rich set of real streets');
    assert.ok(COMPLEX_ROOTS.length >= 25, 'name bank should contain a rich set of complex roots');

    const rng = makeLcgRng(101);
    const addressName = generateBuildingName({ kind: 'address', rng });
    assert.match(addressName, /^\d+\s+[A-Z]/, `expected civic street address, got "${addressName}"`);

    const complexName = generateBuildingName({ kind: 'complex', rng });
    assert.match(
      complexName,
      /^(One|Building 1,|Tower 1,|[A-Z].+\s(North|South|East|West)$)/,
      `brand-new complex name must start at 1 or be directional, got "${complexName}"`
    );

    // Sequential numbering invariant: if N > 1 exists for any complex, 1..N-1 MUST already exist.
    const seen = new Set();
    for (let i = 0; i < 60; i++) {
      const n = generateBuildingName({ existingNames: seen, rng });
      assert.ok(!seen.has(n), `duplicate name generated: ${n}`);
      const parsed = parseNumberedComplexName(n);
      if (parsed && parsed.number > 1) {
        const prevExists = [...seen].some((existingName) => {
          const p = parseNumberedComplexName(existingName);
          return (
            p &&
            p.style === parsed.style &&
            p.complexName === parsed.complexName &&
            p.number === parsed.number - 1
          );
        });
        assert.ok(
          prevExists,
          `generated "${n}" without preceding #${parsed.number - 1} in skyline`
        );
      }
      seen.add(n);
    }
    assert.equal(seen.size, 60);
  });

  test('supports intersections, directional complexes, and proper names across expanded street bank', () => {
    assert.ok(STREET_BASES.length >= 90);
    const rng = makeLcgRng(303);
    const inter = generateBuildingName({ kind: 'intersection', rng });
    assert.match(inter, /\s&\s/, `expected intersection name, got "${inter}"`);

    const seen = new Set();
    for (let i = 0; i < 80; i++) {
      const n = generateBuildingName({ existingNames: seen, rng });
      assert.ok(!seen.has(n));
      seen.add(n);
    }
    assert.equal(seen.size, 80);
  });

  test('generates frequent two-word architectural names (X Building, Y Tower, etc.)', () => {
    const rng = createSeededRng('two-word-distribution-check');
    const existing = new Set();
    const sampleSize = 120;
    let twoWordCount = 0;
    let buildingOrTowerCount = 0;

    for (let i = 0; i < sampleSize; i++) {
      const name = generateBuildingName({ rng, existingNames: existing });
      existing.add(name);
      const words = name.trim().split(/\s+/);
      if (words.length === 2 && !/^\d+$/.test(words[0]) && words[0] !== 'The') {
        twoWordCount++;
        if (words[1] === 'Building' || words[1] === 'Tower') {
          buildingOrTowerCount++;
        }
      }
    }

    assert.ok(
      twoWordCount >= Math.round(sampleSize * 0.28),
      `Expected at least 28% two-word architectural names, got ${twoWordCount}/${sampleSize}`
    );
    assert.ok(
      buildingOrTowerCount >= 8,
      `Expected frequent "X Building" / "Y Tower" names, got ${buildingOrTowerCount}/${sampleSize}`
    );
  });
});
