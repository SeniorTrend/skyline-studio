import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createBuildingStore } from '../src/buildingStore.js';
import { createEditorActions } from '../src/app/editorActions.js';
import { createSkylineCommands } from '../src/app/skylineCommands.js';
import { makeBuilding } from './helpers/fixtures.js';

describe('shared editor actions', () => {
  test('locked, missing and protected edits never record an undo step', () => {
    const tower = makeBuilding();
    const store = createBuildingStore([tower]);
    const selection = { buildingKey: tower.key, zoneKey: null };
    const labels = [];
    const actions = createEditorActions({
      store, selection, commands: createSkylineCommands({ store }),
      onEdit: label => labels.push(label), announce() {},
    });
    actions.onMoveZone(tower.zones[0].key, 1);
    actions.onRemoveZone(tower.zones[0].key, 'Lobby');
    actions.onUpdateZone('missing', { floors: 4 });
    store.update(tower.key, { locked: true });
    actions.onAddTaperGroup();
    actions.onUpdate({ width: 105 });
    selection.buildingKey = null;
    actions.onUpdate({ name: 'missing' });
    assert.deepEqual(labels, []);
    assert.equal(store.getByKey(tower.key).userEdited, false);
  });

  test('one successful edit issues one change, remembers the zone, and preserves nested data', () => {
    const tower = makeBuilding();
    const store = createBuildingStore([tower]);
    const commands = createSkylineCommands({ store });
    const labels = [];
    const actions = createEditorActions({
      store, commands, selection: { buildingKey: tower.key, zoneKey: null },
      onEdit: label => labels.push(label), announce() {},
    });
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
