import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { generateRandomSkyline } from '../src/model.js';
import {
  createWorkspaceStorage,
  WORKSPACE_STORAGE_KEY,
  exportSavefileToJson,
  exportSavefileToXml,
  exportSelectedSavesToZipBytes,
  exportWorkspaceToZipBytes,
} from '../src/storage.js';
import { slugifyFilename } from '../src/storage/exporters.js';
import { createMockStorage } from './helpers/mockStorage.js';

describe('workspace storage & exports', () => {
  test('v1 workspace, JSON and XML retain identities and taper membership', () => {
    const legacy = {
      activeSaveId: 'district',
      defaultSaveId: 'district',
      saves: [{
        id: 'district',
        name: 'District',
        buildings: [{
          id: 'tower',
          name: 'Tower',
          width: 40,
          taperGroups: [{ id: 'set-a' }],
          zones: [
            { id: 'base', kind: 'lobby', floors: 1 },
            { id: 'upper', kind: 'occupied', floors: 10, taperGroupId: 'set-a' },
          ],
        }],
      }],
    };
    const backing = createMockStorage({ [WORKSPACE_STORAGE_KEY]: JSON.stringify(legacy) });
    const workspace = createWorkspaceStorage(backing);
    const save = workspace.getActiveSave();
    assert.equal(save.key, 'district');
    assert.equal(save.buildings[0].key, 'tower');
    assert.equal(save.buildings[0].zones[1].taperGroupKey, 'set-a');
    assert.equal(save.buildings[0].taperGroups[0].key, 'set-a');
    workspace.persist();
    const stored = JSON.parse(backing.getItem(WORKSPACE_STORAGE_KEY));
    assert.equal(stored.defaultSaveId, 'district');
    assert.equal(stored.saves[0].id, 'district');
    const json = exportSavefileToJson(save);
    const tower = JSON.parse(json).buildings[0];
    assert.equal(tower.id, 'tower');
    assert.equal(tower.zones[1].id, 'upper');
    assert.equal(tower.zones[1].taperGroupId, 'set-a');
    assert.equal('key' in tower, false);
    assert.equal('accession' in tower, false);
    assert.match(exportSavefileToXml(save), /taperGroupId="set-a"/);
    assert.equal(workspace.importSaveFromJsonText(json).buildings[0].key, 'tower');
  });

  test('filename slugs collapse separator runs and strip both edges', () => {
    assert.equal(slugifyFilename(' --North / South--- '), 'north-south');
    assert.equal(slugifyFilename('-'.repeat(10000)), 'skyline');
  });

  test('multi-savefile lifecycle, autosave default, and default-save promotion', () => {
    const mockStorage = createMockStorage();

    const ws1 = createWorkspaceStorage(mockStorage);
    assert.equal(ws1.getWorkspace().autosave, true, 'autosave must be enabled by default');
    assert.equal(ws1.getWorkspace().saves.length, 1);

    const second = ws1.createSave({
      name: 'Night Study & Towers',
      buildings: generateRandomSkyline({ count: 6, seed: '123456789' }),
    });
    assert.equal(ws1.getWorkspace().activeSaveKey, second.key);
    assert.equal(ws1.getWorkspace().defaultSaveKey, second.key);

    const wsReloaded = createWorkspaceStorage(mockStorage);
    assert.equal(wsReloaded.getActiveSave().key, second.key);
    assert.equal(wsReloaded.getActiveSave().name, 'Night Study & Towers');
    assert.equal(wsReloaded.getActiveSave().buildings.length, 6);
  });

  test('JSON round-trip, XML escaping, and PKZIP workspace export', () => {
    const mockStorage = createMockStorage();
    const ws = createWorkspaceStorage(mockStorage);
    ws.createSave({
      name: 'Night Study & Towers',
      buildings: generateRandomSkyline({ count: 6, seed: '123456789' }),
    });

    const json = exportSavefileToJson(ws.getActiveSave());
    const parsedJson = JSON.parse(json);
    assert.equal(parsedJson.format, 'skyline-canvas-save');
    assert.equal(parsedJson.buildings.length, 6);

    const imported = ws.importSaveFromJsonText(json);
    assert.equal(imported.buildings.length, 6);

    const xml = exportSavefileToXml(ws.getActiveSave());
    assert.ok(xml.startsWith('<?xml version="1.0"'));
    assert.ok(xml.includes('Night Study &amp; Towers'));
    assert.ok(xml.includes('distribution="normal"'));

    const zipBytes = exportWorkspaceToZipBytes(ws.getWorkspace());
    const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
    assert.equal(view.getUint32(0, true), 0x04034b50, 'ZIP must start with PK\\x03\\x04');
    assert.equal(
      view.getUint32(zipBytes.length - 22, true),
      0x06054b50,
      'ZIP must end with EOCD signature'
    );
    const zipText = new TextDecoder().decode(zipBytes);
    assert.ok(zipText.includes('workspace.json'));
    assert.ok(zipText.includes('saves/default-skyline.json'));
    assert.ok(zipText.includes('saves/night-study-towers.xml'));
  });

  test('factory resetAll() restores a single Default Skyline savefile', () => {
    const mockStorage = createMockStorage();
    const ws = createWorkspaceStorage(mockStorage);
    ws.createSave({ name: 'Temp Study', buildings: [] });
    assert.equal(ws.getWorkspace().saves.length, 2);

    ws.resetAll();
    assert.equal(ws.getWorkspace().saves.length, 1);
    assert.equal(ws.getActiveSave().name, 'Default Skyline');
  });

  test('manual savefile reordering, batch delete (with fallback), and selective ZIP export', () => {
    const mockStorage = createMockStorage();
    const ws = createWorkspaceStorage(mockStorage);
    const s2 = ws.createSave({ name: 'Alpha Tower', buildings: [] });
    const s3 = ws.createSave({ name: 'Beta District', buildings: [] });
    const idsBefore = ws.getWorkspace().saves.map((s) => s.key);
    assert.equal(idsBefore.length, 3);

    // Reorder s3 to index 0
    assert.equal(ws.reorderSave(s3.key, 0), true);
    assert.equal(ws.getWorkspace().saves[0].key, s3.key);

    // Selective ZIP export containing only s2 and s3
    const selZip = exportSelectedSavesToZipBytes(ws.getWorkspace(), [s2.key, s3.key]);
    const zipText = new TextDecoder().decode(selZip);
    assert.ok(zipText.includes('saves/alpha-tower.json'));
    assert.ok(zipText.includes('saves/beta-district.json'));
    assert.ok(!zipText.includes('saves/default-skyline.json'));

    // Batch delete all saves still preserves a fallback Default Skyline savefile
    const allKeys = ws.getWorkspace().saves.map((s) => s.key);
    ws.deleteSaves(allKeys);
    assert.equal(ws.getWorkspace().saves.length, 1);
    assert.equal(ws.getActiveSave().name, 'Default Skyline');
  });
});
