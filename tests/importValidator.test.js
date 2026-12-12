import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { validateImportText } from '../src/storage/importValidator.js';

describe('importValidator (strict format diagnostics)', () => {
  test('reports empty input cleanly', () => {
    const res = validateImportText('   \n  ');
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, 'empty');
  });

  test('distinguishes truncated JSON from malformed JSON', () => {
    const truncated = validateImportText('{"format":"skyline-canvas-save","name":"Test","buildings":[{"id":"b1"');
    assert.equal(truncated.ok, false);
    assert.equal(truncated.errorCode, 'truncated');

    const malformed = validateImportText('not-json-at-all!!!');
    assert.equal(malformed.ok, false);
    assert.equal(malformed.errorCode, 'invalid');
  });

  test('detects unrecognized JSON standard cleanly', () => {
    const unknown = validateImportText(JSON.stringify({ format: 'other-app-v2', items: [1, 2, 3] }));
    assert.equal(unknown.ok, false);
    assert.equal(unknown.errorCode, 'unrecognized');
  });

  test('accepts valid skyline-canvas-save and skyline-canvas-workspace payloads', () => {
    const saveRes = validateImportText(
      JSON.stringify({
        format: 'skyline-canvas-save',
        name: 'Harbour',
        buildings: [{ id: 'b1', x: 100, width: 40, height: 150 }],
      })
    );
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.kind, 'save');
    assert.equal(saveRes.data.name, 'Harbour');

    const wsRes = validateImportText(
      JSON.stringify({
        format: 'skyline-canvas-workspace',
        saves: [{ id: 's1', name: 'One', buildings: [] }],
      })
    );
    assert.equal(wsRes.ok, true);
    assert.equal(wsRes.kind, 'workspace');
  });

  test('reports non-blocking warnings when importing unrecognized zone kinds', () => {
    const res = validateImportText(
      JSON.stringify({
        format: 'skyline-canvas-save',
        name: 'Future Save',
        buildings: [
          {
            id: 'b1',
            x: 100,
            width: 40,
            zones: [
              { id: 'z1', kind: 'lobby', floors: 1, floorHeight: 8 },
              { id: 'z2', kind: 'sky-garden', floors: 2, floorHeight: 5 },
            ],
          },
        ],
      })
    );
    assert.equal(res.ok, true);
    assert.equal(res.warnings.length, 1);
    assert.match(res.warnings[0], /sky-garden/);
  });
});
