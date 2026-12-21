import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS } from '../src/constants.js';
import { createZoneForStack, normalizeZone } from '../src/building/zones.js';

describe('Zone creation and save defaults', () => {
  test('unreadable floor inputs use the zone defaults before applying the height ceiling', () => {
    const saved = normalizeZone({ kind: 'occupied', floors: 'unknown', floorHeight: 'n/a' });
    assert.deepEqual(saved, normalizeZone({ kind: 'occupied' }));
    const added = createZoneForStack([saved], 'next', { kind: 'mechanical', floorHeight: 'n/a' });
    assert.equal(added.floorHeight, normalizeZone({ kind: 'mechanical' }).floorHeight);
  });

  test('interactive defaults differ from partial saves and never overwrite the caller’s template', () => {
    const template = Object.freeze({ kind: 'occupied', key: 'previous' });
    const zones = [normalizeZone({ kind: 'lobby' }), normalizeZone({ kind: 'occupied' }, 1)];
    const added = createZoneForStack(zones, 'new', template);
    assert.equal(added.key, 'new');
    assert.equal(added.label, 'Zone B');
    assert.equal(added.floors, 8);
    assert.equal(added.floorHeight, 4.2);
    const saved = normalizeZone(template);
    assert.equal(saved.floors, 12);
    assert.equal(saved.floorHeight, 4);
  });

  test('either mechanical width input initializes the other and explicit zeros survive', () => {
    const first = normalizeZone({ kind: 'mechanical' });
    for (const field of ['barWidthRatio', 'barcodeSpanRatio']) {
      const zone = createZoneForStack([first], 'second', {
        kind: 'mechanical', [field]: 0.32, offsetRatio: 0, taperLeftDeg: 0,
      });
      assert.equal(zone.label, 'Mechanical 2');
      assert.equal(zone.barWidthRatio, 0.32);
      assert.equal(zone.barcodeSpanRatio, 0.32);
      assert.equal(zone.offsetRatio, 0);
      assert.equal(zone.taperLeftDeg, 0);
    }
  });

  test('shrink only the new zone and refuse insertion below the minimum floor height', () => {
    const base = Object.freeze(normalizeZone({ kind: 'occupied', floors: 248, floorHeight: 4 }));
    const first = createZoneForStack([base], 'new', { floors: 10, floorHeight: 5 });
    assert.equal(first.floors, 1);
    assert.equal(first.floorHeight, 5);
    const second = createZoneForStack([base, first], 'last', { kind: 'mechanical' });
    assert.equal(second.floors, 1);
    assert.equal(second.floorHeight, LIMITS.MAX_BUILDING_HEIGHT - base.floors * base.floorHeight - first.floorHeight);
    assert.equal(createZoneForStack([base, first, second], 'extra', {}), null);
  });
});
