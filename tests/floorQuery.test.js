import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { describeFloor } from '../src/building/floorQuery.js';
import { normalizeBuilding } from '../src/buildingSchema.js';
import { zoneSummaries } from '../src/building/zoneHierarchy.js';

describe('Physical floor reports', () => {
  const tower = normalizeBuilding({
    key: 'sample', name: 'Sample', width: 54,
    zones: [
      { kind: 'lobby', floorHeight: 8 },
      { kind: 'occupied', floors: 61, floorHeight: 4 },
      { key: 'plant', kind: 'mechanical', label: 'Plant', floors: 2, floorHeight: 5.5 },
      { kind: 'occupied', floors: 6, floorHeight: 4, taperLeftDeg: 5 },
    ],
    bulkhead: { integrateEquilateral: true, integratedFloors: 3 },
  });

  test('63/F follows the same numbering as Zones and includes mechanical storeys', () => {
    assert.equal(describeFloor(tower, 1).zoneKind, 'lobby');
    assert.equal(describeFloor(tower, 62).zoneKind, 'occupied');
    assert.equal(zoneSummaries(tower).find(row => row.key === 'plant').floors, 'Floors 63–64');
    const report = describeFloor(tower, 63);
    assert.equal(report.buildingKey, 'sample');
    assert.equal(report.zoneKey, 'plant');
    assert.equal(report.zoneLabel, 'Plant');
    assert.equal(report.zoneKind, 'mechanical');
    assert.equal(report.units, 'm');
    assert.equal(report.yBottom, 252);
    assert.equal(report.yTop, 257.5);
    assert.equal(report.height, 5.5);
    assert.equal(describeFloor(tower, 64).zoneKind, 'mechanical');
    assert.equal(describeFloor(tower, 65).zoneKind, 'occupied');
  });

  test('uses solved edges inside a taper and an integrated crown without counting the bulkhead', () => {
    for (const number of [65, 70]) {
      const report = describeFloor(tower, number);
      const floor = tower.floors[number - 1];
      for (const field of ['xLeft', 'xRight', 'width', 'topLeft', 'topRight']) {
        assert.equal(report[field], floor[field]);
      }
      assert.ok(report.topLeft > report.xLeft);
      assert.equal(report.inIntegratedCrown, number === 70);
    }
    assert.equal(describeFloor(tower, 70).yTop, tower.height);
    for (const number of [-1, 0, 1.5, 71, NaN, Infinity]) {
      assert.throws(() => describeFloor(tower, number), RangeError);
    }
  });

  test('identifies an unknown imported kind even when resolved as occupied', () => {
    const building = normalizeBuilding({ zones: [{ kind: 'other' }] });
    assert.equal(describeFloor(building, 1).unknownKind, 'other');
  });
});
