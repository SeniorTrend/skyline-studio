import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { createTimeline } from '../src/history/timeline.js';
import { createHistoryStorage } from '../src/history/historyStorage.js';
import { makeBuilding } from './helpers/fixtures.js';

describe('DAG-ready timeline engine (src/history/timeline.js)', () => {
  test('supports linear record, undo, redo, and jumpTo across nodes', () => {
    const b1 = makeBuilding({ key: 'b1', x: 100, width: 40, height: 120 });
    const b2 = makeBuilding({ key: 'b2', x: 200, width: 44, height: 180 });
    const tl = createTimeline({ initialBuildings: [b1] });

    assert.equal(tl.canUndo(), false);
    assert.equal(tl.canRedo(), false);

    const n1 = tl.record('Add Tower B', [b1, b2], { selectedBuildingKey: 'b2' });
    const b2Moved = { ...b2, x: 260 };
    const n2 = tl.record('Move Tower B', [b1, b2Moved], { selectedBuildingKey: 'b2' });

    assert.equal(tl.canUndo(), true);
    assert.equal(tl.canRedo(), false);

    const u1 = tl.undo();
    assert.equal(u1.node.key, n1.key);
    assert.equal(u1.buildings.length, 2);
    assert.equal(u1.buildings[1].x, 200);
    assert.equal(tl.canRedo(), true);

    const u0 = tl.undo();
    assert.equal(u0.buildings.length, 1);
    assert.equal(tl.canUndo(), false);

    const r1 = tl.redo();
    assert.equal(r1.buildings.length, 2);
    assert.equal(r1.buildings[1].x, 200);

    const jumped = tl.jumpTo(n2.key);
    assert.equal(jumped.buildings[1].x, 260);
  });

  test('coalesces slider/drag mutations inside beginTransaction / commitTransaction into 1 node', () => {
    const b1 = makeBuilding({ key: 'b1', x: 100, width: 40, height: 120 });
    const tl = createTimeline({ initialBuildings: [b1] });

    tl.beginTransaction('Drag Tower');
    tl.record('Drag step 1', [{ ...b1, x: 110 }]);
    tl.record('Drag step 2', [{ ...b1, x: 125 }]);
    tl.commitTransaction([{ ...b1, x: 150 }], { selectedBuildingKey: 'b1' });

    assert.equal(tl.getEntries().length, 2); // root + 1 committed drag node
    const undone = tl.undo();
    assert.equal(undone.buildings[0].x, 100);
  });

  test('preserves DAG branch node when editing after undo and supports jumpTo across branches via LCA', () => {
    const b1 = makeBuilding({ key: 'b1', x: 100, width: 40, height: 120 });
    const tl = createTimeline({ initialBuildings: [b1] });

    const branchA = tl.record('Move Left', [{ ...b1, x: 60 }]);
    tl.undo();
    const branchB = tl.record('Move Right', [{ ...b1, x: 180 }]);

    // Jump from branchB back to branchA via LCA (root)
    const atA = tl.jumpTo(branchA.key);
    assert.equal(atA.buildings[0].x, 60);

    const atB = tl.jumpTo(branchB.key);
    assert.equal(atB.buildings[0].x, 180);
  });

  test('compact() truncates older history into a new root checkpoint and round-trips via serialize/hydrate', () => {
    const b1 = makeBuilding({ key: 'b1', x: 100, width: 40, height: 120 });
    const tl = createTimeline({ initialBuildings: [b1] });
    for (let i = 1; i <= 10; i++) {
      tl.record(`Step ${i}`, [{ ...b1, x: 100 + i * 10 }]);
    }
    assert.equal(tl.getEntries().length, 11);

    tl.compact(4);
    assert.ok(tl.getEntries().length <= 5);
    assert.equal(tl.getCurrentBuildings()[0].x, 200);

    const serialized = tl.serialize();
    const tl2 = createTimeline({ initialBuildings: [] });
    tl2.hydrate(serialized);
    assert.equal(tl2.getCurrentBuildings()[0].x, 200);
    assert.equal(tl2.undo().buildings[0].x, 190);
  });
});

describe('semi-persistent historyStorage integration (mock adapter)', () => {
  test('saves, reloads, and clears per-savefile history cleanly', async () => {
    const backing = new Map();
    const adapter = {
      get: async (k) => backing.get(k) ?? null,
      set: async (k, v) => { backing.set(k, v); },
      delete: async (k) => { backing.delete(k); },
      clear: async () => { backing.clear(); },
    };
    const storage = createHistoryStorage({ adapter });

    const b1 = makeBuilding({ key: 'b1', x: 100, width: 40, height: 120 });
    const tl = createTimeline({ initialBuildings: [b1] });
    tl.record('Shift X', [{ ...b1, x: 145 }]);

    await storage.save('save-1', tl.serialize());
    const persisted = backing.get('save-1');
    assert.equal(persisted.headId, tl.getHeadKey());
    assert.equal(persisted.nodes[0].id, persisted.rootId);
    assert.equal(persisted.nodes[0].snapshot[0].id, 'b1');
    assert.equal(persisted.nodes[1].parentId, persisted.rootId);
    assert.deepEqual(persisted.nodes[0].childIds, [persisted.headId]);
    const loaded = await storage.load('save-1');
    assert.ok(loaded);

    const restored = createTimeline({ initialBuildings: [] });
    restored.hydrate(loaded);
    assert.equal(restored.getCurrentBuildings()[0].x, 145);
    assert.equal(restored.undo().buildings[0].x, 100);

    await storage.clearSave('save-1');
    assert.equal(await storage.load('save-1'), null);
  });
});
