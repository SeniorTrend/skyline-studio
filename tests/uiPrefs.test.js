import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { PANEL_SIZE_LIMITS, clampPanelSize, createUiPrefsStore } from '../src/uiPrefs.js';
import { createMockStorage } from './helpers/mockStorage.js';

describe('uiPrefs store', () => {
  test('window preferences restore hierarchy placement and diagnostics position independently', () => {
    const storage = createMockStorage();
    const prefs = createUiPrefsStore(storage);
    assert.equal(prefs.get().hierarchyOpen, false);
    prefs.update({ hierarchyOpen: true, hierarchySide: 'right' });
    prefs.update({ diagnosticsPosition: { x: 14, y: 70 } });
    const reloaded = createUiPrefsStore(storage);
    assert.equal(reloaded.get().hierarchyOpen, true);
    assert.equal(reloaded.get().hierarchySide, 'right');
    assert.deepEqual(reloaded.get().diagnosticsPosition, { x: 14, y: 70 });
    const safe = reloaded.update({ hierarchyOpen: 'no', hierarchySide: 'top', diagnosticsPosition: { x: 4, y: 'invalid' } });
    assert.equal(safe.hierarchyOpen, false);
    assert.equal(safe.hierarchySide, 'left');
    assert.equal(safe.diagnosticsPosition, null);
    assert.equal(reloaded.reset().hierarchyOpen, false);
  });

  test('interface scale is shared across reloads and falls back safely for unsupported sizes', () => {
    const storage = createMockStorage();
    const prefs = createUiPrefsStore(storage);
    assert.equal(prefs.get().interfaceScale, 100);
    for (const interfaceScale of [90, 110, 125, 150]) {
      prefs.update({ interfaceScale });
      assert.equal(createUiPrefsStore(storage).get().interfaceScale, interfaceScale);
    }
    for (const interfaceScale of [0, -1, 500, '125', null]) {
      assert.equal(prefs.update({ interfaceScale }).interfaceScale, 100);
    }
    prefs.update({ interfaceScale: 125 });
    assert.equal(prefs.reset().interfaceScale, 100);
  });

  test('independent zone inheritance preferences survive reload and reset', () => {
    const storage = createMockStorage();
    const prefs = createUiPrefsStore(storage);
    const original = prefs.get().defaults;
    assert.equal(original.inheritSetbacks, true);
    assert.equal(original.inheritTapering, true);
    assert.equal(original.allowInheritedOverhangs, false);
    prefs.update({ defaults: { inheritLastZone: false, inheritTapering: false, allowInheritedOverhangs: true } });
    const reloaded = createUiPrefsStore(storage);
    assert.deepEqual(reloaded.get().defaults, prefs.get().defaults);
    assert.deepEqual(reloaded.reset().defaults, original);
  });

  test('autosaved UI preferences round-trip cleanly and sync color-scheme key', () => {
    const mockStorage = createMockStorage();
    const prefs1 = createUiPrefsStore(mockStorage);
    prefs1.update({
      theme: 'dark',
      layoutMode: 'floating',
      allViewMode: 'divided',
      compassFacing: 'south',
    });

    const prefs2 = createUiPrefsStore(mockStorage);
    assert.equal(prefs2.get().theme, 'dark');
    assert.equal(prefs2.get().layoutMode, 'floating');
    assert.equal(prefs2.get().allViewMode, 'divided');
    assert.equal(prefs2.get().compassFacing, 'south');
    assert.equal(mockStorage.getItem('color-scheme'), 'dark');
  });

  test('per-window dock/float/drag coordinates and clamped resize dimensions persist across reloads', () => {
    const mockStorage = createMockStorage();
    const prefs = createUiPrefsStore(mockStorage);
    const clamped = clampPanelSize({ width: 999, height: 100 });
    assert.equal(clamped.width, PANEL_SIZE_LIMITS.MAX_WIDTH);
    assert.equal(clamped.height, PANEL_SIZE_LIMITS.MIN_HEIGHT);

    prefs.update({
      windows: { editor: { open: true, mode: 'floating', x: 512, y: 84, width: 410, height: 620 } },
    });

    const reloaded = createUiPrefsStore(mockStorage);
    assert.equal(reloaded.get().windows.sidebar.mode, 'docked');
    assert.equal(reloaded.get().windows.editor.mode, 'floating');
    assert.equal(reloaded.get().windows.editor.x, 512);
    assert.equal(reloaded.get().windows.editor.y, 84);
    assert.equal(reloaded.get().windows.editor.width, 410);
    assert.equal(reloaded.get().windows.editor.height, 620);
  });
});

test('unset panel dimensions stay automatic and zero is clamped to the minimum', () => {
  assert.deepEqual(clampPanelSize({ width: null }), { width: null, height: null });
  assert.equal(clampPanelSize({ height: 0 }).height, PANEL_SIZE_LIMITS.MIN_HEIGHT);
});
