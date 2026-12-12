import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_KEYBINDINGS,
  createKeybindingManager,
  formatShortcut,
} from '../src/input/keybindings.js';

function fakeKeyEvent({ key, ctrlKey = false, metaKey = false, shiftKey = false, altKey = false, target = null } = {}) {
  let prevented = false;
  return {
    key,
    ctrlKey,
    metaKey,
    shiftKey,
    altKey,
    target,
    preventDefault() { prevented = true; },
    get prevented() { return prevented; },
  };
}

describe('keybinding registry & matcher (src/input/keybindings.js)', () => {
  test('matches Mod+Z (Undo), Mod+Shift+Z / Ctrl+Y (Redo), Mod+K (Command Palette), and ? (Shortcuts)', () => {
    const fired = [];
    const kb = createKeybindingManager({
      isTypingTarget: () => false,
      onAction: (action) => fired.push(action),
    });

    const eUndo = fakeKeyEvent({ key: 'z', metaKey: true });
    assert.equal(kb.handleKeydown(eUndo), 'undo');
    assert.equal(eUndo.prevented, true);

    const eRedo1 = fakeKeyEvent({ key: 'Z', ctrlKey: true, shiftKey: true });
    assert.equal(kb.handleKeydown(eRedo1), 'redo');

    const eRedo2 = fakeKeyEvent({ key: 'y', ctrlKey: true });
    assert.equal(kb.handleKeydown(eRedo2), 'redo');

    const ePalette = fakeKeyEvent({ key: 'k', metaKey: true });
    assert.equal(kb.handleKeydown(ePalette), 'command-palette');

    const eHelp = fakeKeyEvent({ key: '?', shiftKey: true });
    assert.equal(kb.handleKeydown(eHelp), 'shortcuts-help');

    assert.deepEqual(fired, ['undo', 'redo', 'redo', 'command-palette', 'shortcuts-help']);
  });

  test('suppresses non-global shortcuts when typing inside inputs, while allowing Mod+K and Escape', () => {
    const fired = [];
    const kb = createKeybindingManager({
      isTypingTarget: () => true,
      onAction: (action) => fired.push(action),
    });

    assert.equal(kb.handleKeydown(fakeKeyEvent({ key: '0' })), null);
    assert.equal(kb.handleKeydown(fakeKeyEvent({ key: 'Delete' })), null);
    assert.equal(kb.handleKeydown(fakeKeyEvent({ key: 'ArrowLeft' })), null);
    assert.equal(kb.handleKeydown(fakeKeyEvent({ key: 'k', ctrlKey: true })), 'command-palette');

    assert.deepEqual(fired, ['command-palette']);
  });

  test('distinguishes 1m vs 10m Shift arrow nudging and formats readable shortcut labels', () => {
    const fired = [];
    const kb = createKeybindingManager({
      isTypingTarget: () => false,
      onAction: (action) => fired.push(action),
    });

    assert.equal(kb.handleKeydown(fakeKeyEvent({ key: 'ArrowRight' })), 'nudge-right');
    assert.equal(kb.handleKeydown(fakeKeyEvent({ key: 'ArrowRight', shiftKey: true })), 'nudge-right-fast');
    assert.equal(kb.handleKeydown(fakeKeyEvent({ key: 'ArrowLeft', shiftKey: true })), 'nudge-left-fast');

    assert.ok(DEFAULT_KEYBINDINGS.length >= 10);
    assert.equal(formatShortcut('Mod+K', { isMac: true }), '⌘K');
    assert.equal(formatShortcut('Mod+K', { isMac: false }), 'Ctrl+K');
  });
});
