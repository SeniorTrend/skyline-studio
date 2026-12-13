// @ts-check
/** @import {Workspace, SkylineDocument} from '../types/document.js' */
import { createControllerScope } from './controllerScope.js';
import { createDownload } from './download.js';
// Inline Savefiles, Batch Operations, Manual Sorting, Strict Import, and Export Submenu controller.

import { createKeyedList, setText } from './keyedList.js';
import { LIMITS } from '../constants.js';
import { renderIconSvg } from './icons.js';
import {
  exportSavefileToJson,
  exportSavefileToXml,
  exportSelectedSavesToZipBytes,
  exportWorkspaceToZipBytes,
  slugifyFilename,
  validateImportText,
} from '../storage.js';

/** @param {ReturnType<typeof import('./studio/mountFiles.js').fileControls> & {callbacks: import('../types/studio.js').SaveActions}} options */
export function createFilesPanelController({
  inputSaveName,
  btnRenameSave,
  btnSaveNow,
  inputAutosave,
  saveStatusEl,
  btnNewBlank,
  btnCloneSave,
  btnExportJson,
  btnExportXml,
  btnExportZip,
  btnExportSelectedZip,
  btnExportMenuToggle,
  exportSubmenuEl,
  btnImportJson,
  inputImportFile,
  importErrorEl,
  batchBarEl,
  batchCountEl,
  btnSelectAllSaves,
  btnBatchDeleteSaves,
  btnBatchExportZip,
  savesListEl,
  callbacks,
}) {
  /** @type {Set<string>} */
  const selectedKeys = new Set();
  /** @type {Workspace | null} */
  let lastWorkspace = null;
  const scope = createControllerScope();
  const { listen } = scope;
  const triggerDownload = createDownload(scope);
  const renderRows = createKeyedList(savesListEl, createSaveRow);
  /** @type {object | null} */
  let pendingImport = null;

  function destroy() {
    scope.destroy();
    pendingImport = null;
    renderRows([]);
    closeExportMenu();
  }

  function closeExportMenu() {
    if (exportSubmenuEl) exportSubmenuEl.hidden = true;
    if (btnExportMenuToggle) btnExportMenuToggle.setAttribute('aria-expanded', 'false');
  }

  function showImportDiagnostic(msg = '', isError = false) {
    if (!importErrorEl) return;
    importErrorEl.textContent = msg;
    importErrorEl.hidden = !msg;
    importErrorEl.dataset.state = isError ? 'error' : 'ok';
  }

  /** @param {Workspace | null} workspace */
  function syncBatchUi(workspace) {
    const validKeys = new Set((workspace?.saves || []).map((s) => s.key));
    for (const key of Array.from(selectedKeys)) {
      if (!validKeys.has(key)) selectedKeys.delete(key);
    }
    const count = selectedKeys.size;
    if (batchBarEl) batchBarEl.hidden = count === 0;
    if (batchCountEl) batchCountEl.textContent = `${count} selected`;
    if (btnExportSelectedZip) btnExportSelectedZip.disabled = count === 0;
    if (btnSelectAllSaves && workspace) {
      const allSelected = workspace.saves.length > 0 && count === workspace.saves.length;
      btnSelectAllSaves.textContent = allSelected ? 'Clear Selection' : 'Select All';
    }
  }

  listen(btnRenameSave, 'click', () => {
    const next = inputSaveName.value.trim();
    if (next) callbacks.onRenameActive(next);
  });

  listen(inputSaveName, 'keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      const next = inputSaveName.value.trim();
      if (next) callbacks.onRenameActive(next);
    }
  });

  listen(btnSaveNow, 'click', () => callbacks.onSaveNow());
  listen(inputAutosave, 'change', () => callbacks.onToggleAutosave(inputAutosave.checked));
  listen(btnNewBlank, 'click', () => callbacks.onCreateBlank());
  listen(btnCloneSave, 'click', () => callbacks.onCloneCurrent());

  listen(btnExportMenuToggle, 'click', (e) => {
    e.stopPropagation();
    if (!exportSubmenuEl) return;
    const willOpen = exportSubmenuEl.hidden;
    exportSubmenuEl.hidden = !willOpen;
    btnExportMenuToggle.setAttribute('aria-expanded', String(willOpen));
  });

  listen(document, 'click', (e) => {
    if (!exportSubmenuEl || exportSubmenuEl.hidden) return;
    if (e.target instanceof Node && !exportSubmenuEl.contains(e.target) && e.target !== btnExportMenuToggle) {
      closeExportMenu();
    }
  });

  function exportJson() {
    closeExportMenu();
    const save = callbacks.getFreshActiveSave();
    const json = exportSavefileToJson(save);
    triggerDownload(
      new Blob([json], { type: 'application/json;charset=utf-8' }),
      `${slugifyFilename(save.name)}.json`
    );
    callbacks.onAnnounce(`Exported ${save.name} as JSON.`);
  }
  listen(btnExportJson, 'click', exportJson);

  function exportXml() {
    closeExportMenu();
    const save = callbacks.getFreshActiveSave();
    const xml = exportSavefileToXml(save);
    triggerDownload(
      new Blob([xml], { type: 'application/xml;charset=utf-8' }),
      `${slugifyFilename(save.name)}.xml`
    );
    callbacks.onAnnounce(`Exported ${save.name} as XML.`);
  }
  listen(btnExportXml, 'click', exportXml);

  function exportZip() {
    closeExportMenu();
    const ws = callbacks.getFreshWorkspace();
    const zipBytes = exportWorkspaceToZipBytes(ws);
    triggerDownload(new Blob([zipBytes], { type: 'application/zip' }), 'skyline-workspace.zip');
    callbacks.onAnnounce(`Exported workspace ZIP with ${ws.saves.length} savefiles.`);
  }
  listen(btnExportZip, 'click', exportZip);

  function doExportSelectedZip() {
    closeExportMenu();
    if (selectedKeys.size === 0) return;
    const ws = callbacks.getFreshWorkspace();
    const keys = Array.from(selectedKeys);
    const zipBytes = exportSelectedSavesToZipBytes(ws, keys);
    triggerDownload(
      new Blob([zipBytes], { type: 'application/zip' }),
      `skyline-selected-${keys.length}.zip`
    );
    callbacks.onAnnounce(`Exported ${keys.length} selected savefiles to ZIP.`);
  }

  listen(btnExportSelectedZip, 'click', doExportSelectedZip);
  listen(btnBatchExportZip, 'click', doExportSelectedZip);

  listen(btnSelectAllSaves, 'click', () => {
    if (!lastWorkspace) return;
    if (selectedKeys.size === lastWorkspace.saves.length) {
      selectedKeys.clear();
    } else {
      for (const s of lastWorkspace.saves) selectedKeys.add(s.key);
    }
    render(lastWorkspace);
  });

  listen(btnBatchDeleteSaves, 'click', () => {
    if (selectedKeys.size === 0) return;
    const keys = Array.from(selectedKeys);
    selectedKeys.clear();
    callbacks.onDeleteSaves?.(keys);
  });

  function importJson() {
    showImportDiagnostic('');
    inputImportFile.value = '';
    inputImportFile.click();
  }
  listen(btnImportJson, 'click', importJson);

  listen(inputImportFile, 'change', async () => {
    const file = inputImportFile.files?.[0];
    if (!file) return;
    const request = {};
    pendingImport = request;
    try {
      const text = await file.text();
      if (pendingImport !== request) return;
      const validation = validateImportText(text);
      if (!validation.ok) {
        showImportDiagnostic(validation.message, true);
        callbacks.onAnnounce(validation.message);
        return;
      }
      showImportDiagnostic('');
      callbacks.onImportJson(text);
    } catch (err) {
      if (pendingImport !== request) return;
      const msg = err instanceof Error ? err.message : 'Import failed: invalid or unreadable file.';
      showImportDiagnostic(msg, true);
      callbacks.onAnnounce(msg);
    } finally {
      if (pendingImport === request) pendingImport = null;
    }
  });

  /** @param {Workspace} workspace */
  function render(workspace, statusText = '') {
    if (workspace.activeSaveKey !== lastWorkspace?.activeSaveKey) pendingImport = null;
    lastWorkspace = workspace;
    const active =
      workspace.saves.find((s) => s.key === workspace.activeSaveKey) || workspace.saves[0];
    if (active && document.activeElement !== inputSaveName) {
      inputSaveName.value = active.name;
    }
    if (inputAutosave) inputAutosave.checked = Boolean(workspace.autosave);
    if (statusText && saveStatusEl) saveStatusEl.textContent = statusText;

    syncBatchUi(workspace);

    renderRows(workspace.saves, workspace);
  }

  /** @param {string} key */
  function createSaveRow(key) {
    const element = document.createElement('li');
    element.className = 'save-row';
    element.dataset.saveKey = key;
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'save-select-cb';
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selectedKeys.add(key);
      else selectedKeys.delete(key);
      syncBatchUi(lastWorkspace);
    });

    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'save-item-btn';
    const indicator = document.createElement('span');
    indicator.className = 'save-dot';
    indicator.setAttribute('aria-hidden', 'true');
    const title = document.createElement('span');
    title.className = 'save-item-name';
    const badge = document.createElement('span');
    badge.className = 'badge badge-active-save';
    badge.textContent = 'Active';
    const count = document.createElement('span');
    count.className = 'save-item-meta';
    select.append(indicator, title, badge, count);
    select.addEventListener('click', () => {
      if (lastWorkspace && lastWorkspace.activeSaveKey !== key) callbacks.onSwitchSave(key);
    });

    const sort = document.createElement('div');
    sort.className = 'save-sort-controls';
    let position = 0;
    /** @param {string} icon @param {number} step */
    function moveButton(icon, step) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'save-mini-btn';
      button.innerHTML = renderIconSvg(icon, { size: 12 });
      button.addEventListener('click', () => callbacks.onReorderSave?.(key, position + step));
      return button;
    }
    const up = moveButton('arrow-up', -1);
    const down = moveButton('arrow-down', 1);
    sort.append(up, down);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'roster-delete-btn';
    remove.innerHTML = renderIconSvg('x', { size: 13 });
    remove.addEventListener('click', () => callbacks.onDeleteSave(key));
    element.append(checkbox, select, sort, remove);

    /** @type {unknown[]} */
    let previous = [];
    /** @param {SkylineDocument} save @param {number} index @param {Workspace} workspace */
    function update(save, index, workspace) {
      const active = workspace.activeSaveKey === key;
      const total = workspace.saves.length;
      position = index;
      const checked = selectedKeys.has(key);
      const values = [active, total, position, checked, save.name, save.buildings.length];
      if (values.every((value, i) => value === previous[i]) && checkbox.checked === checked) return;
      previous = values;
      checkbox.checked = checked;
      checkbox.setAttribute('aria-label', `Select savefile ${save.name}`);
      select.setAttribute('aria-current', String(active));
      indicator.classList.toggle('is-active', active);
      badge.hidden = !active;
      setText(title, save.name);
      setText(count, `${save.buildings.length}/${LIMITS.MAX_BUILDINGS_PER_SAVE}`);
      up.disabled = index === 0;
      up.setAttribute('aria-label', `Move ${save.name} up`);
      down.disabled = index === total - 1;
      down.setAttribute('aria-label', `Move ${save.name} down`);
      remove.disabled = total <= 1;
      remove.setAttribute('aria-label', `Delete savefile ${save.name}`);
      remove.dataset.tipDesc = total <= 1 ? 'At least one savefile required' : `Delete ${save.name}`;
    }
    return { element, update };
  }

  return {
    render,
    destroy,
    save: callbacks.onSaveNow,
    createBlank: callbacks.onCreateBlank,
    clone: callbacks.onCloneCurrent,
    exportJson,
    exportXml,
    exportZip,
    importJson,
    /** @param {string} text */
    setStatus(text) {
      if (saveStatusEl) saveStatusEl.textContent = text;
    },
    getSelectedKeys: () => Array.from(selectedKeys),
  };
}
