// @ts-check
// Explicit Finite State Machine for workspace autosave & dirty-state tracking.
// Prevents race conditions when switching, deleting, importing, or resetting savefiles.

export const AUTOSAVE_STATES = Object.freeze({
  CLEAN: 'CLEAN',
  DIRTY_UNSAVED: 'DIRTY_UNSAVED',
  DEBOUNCING: 'DEBOUNCING',
  SAVED: 'SAVED',
});

/** @param {{ isAutosaveEnabled?: () => boolean, onPersist?: () => void, onStatusChange?: ((label: string) => void) | null, debounceMs?: number }} [options] */
export function createAutosaveController({
  isAutosaveEnabled,
  onPersist,
  onStatusChange = null,
  debounceMs = 350,
} = {}) {
  /** @typedef {typeof AUTOSAVE_STATES[keyof typeof AUTOSAVE_STATES]} AutosaveState */
  /** @type {AutosaveState} */
  let state = AUTOSAVE_STATES.CLEAN;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;
  let customized = false;

  /**
   * @param {AutosaveState} next
   * @param {string | null} [statusLabel]
   */
  function setState(next, statusLabel = null) {
    state = next;
    if (statusLabel !== null) {
      onStatusChange?.(statusLabel);
    }
  }

  function cancelPending() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (state === AUTOSAVE_STATES.DEBOUNCING) {
      setState(AUTOSAVE_STATES.CLEAN);
    }
  }

  function persistNow(label = 'Saved') {
    cancelPending();
    onPersist?.();
    setState(AUTOSAVE_STATES.SAVED, label);
  }

  function schedule() {
    if (!isAutosaveEnabled?.()) {
      cancelPending();
      setState(AUTOSAVE_STATES.DIRTY_UNSAVED, 'Unsaved');
      return;
    }
    if (timer !== null) clearTimeout(timer);
    setState(AUTOSAVE_STATES.DEBOUNCING, 'Saving…');
    timer = setTimeout(() => {
      timer = null;
      persistNow('Autosaved');
    }, debounceMs);
  }

  function markCustomized(flag = true) {
    customized = Boolean(flag);
  }

  function isCustomized() {
    return customized;
  }

  function resetForLoadedSave(statusLabel = 'Saved') {
    cancelPending();
    customized = false;
    setState(AUTOSAVE_STATES.CLEAN, statusLabel);
  }

  return {
    getState: () => state,
    hasPendingSave: () => timer !== null,
    cancelPending,
    persistNow,
    schedule,
    markCustomized,
    isCustomized,
    resetForLoadedSave,
    destroy: cancelPending,
  };
}
