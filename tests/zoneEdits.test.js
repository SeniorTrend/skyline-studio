import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { planZoneEdit } from '../src/building/zoneEdits.js';
import { createZoneForStack, normalizeZone, normalizeZoneStack } from '../src/building/zones.js';
import { LIMITS } from '../src/constants.js';

const base = Object.freeze(normalizeZone({ key: 'base', kind: 'lobby', floorHeight: 5.1 }));
const band = Object.freeze(normalizeZone({ key: 'band', kind: 'mechanical', floors: 3, floorHeight: 3.3 }));
const top = Object.freeze(normalizeZone({ key: 'top', kind: 'occupied', floors: 197, floorHeight: 5 }));
const tower = Object.freeze({ width: 50, zones: Object.freeze([base, band, top]) });

describe('Zone edits', () => {
  test('keeps keys, lobby protection and site width independent of the patch', () => {
    const patch = Object.freeze({ key: 'other', kind: 'occupied', width: LIMITS.MAX_WIDTH + 1 });
    assert.equal(planZoneEdit(tower, 'missing', patch), null);
    const next = planZoneEdit(tower, 'base', patch);
    assert.equal(next.zones[0].key, base.key);
    assert.equal(next.zones[0].kind, 'lobby');
    assert.equal(next.width, LIMITS.MAX_WIDTH);
    assert.equal(next.zones[1], band);
    assert.equal(next.zones[2], top);
    assert.equal(planZoneEdit(tower, 'band', { width: 12 }).width, tower.width);
  });

  test('uses the active style for conflicting width edits and leaves saved values alone otherwise', () => {
    const widths = { barWidthRatio: 0.4, barcodeSpanRatio: 0.7 };
    const saved = normalizeZone({ ...band, ...widths });
    const renamed = planZoneEdit({ ...tower, zones: [saved] }, 'band', { label: 'Services' });
    assert.deepEqual(renamed.zones[0], { ...saved, label: 'Services' });
    for (const [mechStyle, expected] of [['bar', 0.4], ['barcode', 0.7]]) {
      const next = planZoneEdit(tower, 'band', { ...widths, mechStyle });
      assert.equal(next.zones[1].barWidthRatio, expected);
      assert.equal(next.zones[1].barcodeSpanRatio, expected);
    }
  });

  test('the same 9.9 m fits three 3.3 m floors on load, insertion and edits', () => {
    const larger = { ...band, floors: 4 };
    const loaded = normalizeZoneStack([base, top, larger], tower.width);
    assert.equal(loaded[2].floors, 3);
    assert.deepEqual(createZoneForStack([base, top], 'band', larger), band);
    for (const patch of [{ floors: 4 }, { floorHeight: 5 }, { floors: 8, floorHeight: 3.3 }]) {
      assert.deepEqual(planZoneEdit(tower, 'band', patch).zones, tower.zones);
    }
  });
});
