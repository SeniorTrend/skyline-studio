import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, createBuildingStore, resolveInheritedZoneSpec } from '../src/model.js';
import { createSkylineCommands } from '../src/app/skylineCommands.js';
import { createUiPrefsStore } from '../src/uiPrefs.js';
import { createMockStorage } from './helpers/mockStorage.js';

const lobby = { kind: 'lobby', floors: 2, floorHeight: 6, width: 60, offsetRatio: 1 };
const occupied = { kind: 'occupied', floors: 7, floorHeight: 4.5, width: 54.3, taperLeftDeg: -3, taperRightDeg: -3 };
const mechanical = { kind: 'mechanical', floors: 1, floorHeight: 5.5, width: 56.5, followBelow: true };

function setup(width, zones) {
  const store = createBuildingStore([{ key: 'tower', x: 0, width, zones }]);
  const uiPrefs = createUiPrefsStore(createMockStorage());
  const commands = createSkylineCommands({ store, uiPrefs });
  const add = kind => commands.addInheritedZone('tower', kind).zone;
  return { store, commands, uiPrefs, add };
}

describe('Inheritance by zone kind', () => {
  test('mechanical zones continue the occupied flare even after a vertical mechanical zone', () => {
    const { store, add } = setup(64, [lobby, occupied, mechanical]);
    for (let cycle = 0; cycle < 3; cycle++) {
      const tier = add('occupied');
      assert.deepEqual([tier.width, tier.taperLeftDeg, tier.taperRightDeg, tier.followBelow], [54.3, -3, -3, false]);
      const belt = add('mechanical');
      assert.deepEqual([belt.taperLeftDeg, belt.taperRightDeg, belt.followBelow], [-3, -3, true]);
      const [below, above] = store.getByKey('tower').zoneGeometries.slice(-2);
      assert.ok(above.topWidth > above.width);
      assert.deepEqual([above.baseLeft, above.baseRight], [below.topLeft, below.topRight]);
    }
  });

  test('first mechanical band joins the actual top and copies both angles unless disabled', () => {
    for (const inheritTapering of [true, false]) {
      const { store, uiPrefs, add } = setup(100, [lobby, { ...occupied, taperRightDeg: 5 }]);
      uiPrefs.update({ defaults: { inheritTapering } });
      const band = add('mechanical');
      assert.deepEqual([band.taperLeftDeg, band.taperRightDeg], inheritTapering ? [-3, 5] : [0, 0]);
      if (inheritTapering) {
        const [below, above] = store.getByKey('tower').zoneGeometries.slice(-2);
        assert.deepEqual([above.baseLeft, above.baseRight], [below.topLeft, below.topRight]);
        assert.ok(above.topLeft < above.baseLeft && above.topRight < above.baseRight);
      }
    }
  });

  test('alternating bands follow later edits to their inherited angle set', () => {
    const { store, add, uiPrefs } = setup(100, [lobby, mechanical, occupied]);
    const tower = store.addTaperGroup('tower', { key: 'upper', mode: 'angle', taperLeftDeg: 1 });
    for (const zone of tower.zones.slice(1)) {
      store.updateZone('tower', zone.key, { taperGroupKey: 'upper' });
    }
    add('mechanical');
    add('occupied');
    add('mechanical');
    const edited = store.updateTaperGroup('tower', 'upper', { taperLeftDeg: 2 });
    for (const zone of edited.zoneGeometries.slice(1)) {
      assert.equal(zone.taperLeftDeg, 2);
      assert.equal(zone.taperStartIndex, 1);
    }
    uiPrefs.update({ defaults: { inheritTapering: false } });
    assert.equal(add('mechanical').taperGroupKey, null);
  });

  test('mechanical bands copy solved angles without extending a target-width Taper Set', () => {
    const { store, add } = setup(100, [lobby, occupied]);
    store.addTaperGroup('tower', { name: 'Slope', mode: 'targetTopWidth', targetTopWidth: 45 });
    const building = store.getByKey('tower');
    store.updateZone('tower', building.zones[1].key, { taperGroupKey: building.taperGroups[0].key });
    const below = store.getByKey('tower').zoneGeometries.at(-1);
    const band = add('mechanical');
    assert.equal(band.taperGroupKey, null);
    assert.ok(below.taperLeftDeg > 0);
    assert.deepEqual([band.taperLeftDeg, band.taperRightDeg], [below.taperLeftDeg, below.taperRightDeg]);
  });

  test('floor settings, setbacks and asymmetric taper can be inherited independently', () => {
    const { store } = setup(100, [lobby, { ...occupied, taperRightDeg: -1 }, { ...mechanical, width: 74, followBelow: false }]);
    const building = store.getByKey('tower');
    for (const inheritSetbacks of [false, true]) {
      for (const inheritTapering of [false, true]) {
        const spec = resolveInheritedZoneSpec({
          building, defaults: { inheritLastZone: false, occupiedFloors: 3, inheritSetbacks, inheritTapering },
        });
        assert.equal(spec.floors, 3);
        assert.equal(spec.width, inheritSetbacks ? 54.3 : 74);
        assert.deepEqual([spec.taperLeftDeg, spec.taperRightDeg], inheritTapering ? [-3, -1] : [0, 0]);
      }
    }
  });

  test('only matching local Taper Sets carry over and removed sets stay removed', () => {
    const { store, commands, uiPrefs, add } = setup(100, [lobby, occupied]);
    store.addTaperGroup('tower', { name: 'Slope' });
    const building = store.getByKey('tower');
    const group = building.taperGroups[0].key;
    store.updateZone('tower', building.zones[1].key, { taperGroupKey: group });
    assert.equal(add('occupied').taperGroupKey, group);
    const globalTemplate = uiPrefs.get().lastZoneGlobal.occupied;
    assert.equal(globalTemplate.taperGroupKey, undefined);
    assert.equal(globalTemplate.width, undefined);
    const other = store.add({ zones: [lobby], width: 100, taperGroups: building.taperGroups });
    const inherited = commands.addInheritedZone(other.key, 'occupied').zone;
    assert.equal(inherited.taperGroupKey, null);
    assert.equal(inherited.taperLeftDeg, -3);
    store.removeTaperGroup('tower', group);
    assert.equal(add('occupied').taperGroupKey, null);
  });

  test('inherited overhangs still respect structural bearing and site limits', () => {
    const { store, uiPrefs, add } = setup(100, [
      lobby,
      { ...occupied, width: 30, offsetRatio: 0 },
      { ...mechanical, width: 20, offsetRatio: 1, followBelow: false },
    ]);
    uiPrefs.update({ defaults: { allowInheritedOverhangs: true } });
    add('occupied');
    const [below, above] = store.getByKey('tower').zoneGeometries.slice(-2);
    assert.ok(above.baseRight - below.topLeft >= LIMITS.MIN_BEARING_OVERLAP);
    assert.ok(above.topLeft >= 0 && above.topRight <= 100);
  });

  test('reverse steps can repeat across an intervening zone only with overhangs enabled', () => {
    for (const allowInheritedOverhangs of [false, true]) {
      const middle = { ...occupied, width: 60, offsetRatio: 0.75, taperLeftDeg: 0, taperRightDeg: 0 };
      const upper = { ...mechanical, width: 80, offsetRatio: 0, followBelow: false };
      const { store, uiPrefs, add } = setup(100, [lobby, middle, upper, middle]);
      uiPrefs.update({ defaults: { allowInheritedOverhangs } });
      add('mechanical');
      const spans = store.getByKey('tower').zoneGeometries.map(zone => [zone.baseLeft, zone.baseRight]);
      assert.deepEqual(spans.slice(0, 3), [[40, 100], [30, 90], [0, 80]]);
      assert.deepEqual(spans.at(-1), allowInheritedOverhangs ? [0, 80] : [30, 90]);
    }
  });
});

