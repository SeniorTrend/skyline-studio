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
  test('alternating flared occupied and vertical mechanical zones keep their own settings', () => {
    const { store, add } = setup(64, [lobby, occupied, mechanical]);
    for (let cycle = 0; cycle < 3; cycle++) {
      const tier = add('occupied');
      assert.deepEqual([tier.width, tier.taperLeftDeg, tier.taperRightDeg, tier.followBelow], [54.3, -3, -3, false]);
      const belt = add('mechanical');
      assert.deepEqual([belt.taperLeftDeg, belt.taperRightDeg, belt.followBelow], [0, 0, true]);
      const [below, above] = store.getByKey('tower').zoneGeometries.slice(-2);
      assert.deepEqual([above.baseLeft, above.baseRight], [below.topLeft, below.topRight]);
    }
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
