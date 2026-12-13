// @ts-check
/** @import * as Session from '../types/session.js' */
/** @import * as Doc from '../types/document.js' */
import { createTimeline } from '../history/timeline.js';
import { createAutosaveController, AUTOSAVE_STATES } from './autosaveController.js';

const STATES = Object.freeze({ READY: 'ready', LOADING: 'loading', CLOSED: 'closed' });

/** Own the active document, including its pending writes and per-save undo history. */
/** @param {Session.SessionOptions} options */
export function createWorkspaceSession({
  workspace, store, historyStorage, getConfig,
  getSelection = () => null, onStatusChange, onHistoryChange = () => {},
  onRestore = () => {}, onError = () => {},
}) {
  let timeline = createTimeline({ initialBuildings: store.getAll() });
  /** @typedef {typeof STATES[keyof typeof STATES]} SessionState */
  /** @type {SessionState} */
  let state = STATES.READY;
  const enabled = () => workspace.getWorkspace().autosave;
  const autosave = createAutosaveController({
    isAutosaveEnabled: enabled,
    onPersist: () => workspace.saveActiveSnapshot({ buildings: store.getAll(), config: getConfig() }),
    onStatusChange,
  });

  /** @param {SessionState} next */
  function transition(next) {
    state = next;
    if (next === STATES.CLOSED) autosave.destroy();
  }

  /** @param {Doc.SkylineDocument} save */
  async function load(save) {
    if (state === STATES.CLOSED) return;
    autosave.resetForLoadedSave();
    store.replaceAll(save.buildings);
    // Install a fresh root synchronously. Edits and switches supersede pending reads.
    const root = createTimeline({ initialBuildings: store.getAll() });
    timeline = root;
    transition(STATES.LOADING);
    onHistoryChange();
    try {
      const data = await historyStorage.load(save.key);
      if (state !== STATES.LOADING || timeline !== root || !data) return;
      const restored = createTimeline();
      if (!restored.hydrate(data)) return;
      // History and document storage may have persisted at different times.
      if (JSON.stringify(restored.getCurrentBuildings()) !== JSON.stringify(root.getCurrentBuildings())) return;
      timeline = restored;
      transition(STATES.READY);
      onHistoryChange();
    } catch {
      if (timeline === root && state === STATES.LOADING) onError('Could not restore undo history.');
    } finally {
      if (timeline === root && state === STATES.LOADING) transition(STATES.READY);
    }
  }

  function persistHistory() {
    onHistoryChange();
    historyStorage.save(workspace.getActiveSave().key, timeline.serialize())
      .catch(() => onError('Could not save undo history.'));
  }

  function markBuildingsChanged({ customized = true, label = 'Edit', recordHistory = true } = {}) {
    transition(STATES.READY);
    autosave.markCustomized(customized);
    if (recordHistory) {
      timeline.record(label, store.getAll(), { selectedBuildingKey: getSelection() });
      persistHistory();
    }
    autosave.schedule();
  }

  /**
   * @param {ReturnType<typeof timeline.undo>} result
   * @param {string} direction
   */
  function apply(result, direction) {
    if (!result) return;
    store.replaceAll(result.buildings);
    autosave.schedule();
    persistHistory();
    onRestore(direction, result.node?.label || 'Edit');
  }

  function clearHistory() {
    transition(STATES.READY);
    timeline.reset(store.getAll(), 'History Cleared');
    historyStorage.clearSave(workspace.getActiveSave().key).catch(() => onError('Could not clear undo history.'));
    onHistoryChange();
  }

  /** @param {string} label */
  function beginDrag(label) {
    transition(STATES.READY);
    timeline.beginTransaction(label);
  }

  /** @param {boolean} mutated */
  function endDrag(mutated) {
    if (!mutated) return timeline.cancelTransaction();
    timeline.commitTransaction(store.getAll(), { selectedBuildingKey: getSelection() });
    persistHistory();
  }

  /** @param {boolean} value */
  function setAutosave(value) {
    workspace.setAutosave(value);
    if (value) autosave.persistNow('Autosaved');
    else if (autosave.hasPendingSave()) autosave.schedule();
  }

  function flushAutosave() {
    if (enabled() && autosave.hasPendingSave()) autosave.persistNow('Autosaved');
  }

  return {
    load, clearHistory, markBuildingsChanged, beginDrag, endDrag,
    canUndo: () => timeline.canUndo(),
    canRedo: () => timeline.canRedo(),
    undo: () => apply(timeline.undo(), 'Undid'),
    redo: () => apply(timeline.redo(), 'Redid'),
    setAutosave, flushAutosave,
    hasManualEdits: () => !enabled() && autosave.getState() === AUTOSAVE_STATES.DIRTY_UNSAVED,
    isCustomized: autosave.isCustomized,
    scheduleAutosave: autosave.schedule,
    persistActiveNow: autosave.persistNow,
    destroy: () => transition(STATES.CLOSED),
  };
}
