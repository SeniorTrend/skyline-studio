import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createBuildingEdits } from '../src/app/buildingEdits.js';
import { createEditorActions } from '../src/app/editorActions.js';
import { createEditorSelection } from '../src/app/editorSelection.js';
import { createSkylineCommands } from '../src/app/skylineCommands.js';
import { createWorkspaceSession } from '../src/app/workspaceSession.js';
import { createBuildingStore } from '../src/buildingStore.js';
import { createDefaultConfig, createWorkspaceStorage } from '../src/storage.js';
import { makeBuilding } from './helpers/fixtures.js';
import { createMockStorage } from './helpers/mockStorage.js';

function fixture(t) {
  const store = createBuildingStore([makeBuilding({ key: 'a' }), makeBuilding({ key: 'b' })]);
  const selection = createEditorSelection(store);
  selection.selectBuilding('a');
  selection.selectZone('z2');
  const commands = createSkylineCommands({ store });
  const frames = [];
  const session = createWorkspaceSession({
    store, workspace: createWorkspaceStorage(createMockStorage()), getConfig: createDefaultConfig,
    historyStorage: { async save() {} }, getSelection: () => selection.buildingKey,
    onRestore: selection.reconcile,
  });
  t.after(session.destroy);
  const services = { selection, store, commands, announce() {} };
  const edits = createBuildingEdits({
    ...services, markBuildingsChanged: session.markBuildingsChanged,
    syncAllViews: () => frames.push(selection.zoneKey),
  });
  const actions = createEditorActions({ ...services, edits });
  return { store, selection, session, edits, actions, frames };
}

describe('building edits and shared selection', () => {
  test('zone keys stay scoped to one building even when a second tower uses the same keys', t => {
    const { selection } = fixture(t);
    selection.selectBuilding('a');
    assert.equal(selection.zoneKey, 'z2');
    selection.selectBuilding('b');
    assert.equal(selection.zoneKey, null);
    selection.selectZone('missing');
    assert.equal(selection.zoneKey, null);
    selection.selectZone('z1');
    selection.selectBuilding('missing');
    assert.equal(selection.buildingKey, null);
    assert.equal(selection.zoneKey, null);
  });

  test('reorder, layer move, undo and redo keep valid keys, removal clears before render', t => {
    const { selection, edits, actions, session, frames, store } = fixture(t);
    edits.addZone('a', 'mechanical');
    actions.onMoveZone('z2', 1);
    assert.equal(store.getByKey('a').zones.at(-1).key, 'z2');
    edits.moveLayer('b', 'background');
    session.undo();
    session.undo();
    assert.equal(selection.zoneKey, 'z2');
    session.redo();
    assert.equal(selection.zoneKey, 'z2');
    actions.onRemoveZone('z2', 'Occupied');
    assert.deepEqual(frames, ['z2', 'z2', 'z2', null]);
    assert.equal(selection.zoneKey, null);
    assert.equal(selection.buildingKey, 'a');
  });

  test('adding through the editor selects the new zone before the first refresh', t => {
    const { selection, edits, frames, store, session } = fixture(t);
    edits.addZone('a', 'occupied', { selectAdded: true });
    const top = store.getByKey('a').zones.at(-1);
    assert.equal(selection.zoneKey, top.key);
    assert.deepEqual(frames, [top.key]);
    session.undo();
    assert.equal(selection.zoneKey, null);
  });

  test('undoing zone creation clears its selection and prevents accidental key reuse', t => {
    const { store, selection, edits, session } = fixture(t);
    edits.addZone('a', 'occupied');
    selection.selectZone(store.getByKey('a').zones.at(-1).key);
    session.undo();
    assert.equal(selection.zoneKey, null);
    assert.equal(session.canUndo(), false);
    session.redo();
    assert.equal(selection.zoneKey, null);
  });

  test('lock blocks all modification paths while visibility and unlocking remain undoable', t => {
    const { store, edits, session, frames, actions } = fixture(t);
    edits.toggleLocked('a');
    const locked = store.getByKey('a');
    actions.onUpdate({ width: 130 });
    assert.equal(edits.nudge(10), false);
    assert.equal(edits.moveLayer('a', 'background'), false);
    assert.equal(edits.rerollName('a'), false);
    assert.equal(edits.addZone('a', 'occupied'), false);
    assert.equal(edits.applyDrag({ type: 'building', buildingKey: 'a', patch: { x: 90 } }), false);
    assert.equal(edits.applyDrag({ type: 'zone', buildingKey: 'a', zoneKey: 'z2', patch: { width: 40 } }), false);
    assert.equal(store.getByKey('a'), locked);
    assert.equal(frames.length, 1);
    edits.toggleHidden('a');
    assert.equal(store.getByKey('a').hidden, true);
    session.undo();
    assert.equal(store.getByKey('a').hidden, false);
    session.undo();
    assert.equal(session.canUndo(), false);
    assert.equal(store.getByKey('a').locked, false);
  });

  test('drag previews produce one undo step, separate from a keyboard nudge', t => {
    const { store, edits, session } = fixture(t);
    session.beginDrag('Move');
    for (const x of [210, 220, 230]) edits.applyDrag({ type: 'building', buildingKey: 'a', patch: { x } });
    session.endDrag(true);
    edits.nudge(1);
    assert.equal(store.getByKey('a').x, 231);
    session.undo();
    assert.equal(store.getByKey('a').x, 230);
    session.undo();
    assert.equal(store.getByKey('a').x, 200);
    assert.equal(session.canUndo(), false);
  });
});
