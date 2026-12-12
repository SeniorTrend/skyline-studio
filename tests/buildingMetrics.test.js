import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  computeBuildingMetrics,
  createBuildingStore,
  hitTestBuildings,
  normalizeBuilding,
} from '../src/model.js';

describe('computeBuildingMetrics (CTBUH-style building information)', () => {
  test('distinguishes architecturalHeight, tip, roof, topFloor, and floor counts with/without mechanical', () => {
    const b = normalizeBuilding({
      key: 'm-1',
      x: 100,
      width: 50,
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8.0 },
        { key: 'z2', kind: 'occupied', floors: 10, floorHeight: 4.0 },
        { key: 'z3', kind: 'mechanical', floors: 2, floorHeight: 6.0 },
        { key: 'z4', kind: 'occupied', floors: 5, floorHeight: 4.0 },
      ],
      bulkhead: { height: 12.0, width: 20, offsetRatio: 0.5 },
    });

    const m = computeBuildingMetrics(b);
    // Roof = 8 + 40 + 12 + 20 = 80 m; Bulkhead = 12 m => Tip = 92 m
    assert.equal(m.roof, 80);
    assert.equal(m.architecturalHeight, 80);
    assert.equal(m.tip, 92);
    // Topmost occupied floor spans [76, 80] => CTBUH highest occupied floor slab is 76 m
    assert.equal(m.topFloor, 76);
    assert.equal(m.floorCountInclMech, 18);
    assert.equal(m.floorCountExclMech, 16);
  });

  test('ignores mechanical zone at the roof when computing topFloor', () => {
    const b = normalizeBuilding({
      key: 'm-2',
      x: 100,
      width: 40,
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8.0 },
        { key: 'z2', kind: 'occupied', floors: 10, floorHeight: 4.0 },
        { key: 'z3', kind: 'mechanical', floors: 1, floorHeight: 10.0 },
      ],
      bulkhead: { height: 6.0, width: 14, offsetRatio: 0.5 },
    });

    const m = computeBuildingMetrics(b);
    // Roof = 58 m, Tip = 64 m, topmost occupied floor spans [44, 48] => topFloor = 44 m
    assert.equal(m.roof, 58);
    assert.equal(m.tip, 64);
    assert.equal(m.topFloor, 44);
    assert.equal(m.floorCountInclMech, 12);
    assert.equal(m.floorCountExclMech, 11);
  });
});

describe('Site Width lot boundary and per-zone / lobby independent widths', () => {
  test('lobby can be narrower than upper floors (One Taikoo Place undercut) and hit-testing respects narrow lobby', () => {
    const b = normalizeBuilding({
      key: 'otp-1',
      x: 100,
      width: 60, // Site Width
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 10.0, width: 24, offsetRatio: 0.5 },
        { key: 'z2', kind: 'occupied', floors: 20, floorHeight: 4.0, width: 60, offsetRatio: 0.5 },
      ],
    });

    const lobbyZm = b.zoneGeometries[0];
    const upperZm = b.zoneGeometries[1];
    assert.equal(lobbyZm.width, 24);
    assert.equal(lobbyZm.xLeft, 118); // 100 + (60 - 24) * 0.5
    assert.equal(lobbyZm.xRight, 142);
    assert.equal(upperZm.width, 60);
    assert.equal(upperZm.xLeft, 100);
    assert.equal(upperZm.xRight, 160);

    // Clicking in the undercut void at ground level (x=105, y=5) misses the building
    assert.equal(hitTestBuildings([b], 105, 5), null);
    // Clicking the recessed lobby core (x=130, y=5) hits
    assert.equal(hitTestBuildings([b], 130, 5)?.key, 'otp-1');
    // Clicking the overhanging upper tower (x=105, y=40) hits
    assert.equal(hitTestBuildings([b], 105, 40)?.key, 'otp-1');
  });

  test('widening Site Width does NOT enlarge existing lobby or zones, while shrinking clamps them', () => {
    const store = createBuildingStore([
      {
        key: 'site-1',
        x: 100,
        width: 50,
        zones: [
          { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8.0, width: 30, offsetRatio: 0.5 },
          { key: 'z2', kind: 'occupied', floors: 15, floorHeight: 4.0, width: 50, offsetRatio: 0.5 },
        ],
      },
    ]);

    // Enlarge Site Width 50 -> 80: lobby stays 30, upper zone stays 50
    const widened = store.update('site-1', { width: 80 });
    assert.equal(widened.width, 80);
    assert.equal(widened.zones[0].width, 30);
    assert.equal(widened.zones[1].width, 50);

    // Shrink Site Width 80 -> 36 (unlocked): lobby stays 30, upper zone clamps 50 -> 36
    const shrunk = store.update('site-1', { siteWidthLocked: false, width: 36 });
    assert.equal(shrunk.width, 36);
    assert.equal(shrunk.zones[0].width, 30);
    assert.equal(shrunk.zones[1].width, 36);
  });

  test('legacy buildings without zone.width default each zone to building.width for backward compatibility', () => {
    const legacy = normalizeBuilding({
      key: 'leg-1',
      x: 200,
      width: 44,
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8.0 },
        { key: 'z2', kind: 'occupied', floors: 15, floorHeight: 4.0 },
      ],
    });
    assert.equal(legacy.zones[0].width, 44);
    assert.equal(legacy.zones[1].width, 44);
    assert.equal(legacy.zoneGeometries[0].xLeft, 200);
    assert.equal(legacy.zoneGeometries[0].xRight, 244);
  });
});
