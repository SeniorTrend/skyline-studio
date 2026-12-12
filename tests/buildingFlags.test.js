import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { hitTestBuildings, normalizeBuilding } from '../src/model.js';
import { serializeBuildingForSave } from '../src/storage.js';

describe('building metadata flags (userEdited, hasCustomName, hidden, locked)', () => {
  test('defaults all flags to false and preserves them through normalize and serialize', () => {
    const clean = normalizeBuilding({ key: 'f-1', x: 100, width: 40, height: 120 });
    assert.equal(clean.userEdited, false);
    assert.equal(clean.hasCustomName, false);
    assert.equal(clean.hidden, false);
    assert.equal(clean.locked, false);

    const flagged = normalizeBuilding({
      key: 'f-2',
      x: 100,
      width: 40,
      height: 120,
      userEdited: true,
      hasCustomName: true,
      hidden: true,
      locked: true,
    });
    const saved = serializeBuildingForSave(flagged);
    assert.equal(saved.userEdited, true);
    assert.equal(saved.hasCustomName, true);
    assert.equal(saved.hidden, true);
    assert.equal(saved.locked, true);
  });

  test('hitTestBuildings skips hidden buildings but still hits locked buildings', () => {
    const hiddenB = normalizeBuilding({
      key: 'hid-1',
      x: 100,
      width: 40,
      height: 150,
      layer: 'foreground',
      hidden: true,
    });
    const lockedB = normalizeBuilding({
      key: 'lock-1',
      x: 100,
      width: 40,
      height: 150,
      layer: 'background',
      locked: true,
    });
    assert.equal(hitTestBuildings([lockedB, hiddenB], 120, 60)?.key, 'lock-1');
  });
});
