import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { LIMITS } from '../src/constants.js';
import { createBuildingStore, createSeededRng } from '../src/model.js';
import { createUiPrefsStore } from '../src/uiPrefs.js';
import { createSkylineCommands } from '../src/app/skylineCommands.js';
import { createMockStorage } from './helpers/mockStorage.js';

describe('headless skylineCommands', () => {
  test('lock changes take effect even after an action was requested', () => {
    const store = createBuildingStore([{ key: 'tower', name: 'Keep me', height: 175 }]);
    const commands = createSkylineCommands({ store });
    store.update('tower', { locked: true });
    assert.equal(commands.getSelectionAvailability('tower').canEdit, false);
    assert.equal(commands.getSelectionAvailability('tower').canCopy, true);
    assert.equal(commands.getSelectionAvailability('missing').canCopy, false);
    assert.ok(commands.copyBuilding('tower').ok);
    assert.equal(commands.cutBuilding('tower').ok, false);
    assert.equal(commands.getClipboard().mode, 'copy');
    assert.equal(commands.removeBuilding('tower').ok, false);
    assert.equal(commands.rerollBuildingName('tower'), null);
    assert.equal(commands.addInheritedZone('tower', 'mechanical'), null);
    assert.equal(store.getByKey('tower').name, 'Keep me');
    store.update('tower', { locked: false, hasCustomName: true });
    assert.equal(commands.getSelectionAvailability('tower').canEdit, true);
    const renamed = commands.rerollBuildingName('tower', createSeededRng('reroll'));
    assert.equal(renamed.hasCustomName, false);
    assert.equal(renamed.userEdited, true);
  });

  test('Paste availability follows the whole savefile and clipboard as buildings change', () => {
    const tower = { key: 'one', name: 'First Tower', x: 0, width: 50, height: 100 };
    const store = createBuildingStore([tower]);
    const commands = createSkylineCommands({ store, uiPrefs: createUiPrefsStore(createMockStorage()) });
    const limit = LIMITS.MAX_BUILDINGS_PER_SAVE;
    assert.equal(commands.getBuildingAvailability().canPaste, false);
    commands.copyBuilding(tower.key);
    assert.deepEqual(commands.getBuildingAvailability(), { count: 1, atLimit: false, canPaste: true });

    store.replaceAll(Array.from({ length: limit }, (_, index) => ({ ...tower, key: String(index) })));
    assert.deepEqual(commands.getBuildingAvailability(), { count: limit, atLimit: true, canPaste: false });
    assert.equal(commands.pasteBuilding().reason, 'cap_reached');
    store.remove('0');
    assert.equal(commands.getBuildingAvailability().canPaste, true);
    assert.ok(commands.pasteBuilding({ rng: createSeededRng('last-slot') }).ok);
    assert.equal(commands.getBuildingAvailability().canPaste, false);
  });

  test('adds, duplicates, rerolls name, and removes buildings without DOM', () => {
    const store = createBuildingStore([]);
    const uiPrefs = createUiPrefsStore(createMockStorage());
    const commands = createSkylineCommands({ store, uiPrefs });
    const rng = createSeededRng('cmd-test-1');

    const added = commands.addRandomBuilding(300, rng);
    assert.equal(added.ok, true);
    assert.ok(added.building);
    assert.equal(store.getAll().length, 1);

    const dup = commands.duplicateBuilding(added.building.key, rng);
    assert.equal(dup.ok, true);
    assert.notEqual(dup.building.key, added.building.key);
    assert.notEqual(dup.building.name, added.building.name);
    assert.equal(store.getAll().length, 2);

    const oldName = dup.building.name;
    const renamed = commands.rerollBuildingName(dup.building.key, rng);
    assert.notEqual(renamed.name, oldName);

    const removed = commands.removeBuilding(dup.building.key);
    assert.equal(removed.ok, true);
    assert.equal(store.getAll().length, 1);
  });

  test('tracks per-building and global zone inheritance memory across buildings', () => {
    const store = createBuildingStore([
      { key: 'b1', name: 'Tower A', x: 100, width: 50, height: 120 },
      { key: 'b2', name: 'Tower B', x: 200, width: 50, height: 120 },
    ]);
    const uiPrefs = createUiPrefsStore(createMockStorage());
    const commands = createSkylineCommands({ store, uiPrefs });

    // Edit mechanical template on b1
    const res1 = commands.addInheritedZone('b1', 'mechanical');
    assert.ok(res1.zone);
    const updatedB1 = store.updateZone('b1', res1.zone.key, {
      floors: 3,
      floorHeight: 5.0,
      mechStyle: 'bar',
      barWidthRatio: 0.76,
    });
    const editedMech = updatedB1.zones.find((z) => z.key === res1.zone.key);
    commands.rememberZoneTemplate('b1', editedMech);

    // Adding mechanical zone to b2 inherits b1's global template
    const res2 = commands.addInheritedZone('b2', 'mechanical');
    assert.equal(res2.zone.floors, 3);
    assert.equal(res2.zone.floorHeight, 5.0);
    assert.equal(res2.zone.barWidthRatio, 0.76);
  });

  test('randomizeSkyline replaces store deterministically and refreshes seed on request', () => {
    const store = createBuildingStore([]);
    const uiPrefs = createUiPrefsStore(createMockStorage());
    const commands = createSkylineCommands({ store, uiPrefs });

    const baseConfig = {
      count: 6,
      minHeight: 80,
      maxHeight: 300,
      distribution: 'normal',
      mean: 180,
      stdDev: 40,
      includeBackgroundLayer: true,
      seed: '998877665',
    };
    const r1 = commands.randomizeSkyline(baseConfig, { useFreshSeed: false });
    assert.equal(r1.buildings.length, 6);
    assert.equal(r1.config.seed, '998877665');

    const r2 = commands.randomizeSkyline(baseConfig, {
      useFreshSeed: true,
      rng: createSeededRng('fresh-seed'),
    });
    assert.notEqual(r2.config.seed, '998877665');
    assert.equal(store.getAll().length, 6);
  });

  test('internal clipboard supports copy, cut, and paste with cursor placement and unique naming', () => {
    const store = createBuildingStore([
      { key: 'b1', name: 'Meridian Tower', x: 100, width: 44, height: 180, tone: 'deep-cobalt' },
    ]);
    const uiPrefs = createUiPrefsStore(createMockStorage());
    const commands = createSkylineCommands({ store, uiPrefs });
    const rng = createSeededRng('clip-test');

    assert.equal(commands.hasClipboard(), false);
    assert.equal(commands.pasteBuilding({ rng }).reason, 'empty');

    // Copy + Paste -> preserves geometry/tone, generates unique name, offsets X
    const copied = commands.copyBuilding('b1');
    assert.equal(copied.ok, true);
    assert.equal(commands.hasClipboard(), true);
    const p1 = commands.pasteBuilding({ rng });
    assert.equal(p1.ok, true);
    assert.equal(p1.building.width, 44);
    assert.equal(p1.building.tone, 'deep-cobalt');
    assert.notEqual(p1.building.name, 'Meridian Tower');
    assert.ok(p1.building.x > 100);
    assert.equal(store.getAll().length, 2);

    // Cut + Paste at worldX -> removes original, then restores exact name centered on worldX
    const cut = commands.cutBuilding('b1');
    assert.equal(cut.ok, true);
    assert.equal(store.getAll().length, 1);
    const p2 = commands.pasteBuilding({ worldX: 500, rng });
    assert.equal(p2.ok, true);
    assert.equal(p2.building.name, 'Meridian Tower');
    assert.equal(p2.building.x, 500 - 22);
    assert.equal(store.getAll().length, 2);
  });
});