import { normalizeZone, normalizeBulkhead, normalizeTaperGroup, resolveInheritedZoneWidthAndAlign } from '../src/buildingSchema.js';
import { resolveZoneHorizontalEnvelope } from '../src/buildingGeometry.js';

test('missing offsets center a zone while explicit zero stays left across normalization and inheritance', () => {
  for (const [offsetRatio, expected] of [[null, 0.5], [undefined, 0.5], [NaN, 0.5], [0, 0], ['0.25', 0.25]]) {
    const zone = { width: 40, offsetRatio };
    assert.equal(normalizeZone(zone).offsetRatio, expected);
    assert.equal(resolveZoneHorizontalEnvelope(zone, { baseWidth: 80 }).xLeft, 40 * expected);
    const placement = resolveInheritedZoneWidthAndAlign({
      building: { width: 80 }, lastCreatedZone: zone, allowOverhangs: true,
    });
    assert.equal(placement.offsetRatio, expected);
  }
});

test('blank taper and crown inputs retain defaults while explicit zero overrides them', () => {
  const crown = integratedFloors => normalizeBulkhead(
    { integrateEquilateral: true, integratedFloors }, 80, 200, { floors: 20, floorHeight: 4 }
  );
  for (const blank of [null, undefined, '', 'invalid']) {
    const group = normalizeTaperGroup({ taperLeftDeg: blank, targetTopWidth: blank });
    assert.equal(group.taperLeftDeg, 1);
    assert.equal(group.targetTopWidth, 24);
    assert.ok(crown(blank).integratedFloors > 0);
  }
  assert.equal(crown(0).integratedFloors, 0);
  assert.equal(normalizeTaperGroup({ taperLeftDeg: 0 }).taperLeftDeg, 0);
});
