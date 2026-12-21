import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceStorage, exportSavefileToJson } from '../src/storage.js';
import { createBuildingStore } from '../src/buildingStore.js';
import { resolveInheritedZoneSpec } from '../src/buildingSchema.js';
import { normalizeSavefile, readSkylineDocument } from '../src/storage/document.js';
import { LIMITS } from '../src/constants.js';
import { createMockStorage } from './helpers/mockStorage.js';

const save = {
  format: 'skyline-canvas-save',
  name: 'Alternating tiers',
  buildings: [{
    id: 'sample',
    width: 64,
    bulkhead: { width: 10, height: 6 },
    taperGroups: [{ id: 'profile', taperLeftDeg: -3, taperRightDeg: -3 }],
    zones: [
      { id: 'base', kind: 'lobby', floors: 1, floorHeight: 8 },
      { id: 'tier', kind: 'occupied', floors: 4, width: 50, taperGroupId: 'profile' },
      { id: 'band', kind: 'mechanical', followBelow: true, taperLeftDeg: 0, taperRightDeg: 0 },
    ],
  }],
};

describe('Authored documents and resolved geometry', () => {
  test('renaming a zone at the ceiling preserves every floor through v1 export and reload', () => {
    const store = createBuildingStore([{ key: 'tower', zones: [
      { key: 'base', kind: 'lobby', floors: 1, floorHeight: 5.1 },
      { key: 'mid', kind: 'occupied', floors: 3, floorHeight: 3.3 },
      { key: 'top', kind: 'occupied', floors: 197, floorHeight: 5 },
    ] }]);
    const before = store.getByKey('tower');
    const edited = store.updateZone('tower', 'mid', { label: 'South' });
    assert.equal(edited.height, LIMITS.MAX_BUILDING_HEIGHT);
    assert.deepEqual(edited.floors, before.floors.map(floor => {
      if (floor.zoneKey === 'mid') return { ...floor, zoneLabel: 'South' };
      return floor;
    }));
    const savefile = normalizeSavefile({ buildings: [edited], config: { randomConfig: { seed: '123456789' } } });
    const restored = readSkylineDocument(exportSavefileToJson(savefile));
    assert.deepEqual(restored.buildings, [edited]);
  });

  test('an explicit vertical band survives round trips, a new one inherits solved angles', () => {
    const workspace = createWorkspaceStorage(createMockStorage());
    const imported = workspace.importSaveFromJsonText(JSON.stringify(save));
    const serialized = JSON.parse(exportSavefileToJson(imported)).buildings[0];
    assert.equal(serialized.id, 'sample');
    assert.equal(serialized.zones[1].taperGroupId, 'profile');
    for (const field of ['floors', 'zoneGeometries', 'height', 'selectedBuildingKey']) {
      assert.equal(Object.hasOwn(serialized, field), false);
    }

    const store = createBuildingStore(imported.buildings);
    const loaded = store.getByKey('sample');
    assert.deepEqual(loaded.zoneGeometries.map(z => z.taperLeftDeg), [0, -3, 0]);
    const building = store.removeZone('sample', 'band');
    const spec = resolveInheritedZoneSpec({ building, kind: 'mechanical' });
    const next = store.addZone('sample', spec);
    assert.deepEqual(next.zoneGeometries.map(z => z.taperLeftDeg), [0, -3, -3]);
    assert.equal(next.zones.at(-1).taperGroupKey, null);
    assert.equal(loaded.zones.at(-1).taperLeftDeg, 0);
  });

  test('partial edits preserve sibling properties and previous snapshots', () => {
    const workspace = createWorkspaceStorage(createMockStorage());
    const imported = workspace.importSaveFromJsonText(JSON.stringify(save));
    const store = createBuildingStore(imported.buildings);
    const original = store.getByKey('sample');
    const before = structuredClone(original);
    store.update('sample', { bulkhead: { height: 7 } });
    store.updateZone('sample', 'band', { barWidthRatio: 0.4 });
    const changed = store.updateTaperGroup('sample', 'profile', { name: 'Renamed' });
    assert.deepEqual(original, before);
    assert.deepEqual(changed.bulkhead, { ...before.bulkhead, height: 7 });
    assert.deepEqual(changed.zones[2], { ...before.zones[2], barWidthRatio: 0.4, barcodeSpanRatio: 0.4 });
    assert.deepEqual(changed.taperGroups[0], { ...before.taperGroups[0], name: 'Renamed' });
    assert.equal(imported.buildings[0].bulkhead.height, 6);
  });
});

describe('In-memory skyline reader', () => {
  test('resolves the active document in a workspace without serializing computed floors', () => {
    const workspace = {
      format: 'skyline-canvas-workspace',
      activeSaveId: 'second',
      saves: [{ id: 'first', buildings: [] }, { ...save, id: 'second' }],
    };
    const result = readSkylineDocument(JSON.stringify(workspace));
    assert.equal(result.key, 'second');
    assert.equal(result.buildings[0].floors.length, 6);
    assert.deepEqual(result.buildings[0].zoneGeometries.map(z => z.taperLeftDeg), [0, -3, 0]);
    assert.deepEqual(result.buildings, readSkylineDocument(JSON.stringify(save)).buildings);
  });

  test('preserves import diagnostics and rejects workspaces without a save', () => {
    assert.throws(() => readSkylineDocument('{'), { errorCode: 'truncated' });
    const empty = { format: 'skyline-canvas-workspace', saves: [] };
    assert.throws(() => readSkylineDocument(JSON.stringify(empty)), { errorCode: 'invalid' });
  });
});
