import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSkylineDocument } from '../src/storage/document.js';
import { describeFloor } from '../src/building/floorQuery.js';

const save = {
  format: 'skyline-canvas-save',
  name: 'Test skyline',
  buildings: [{
    id: 'tower', name: 'Test tower',
    zones: [
      { id: 'base', kind: 'lobby', floorHeight: 8 },
      { id: 'offices', kind: 'occupied', floors: 61, floorHeight: 4 },
    ],
  }],
};
const input = JSON.stringify(save);

function run(args, text = input) {
  const script = join(import.meta.dirname, '../scripts/skyline.mjs');
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', input: text });
}

describe('Skyline CLI', () => {
  test('can pipe an edited v1 save into a 63/F query without changing the input file', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'skyline-cli-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, 'original.json');
    await writeFile(file, input);
    const edit = run(['add-zone', file, 'tower', 'mechanical', '2', '5.5']);
    assert.equal(edit.status, 0, edit.stderr);
    assert.equal(await readFile(file, 'utf8'), input);
    const output = JSON.parse(edit.stdout);
    assert.equal(output.format, save.format);
    assert.equal(output.buildings[0].id, 'tower');
    assert.equal(Object.hasOwn(output.buildings[0], 'floors'), false);
    const floor = run(['floor', '-', 'tower', '63/F'], edit.stdout);
    assert.equal(floor.status, 0, floor.stderr);
    const report = JSON.parse(floor.stdout);
    assert.deepEqual(report, describeFloor(readSkylineDocument(edit.stdout).buildings[0], 63));
    assert.equal(report.zoneKind, 'mechanical');
    assert.equal(report.yBottom, 252);
    assert.equal(report.yTop, 257.5);
  });

  test('uses the active save of a workspace and accepts plain floor numbers', () => {
    const text = JSON.stringify({
      format: 'skyline-canvas-workspace', activeSaveId: 'second',
      saves: [{ id: 'first', buildings: [] }, { ...save, id: 'second' }],
    });
    const result = run(['floor', '-', 'tower', '1'], text);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).zoneKind, 'lobby');
  });

  test('errors leave stdout empty and return a failing exit code', () => {
    const locked = JSON.stringify({ ...save, buildings: [{ ...save.buildings[0], locked: true }] });
    const duplicate = JSON.stringify({ ...save, buildings: [...save.buildings, ...save.buildings] });
    for (const [args, message, text] of [
      [['floor', '-', 'tower', '63/F'], /has 62 floors/],
      [['floor', '-', 'missing', '1'], /not found/],
      [['floor', '-', 'tower', '1'], /Ambiguous/, duplicate],
      [['floor', '-', 'tower', '1'], /truncated/, '{'],
      [['floor', '-', 'tower', '1.5/F'], /floor number/],
      [['add-zone', '-', 'tower', 'mechanical'], /locked/, locked],
      [['add-zone', '-', 'tower', 'lobby'], /occupied\|mechanical/],
    ]) {
      const result = run(args, text);
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, message);
    }
  });
});
