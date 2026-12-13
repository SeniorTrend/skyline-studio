// @ts-check
// Centralized, pure keybinding registry and keyboard event matcher.
// Runnable in Node with zero DOM globals for deterministic unit testing.

export const DEFAULT_KEYBINDINGS = Object.freeze([
  Object.freeze({ action: 'save-now', label: 'Save Now', category: 'File', keys: ['Mod+S'], allowInInput: true }),
  Object.freeze({ action: 'undo', label: 'Undo', category: 'History', keys: ['Mod+Z'] }),
  Object.freeze({ action: 'redo', label: 'Redo', category: 'History', keys: ['Mod+Shift+Z', 'Ctrl+Y'] }),
  Object.freeze({ action: 'command-palette', label: 'Command Palette', category: 'Navigation', keys: ['Mod+K'], allowInInput: true }),
  Object.freeze({ action: 'shortcuts-help', label: 'Keyboard Shortcuts', category: 'Help', keys: ['?'] }),
  Object.freeze({ action: 'cut-building', label: 'Cut Selected Building', category: 'Building', keys: ['Mod+X'] }),
  Object.freeze({ action: 'copy-building', label: 'Copy Selected Building', category: 'Building', keys: ['Mod+C'] }),
  Object.freeze({ action: 'paste-building', label: 'Paste Building', category: 'Building', keys: ['Mod+V'] }),
  Object.freeze({ action: 'duplicate-building', label: 'Duplicate Building', category: 'Building', keys: ['Mod+D'] }),
  Object.freeze({ action: 'delete-building', label: 'Delete Selected Building', category: 'Building', keys: ['Delete', 'Backspace'] }),
  Object.freeze({ action: 'reset-view', label: 'Reset Camera View', category: 'Camera', keys: ['0'] }),
  Object.freeze({ action: 'toggle-measure', label: 'Toggle Tape-Measure Tool', category: 'Drafting', keys: ['m'] }),
  Object.freeze({ action: 'nudge-left', label: 'Nudge Building Left (1 m)', category: 'Building', keys: ['ArrowLeft'] }),
  Object.freeze({ action: 'nudge-right', label: 'Nudge Building Right (1 m)', category: 'Building', keys: ['ArrowRight'] }),
  Object.freeze({ action: 'nudge-left-fast', label: 'Nudge Building Left (10 m)', category: 'Building', keys: ['Shift+ArrowLeft'] }),
  Object.freeze({ action: 'nudge-right-fast', label: 'Nudge Building Right (10 m)', category: 'Building', keys: ['Shift+ArrowRight'] }),
  Object.freeze({ action: 'cycle-next-building', label: 'Select Next Building', category: 'Navigation', keys: ['Tab'] }),
  Object.freeze({ action: 'cycle-prev-building', label: 'Select Previous Building', category: 'Navigation', keys: ['Shift+Tab'] }),
]);

/** @param {string} spec */
function parseChord(spec) {
  const parts = String(spec).split('+');
  const keyPart = parts.pop() || '';
  const mods = new Set(parts.map((p) => p.toLowerCase()));
  return {
    mod: mods.has('mod'),
    ctrl: mods.has('ctrl'),
    meta: mods.has('meta') || mods.has('cmd'),
    shift: mods.has('shift'),
    alt: mods.has('alt'),
    key: keyPart.length === 1 ? keyPart.toLowerCase() : keyPart,
  };
}

/** @param {KeyboardEvent} event @param {ReturnType<typeof parseChord>} chord */
function matchesChord(event, chord) {
  const evKey = event.key && event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (evKey !== chord.key) return false;

  const hasMod = Boolean(event.ctrlKey || event.metaKey);
  if (chord.mod) {
    if (!hasMod) return false;
  } else {
    if (Boolean(event.ctrlKey) !== chord.ctrl) return false;
    if (Boolean(event.metaKey) !== chord.meta) return false;
  }

  if (Boolean(event.altKey) !== chord.alt) return false;
  // For '?' the Shift key is inherently pressed on US keyboards
  if (chord.key === '?') return true;
  if (Boolean(event.shiftKey) !== chord.shift) return false;
  return true;
}

/** @param {string} spec */
export function formatShortcut(spec, { isMac = false } = {}) {
  const parts = String(spec).split('+');
  if (isMac) {
    return parts
      .map((p) => {
        const low = p.toLowerCase();
        if (low === 'mod' || low === 'meta' || low === 'cmd') return '⌘';
        if (low === 'ctrl') return '⌃';
        if (low === 'shift') return '⇧';
        if (low === 'alt') return '⌥';
        return p;
      })
      .join('');
  }
  return parts
    .map((p) => (p.toLowerCase() === 'mod' ? 'Ctrl' : p))
    .join('+');
}

/** @param {EventTarget | null} target */
export function defaultIsTypingTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = String('tagName' in target ? target.tagName : '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean('isContentEditable' in target && target.isContentEditable);
}

/**
 * @param {{
 *   bindings?: readonly {action: string, keys: readonly string[], allowInInput?: boolean}[],
 *   isTypingTarget?: typeof defaultIsTypingTarget,
 *   onAction?: (action: string, event: KeyboardEvent) => void
 * }} [options]
 */
export function createKeybindingManager({
  bindings = DEFAULT_KEYBINDINGS,
  isTypingTarget = defaultIsTypingTarget,
  onAction = () => {},
} = {}) {
  const compiled = bindings.map((entry) => ({
    ...entry,
    chords: entry.keys.map(parseChord),
  }));

  /** @param {KeyboardEvent} event */
  function handleKeydown(event) {
    if (!event || !event.key) return null;
    const typing = isTypingTarget(event.target);

    for (let i = 0; i < compiled.length; i++) {
      const entry = compiled[i];
      if (typing && !entry.allowInInput) continue;
      for (let c = 0; c < entry.chords.length; c++) {
        if (matchesChord(event, entry.chords[c])) {
          event.preventDefault?.();
          onAction(entry.action, event);
          return entry.action;
        }
      }
    }
    return null;
  }

  return {
    handleKeydown,
    getBindings: () => bindings,
  };
}
