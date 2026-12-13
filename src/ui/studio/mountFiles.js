// @ts-check
import { requiredButton, requiredElement, requiredInput } from '../controls.js';
import { createFilesPanelController } from '../filesPanel.js';
import { createDefaultConfig } from '../../storage.js';

export function fileControls() {
  return {
    inputSaveName: requiredInput('input-save-name'),
    btnRenameSave: requiredButton('btn-rename-save'),
    btnSaveNow: requiredButton('btn-save-now'),
    inputAutosave: requiredInput('input-autosave'),
    saveStatusEl: requiredElement('files-save-status'),
    btnNewBlank: requiredButton('btn-new-blank-save'),
    btnCloneSave: requiredButton('btn-clone-save'),
    btnExportJson: requiredButton('btn-export-json'),
    btnExportXml: requiredButton('btn-export-xml'),
    btnExportZip: requiredButton('btn-export-zip'),
    btnExportSelectedZip: requiredButton('btn-export-selected-zip'),
    btnExportMenuToggle: requiredButton('btn-export-menu'),
    exportSubmenuEl: requiredElement('export-submenu'),
    btnImportJson: requiredButton('btn-import-json'),
    inputImportFile: requiredInput('input-import-file'),
    importErrorEl: requiredElement('files-import-diagnostic'),
    batchBarEl: requiredElement('saves-batch-bar'),
    batchCountEl: requiredElement('saves-batch-count'),
    btnSelectAllSaves: requiredButton('btn-select-all-saves'),
    btnBatchDeleteSaves: requiredButton('btn-batch-delete-saves'),
    btnBatchExportZip: requiredButton('btn-batch-export-zip'),
    savesListEl: requiredElement('saves-list'),
  };
}

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'workspaceStorage' | 'historyStorage' | 'session' | 'store' | 'getCurrentConfigSnapshot'
 *   | 'loadSaveIntoRuntime' | 'announce' | 'getRibbon' | 'beforeSwitch'>} options
 */
export function mountFiles({
  workspaceStorage, historyStorage, session, store, getCurrentConfigSnapshot,
  loadSaveIntoRuntime, announce, getRibbon, beforeSwitch,
}) {
  const { persistActiveNow } = session;
  const filesUI = createFilesPanelController({
    ...fileControls(),
    callbacks: {
      getFreshActiveSave: () => {
        persistActiveNow('Saved');
        return workspaceStorage.getActiveSave();
      },
      getFreshWorkspace: () => {
        persistActiveNow('Saved');
        return workspaceStorage.getWorkspace();
      },
      onSaveNow: () => {
        persistActiveNow('Saved');
        announce('Saved current skyline and configuration.');
      },
      onToggleAutosave: (enabled) => {
        session.setAutosave(enabled);
        if (!enabled) filesUI.render(workspaceStorage.getWorkspace(), 'Manual');
        announce(enabled ? 'Autosave enabled.' : 'Autosave disabled.');
      },
      onRenameActive: (nextName) => {
        const active = workspaceStorage.getActiveSave();
        workspaceStorage.renameSave(active.key, nextName);
        filesUI.render(workspaceStorage.getWorkspace(), 'Renamed');
        getRibbon()?.renderSave(workspaceStorage.getActiveSave().name);
        announce(`Renamed savefile to ${nextName}.`);
      },
      onSwitchSave: (saveKey) => {
        beforeSwitch();
        const nextSave = workspaceStorage.setActiveSave(saveKey);
        if (nextSave) {
          loadSaveIntoRuntime(nextSave);
          filesUI.render(workspaceStorage.getWorkspace(), 'Loaded');
          announce(`Switched to savefile ${nextSave.name} (now default).`);
        }
      },
      onCreateBlank: () => {
        beforeSwitch();
        const created = workspaceStorage.createSave({
          name: `Skyline ${workspaceStorage.getWorkspace().saves.length + 1}`,
          buildings: [],
          config: createDefaultConfig(),
        });
        loadSaveIntoRuntime(created);
        filesUI.render(workspaceStorage.getWorkspace(), 'Created');
        announce(`Created blank savefile ${created.name}.`);
      },
      onCloneCurrent: () => {
        beforeSwitch();
        persistActiveNow('Saved');
        const active = workspaceStorage.getActiveSave();
        const cloned = workspaceStorage.createSave({
          name: `${active.name} Copy`,
          buildings: store.getAll(),
          config: getCurrentConfigSnapshot(),
        });
        loadSaveIntoRuntime(cloned);
        filesUI.render(workspaceStorage.getWorkspace(), 'Cloned');
        announce(`Cloned savefile as ${cloned.name}.`);
      },
      onDeleteSave: (saveKey) => {
        beforeSwitch();
        const previous = workspaceStorage.getActiveSave().key;
        if (!workspaceStorage.deleteSave(saveKey)) return;
        historyStorage.clearSave(saveKey).catch(() => {});
        if (previous !== workspaceStorage.getActiveSave().key) loadSaveIntoRuntime(workspaceStorage.getActiveSave());
        filesUI.render(workspaceStorage.getWorkspace(), 'Deleted');
        announce('Deleted savefile.');
      },
      onDeleteSaves: (saveKeys) => {
        beforeSwitch();
        const previous = workspaceStorage.getActiveSave().key;
        const res = workspaceStorage.deleteSaves(saveKeys);
        if (res.deletedCount === 0) return;
        for (const key of saveKeys) historyStorage.clearSave(key).catch(() => {});
        if (previous !== workspaceStorage.getActiveSave().key) loadSaveIntoRuntime(workspaceStorage.getActiveSave());
        filesUI.render(workspaceStorage.getWorkspace(), `Deleted ${res.deletedCount}`);
        announce(`Deleted ${res.deletedCount} savefiles.`);
      },
      onReorderSave: (saveKey, targetIndex) => {
        if (!workspaceStorage.reorderSave(saveKey, targetIndex)) return;
        filesUI.render(workspaceStorage.getWorkspace(), 'Reordered');
      },
      onImportJson: (jsonText) => {
        beforeSwitch();
        const imported = workspaceStorage.importSaveFromJsonText(jsonText);
        if (!imported) throw new Error('Import did not produce a savefile.');
        loadSaveIntoRuntime(imported);
        filesUI.render(workspaceStorage.getWorkspace(), 'Imported');
        announce(`Imported savefile ${imported.name} (${imported.buildings.length} buildings).`);
      },
      onAnnounce: (msg) => announce(msg),
    },
  });

  return filesUI;
}
