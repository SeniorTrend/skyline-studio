import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createZoneSession } from '../src/app/zoneSession.js';
import { describeFloor } from '../src/building/floorQuery.js';
import { makeBuilding } from './helpers/fixtures.js';

describe('In-memory zone commands and history', () => {
  const buildingKey = 'tower';
  const tower = makeBuilding({ key: buildingKey });
  const plant = { buildingKey, kind: 'mechanical', label: 'Plant', mechStyle: 'bar', floors: 2, floorHeight: 5.5 };

  test('one command creates one reversible edit and returns detached data', () => {
    const session = createZoneSession([tower]);
    const original = session.getBuildings();
    const result = session.addZone(plant);
    assert.equal(result.ok, true);
    assert.equal(result.zone.mechStyle, 'bar');
    assert.equal(result.zone.barWidthRatio, result.zone.barcodeSpanRatio);
    const added = session.getBuildings();
    assert.equal(added[0].userEdited, true);
    assert.equal(describeFloor(added[0], 42).zoneLabel, 'Plant');
    assert.equal(added[0].height, tower.height + 11);
    assert.equal(added[0].zones.at(-1).key, result.zone.key);
    assert.deepEqual(session.getEntries().map(entry => entry.label), ['Initial State', 'Add Mechanical Zone']);
    result.zone.label = 'Changed';
    session.getBuildings()[0].zones.pop();
    session.getSnapshot()[0].zones.pop();
    assert.deepEqual(session.getBuildings(), added);
    assert.ok(session.undo());
    assert.deepEqual(session.getBuildings(), original);
    assert.equal(session.canUndo(), false);
    assert.equal(session.undo(), false);
    assert.ok(session.canRedo());
    assert.ok(session.redo());
    assert.deepEqual(session.getBuildings(), added);
    assert.equal(session.redo(), false);
  });

  test('omitted fields inherit on the same building and a previous branch remains reachable by key', () => {
    const session = createZoneSession([tower]);
    session.addZone(plant);
    const repeat = session.addZone({ buildingKey, kind: 'mechanical', floors: 3 });
    assert.equal(repeat.zone.floors, 3);
    assert.equal(repeat.zone.floorHeight, plant.floorHeight);
    assert.equal(repeat.zone.mechStyle, plant.mechStyle);
    const previous = session.getEntries().at(-1).key;
    const previousBuildings = session.getBuildings();
    session.undo();
    session.addZone({ buildingKey, kind: 'occupied', floors: 1 });
    assert.equal(session.getEntries()[1].branchCount, 2);
    assert.equal(session.canRedo(), false);
    assert.equal(session.jumpTo('missing'), false);
    assert.ok(session.jumpTo(previous));
    assert.deepEqual(session.getBuildings(), previousBuildings);
  });

  test('rejects unsafe requests without disturbing the document or redo history', () => {
    const session = createZoneSession([
      tower, makeBuilding({ key: 'locked', locked: true }),
      { key: 'full', zones: [{ kind: 'lobby', floorHeight: 8 }, { kind: 'occupied', floors: 248, floorHeight: 4 }] },
    ]);
    session.addZone(plant);
    session.undo();
    const entries = session.getEntries();
    const before = session.getBuildings();
    assert.deepEqual(session.addZone(null), { ok: false, reason: 'invalid_command' });
    for (const [patch, reason] of [
      [{ buildingKey: 'missing' }, 'not_found'], [{ buildingKey: 'locked' }, 'locked'],
      [{ buildingKey: 'full' }, 'height_limit'], [{ kind: 'lobby' }, 'invalid_command'],
      [{ kind: 'occupied' }, 'invalid_command'], [{ mechStyle: 'bad' }, 'invalid_command'],
      [{ floors: 1.1 }, 'invalid_command'], [{ floorHeight: NaN }, 'invalid_command'],
    ]) {
      assert.deepEqual(session.addZone({ ...plant, ...patch }), { ok: false, reason });
    }
    assert.deepEqual(session.getEntries(), entries);
    assert.deepEqual(session.getBuildings(), before);
    assert.ok(session.redo());
    assert.throws(() => createZoneSession([tower, tower]), /unique building keys/);
  });
});
