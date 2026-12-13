import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createBuildingStore } from '../src/buildingStore.js';
import { createTimeline } from '../src/history/timeline.js';
import { createDefaultConfig, createWorkspaceStorage, exportSavefileToJson } from '../src/storage.js';
import { createMockStorage } from './helpers/mockStorage.js';

function setup() {
  const workspace = createWorkspaceStorage(createMockStorage());
  const first = workspace.createSave({ name: 'A', buildings: [{ key: 'one', x: 40 }], config: createDefaultConfig() });
  const store = createBuildingStore(first.buildings);
  return { workspace, first, store };
}

describe('workspace edits', () => {
  test('a drag is one undo step and its restored result survives JSON round trip', () => {
    const { store, workspace } = setup();
    const timeline = createTimeline({ initialBuildings: store.getAll() });
    timeline.beginTransaction('Move');
    for (const x of [52, 55, 73]) store.update('one', { x });
    timeline.commitTransaction(store.getAll());
    store.replaceAll(timeline.undo().buildings);
    assert.equal(store.getByKey('one').x, 40);
    assert.equal(timeline.canUndo(), false);
    store.replaceAll(timeline.redo().buildings);
    workspace.saveActiveSnapshot({ buildings: store.getAll(), config: createDefaultConfig() });
    const restored = workspace.importSaveFromJsonText(exportSavefileToJson(workspace.getActiveSave()));
    assert.equal(restored.buildings[0].x, 73);
  });
});

import { createWorkspaceSession } from '../src/app/workspaceSession.js';

function sessionFixture() {
  const { workspace, first, store } = setup();
  const pending = new Map();
  const saved = new Map();
  const session = createWorkspaceSession({
    workspace, store, getConfig: createDefaultConfig,
    historyStorage: {
      load(key) {
        const deferred = Promise.withResolvers();
        pending.set(key, deferred);
        return deferred.promise;
      },
      async save(key, history) { saved.set(key, history); },
    },
  });
  return { session, workspace, store, first, pending, saved };
}

describe('workspace session transitions', () => {
  test('camera-only changes flush on switch without creating history or saving manual edits', t => {
    const { workspace, store } = setup();
    const config = createDefaultConfig();
    config.camera = { zoom: 1.5, offsetX: 15, offsetY: 0 };
    const session = createWorkspaceSession({ workspace, store, getConfig: () => config, historyStorage: {} });
    t.after(session.destroy);
    session.scheduleAutosave();
    session.flushAutosave();
    assert.deepEqual(workspace.getActiveSave().config.camera, config.camera);
    assert.equal(session.canUndo(), false);
    session.setAutosave(false);
    config.camera = { ...config.camera, offsetX: 22 };
    session.scheduleAutosave();
    session.flushAutosave();
    assert.equal(workspace.getActiveSave().config.camera.offsetX, 15);
    assert.equal(session.hasManualEdits(), true);
  });

  test('late restore cannot replace a different document or its first edit', async (t) => {
    const { session, first, pending, workspace, store } = sessionFixture();
    t.after(session.destroy);
    const loading = session.load(first);
    const second = workspace.createSave({ name: 'B', buildings: [], config: createDefaultConfig() });
    const switching = session.load(second);
    store.add({ name: 'Only in B' });
    session.markBuildingsChanged();
    pending.get(second.key).resolve(null);
    pending.get(first.key).resolve(createTimeline({ initialBuildings: first.buildings }).serialize());
    await Promise.all([loading, switching]);
    session.undo();
    assert.deepEqual(store.getAll(), []);
    session.redo();
    assert.equal(store.getAll()[0].name, 'Only in B');
  });

  test('a single gesture persists one undo step, flushes on switch and restores after reload', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, first, pending, store, saved, workspace } = sessionFixture();
    t.after(session.destroy);
    const loading = session.load(first);
    pending.get(first.key).resolve(null);
    await loading;
    session.beginDrag('Move');
    for (const x of [58, 60]) {
      store.update('one', { x });
      session.markBuildingsChanged({ recordHistory: false });
    }
    session.endDrag(true);
    session.flushAutosave();
    const second = workspace.createSave({ name: 'B', buildings: [], config: createDefaultConfig() });
    const switching = session.load(second);
    assert.equal(session.canUndo(), false);
    pending.get(second.key).resolve(null);
    await switching;
    t.mock.timers.tick(1000);
    assert.deepEqual(workspace.getActiveSave().buildings, []);
    const returning = session.load(workspace.setActiveSave(first.key));
    pending.get(first.key).resolve(saved.get(first.key));
    await returning;
    assert.equal(store.getByKey('one').x, 60);
    session.undo();
    assert.equal(store.getByKey('one').x, 40);
    assert.equal(session.canUndo(), false);
    t.mock.timers.tick(400);
    assert.equal(workspace.getActiveSave().buildings[0].x, 40);
  });

  test('manual mode and disposal cancel delayed saves', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, store, workspace } = sessionFixture();
    store.update('one', { x: 99 });
    session.markBuildingsChanged();
    session.setAutosave(false);
    t.mock.timers.tick(1000);
    assert.equal(workspace.getActiveSave().buildings[0].x, 40);
    assert.ok(session.hasManualEdits());
    session.setAutosave(true);
    store.update('one', { x: 130 });
    session.markBuildingsChanged();
    session.destroy();
    t.mock.timers.tick(1000);
    assert.equal(workspace.getActiveSave().buildings[0].x, 99);
  });
});

test('history for an older snapshot of the same file cannot overwrite the last save', async t => {
  const { session, first, store, pending } = sessionFixture();
  t.after(session.destroy);
  const timeline = createTimeline({ initialBuildings: first.buildings });
  timeline.record('Abandoned edit', [{ ...first.buildings[0], x: 92 }]);
  const loaded = session.load(first);
  pending.get(first.key).resolve(timeline.serialize());
  await loaded;
  assert.equal(session.canUndo(), false);
  assert.equal(store.getByKey('one').x, 40);
});

test('failed history reads report the error and keep the loaded skyline usable', async t => {
  const { workspace, store, first } = setup();
  const errors = [];
  const session = createWorkspaceSession({
    workspace, store, getConfig: createDefaultConfig,
    onError: message => errors.push(message),
    historyStorage: { async load() { throw new Error('Storage unavailable'); } },
  });
  t.after(session.destroy);
  await session.load(first);
  assert.deepEqual(errors, ['Could not restore undo history.']);
  assert.equal(store.getByKey('one').x, 40);
  assert.equal(session.canUndo(), false);
});
