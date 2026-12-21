import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createBuildingStore } from '../src/buildingStore.js';
import { createEditorActions } from '../src/app/editorActions.js';
import { createSkylineCommands } from '../src/app/skylineCommands.js';
import { createBuildingEdits } from '../src/app/buildingEdits.js';
import { createEditorSelection } from '../src/app/editorSelection.js';
import { makeBuilding } from './helpers/fixtures.js';

function fixture(tower) {
  const store = createBuildingStore([tower]);
  const commands = createSkylineCommands({ store });
  const selection = createEditorSelection(store);
  selection.selectBuilding(tower.key);
  const labels = [];
  const services = { store, commands, selection, announce() {} };
  const edits = createBuildingEdits({
    ...services, markBuildingsChanged: change => labels.push(change.label), syncAllViews() {},
  });
  const actions = createEditorActions({ ...services, edits });
  return { ...services, actions, labels };
}

describe('shared editor actions', () => {
  test('locked, missing and protected edits never record an undo step', () => {
    const tower = makeBuilding();
    const { store, selection, actions, labels } = fixture(tower);
    actions.onMoveZone(tower.zones[0].key, 1);
    actions.onRemoveZone(tower.zones[0].key, 'Lobby');
    actions.onUpdateZone('missing', { floors: 4 });
    actions.onUpdateTaperGroup('missing', { name: 'Missing' });
    actions.onRemoveTaperGroup('missing');
    actions.onAssignTaperGroup('missing');
    store.update(tower.key, { locked: true });
    actions.onAddTaperGroup();
    actions.onUpdate({ width: 105 });
    selection.clear();
    actions.onUpdate({ name: 'missing' });
    assert.deepEqual(labels, []);
    assert.equal(store.getByKey(tower.key).userEdited, false);
  });

  test('one successful edit issues one change, remembers the zone, and preserves nested data', () => {
    const tower = makeBuilding();
    const { store, commands, actions, labels } = fixture(tower);
    actions.onUpdate({ bulkhead: { height: 4 } });
    assert.equal(store.getByKey(tower.key).bulkhead.width, tower.bulkhead.width);
    actions.onAddTaperGroup();
    const group = store.getByKey(tower.key).taperGroups[0];
    actions.onUpdateTaperGroup(group.key, { name: 'Updated' });
    actions.onAssignTaperGroup(group.key);
    actions.onUpdateZone(tower.zones[1].key, { floors: 14 });
    const updated = store.getByKey(tower.key);
    assert.ok(updated.userEdited);
    assert.equal(updated.zones[1].taperGroupKey, group.key);
    assert.equal(updated.zones[1].floors, 14);
    assert.equal(labels.length, 5);
    assert.equal(commands.addInheritedZone(tower.key, 'occupied').zone.floors, 14);
  });
});
