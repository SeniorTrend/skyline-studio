import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { AUTOSAVE_STATES, createAutosaveController } from '../src/app/autosaveController.js';
import { computeResizeHandlePatch, findRoofResizeZone } from '../src/interaction/resizeHandles.js';
import { makeBuilding } from './helpers/fixtures.js';

describe('autosaveController FSM', () => {
  test('cancels pending debounced save when switching or loading a savefile', async () => {
    let persistCount = 0;
    const statuses = [];
    const ctrl = createAutosaveController({
      isAutosaveEnabled: () => true,
      onPersist: () => {
        persistCount += 1;
      },
      onStatusChange: (s) => statuses.push(s),
      debounceMs: 25,
    });

    ctrl.schedule();
    assert.equal(ctrl.getState(), AUTOSAVE_STATES.DEBOUNCING);
    assert.equal(ctrl.hasPendingSave(), true);

    // Switching savefile before debounce fires must cancel pending write
    ctrl.resetForLoadedSave('Saved');
    assert.equal(ctrl.getState(), AUTOSAVE_STATES.CLEAN);
    assert.equal(ctrl.hasPendingSave(), false);

    await new Promise((r) => setTimeout(r, 45));
    assert.equal(persistCount, 0, 'cancelled autosave timer must not overwrite newly loaded save');
  });

  test('transitions to DIRTY_UNSAVED when autosave is disabled', () => {
    let persistCount = 0;
    const statuses = [];
    const ctrl = createAutosaveController({
      isAutosaveEnabled: () => false,
      onPersist: () => {
        persistCount += 1;
      },
      onStatusChange: (s) => statuses.push(s),
      debounceMs: 10,
    });

    ctrl.schedule();
    assert.equal(ctrl.getState(), AUTOSAVE_STATES.DIRTY_UNSAVED);
    assert.equal(statuses.at(-1), 'Unsaved');
    assert.equal(persistCount, 0);

    ctrl.persistNow('Saved');
    assert.equal(ctrl.getState(), AUTOSAVE_STATES.SAVED);
    assert.equal(persistCount, 1);
  });
});

describe('interaction resizeHandles math', () => {
  test('computes roof, right-width, left-width, and lobby handle patches accurately', () => {
    const b = makeBuilding({ key: 'r-1', x: 200, width: 60 });
    const roofZone = findRoofResizeZone(b);
    assert.equal(roofZone.key, 'z2');

    const heightPatch = computeResizeHandlePatch(
      { handleKind: 'resize-height', buildingKey: b.key, targetZoneKey: roofZone.key, initial: b },
      { x: 230, y: 209 } // 9m lobby + 200m occupied = 50 floors @ 4m
    );
    assert.equal(heightPatch.type, 'zone');
    assert.equal(heightPatch.patch.floors, 50);

    const rightPatch = computeResizeHandlePatch(
      { handleKind: 'resize-width-right', buildingKey: b.key, targetZoneKey: null, initial: b },
      { x: 280, y: 50 }
    );
    assert.equal(rightPatch.patch.width, 80);

    const leftPatch = computeResizeHandlePatch(
      { handleKind: 'resize-width-left', buildingKey: b.key, targetZoneKey: null, initial: b },
      { x: 180, y: 50 }
    );
    assert.equal(leftPatch.patch.width, 80);
    assert.equal(leftPatch.patch.x, 180);

    const lobbyPatch = computeResizeHandlePatch(
      { handleKind: 'resize-lobby', buildingKey: b.key, targetZoneKey: 'z1', initial: b },
      { x: 230, y: 11.4 }
    );
    assert.equal(lobbyPatch.patch.floorHeight, 11.5);
  });
});
