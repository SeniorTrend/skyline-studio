// Inline Savefiles, Batch Operations, Manual Sorting, Strict Import, and Export Submenu controller.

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

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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
  const selectedKeys = new Set();
  let lastWorkspace = null;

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

  btnRenameSave?.addEventListener('click', () => {
    const next = inputSaveName.value.trim();
    if (next) callbacks.onRenameActive(next);
  });

  inputSaveName?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      const next = inputSaveName.value.trim();
      if (next) callbacks.onRenameActive(next);
    }
  });

  btnSaveNow?.addEventListener('click', () => callbacks.onSaveNow());
  inputAutosave?.addEventListener('change', () => callbacks.onToggleAutosave(inputAutosave.checked));
  btnNewBlank?.addEventListener('click', () => callbacks.onCreateBlank());
  btnCloneSave?.addEventListener('click', () => callbacks.onCloneCurrent());

  btnExportMenuToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!exportSubmenuEl) return;
    const willOpen = exportSubmenuEl.hidden;
    exportSubmenuEl.hidden = !willOpen;
    btnExportMenuToggle.setAttribute('aria-expanded', String(willOpen));
  });

  document.addEventListener('click', (e) => {
    if (!exportSubmenuEl || exportSubmenuEl.hidden) return;
    if (!exportSubmenuEl.contains(e.target) && e.target !== btnExportMenuToggle) {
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
  btnExportJson?.addEventListener('click', exportJson);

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
  btnExportXml?.addEventListener('click', exportXml);

  function exportZip() {
    closeExportMenu();
    const ws = callbacks.getFreshWorkspace();
    const zipBytes = exportWorkspaceToZipBytes(ws);
    triggerDownload(new Blob([zipBytes], { type: 'application/zip' }), 'skyline-workspace.zip');
    callbacks.onAnnounce(`Exported workspace ZIP with ${ws.saves.length} savefiles.`);
  }
  btnExportZip?.addEventListener('click', exportZip);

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

  btnExportSelectedZip?.addEventListener('click', doExportSelectedZip);
  btnBatchExportZip?.addEventListener('click', doExportSelectedZip);

  btnSelectAllSaves?.addEventListener('click', () => {
    if (!lastWorkspace) return;
    if (selectedKeys.size === lastWorkspace.saves.length) {
      selectedKeys.clear();
    } else {
      for (const s of lastWorkspace.saves) selectedKeys.add(s.key);
    }
    render(lastWorkspace);
  });

  btnBatchDeleteSaves?.addEventListener('click', () => {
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
  btnImportJson?.addEventListener('click', importJson);

  inputImportFile?.addEventListener('change', async () => {
    const file = inputImportFile.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const validation = validateImportText(text);
      if (!validation.ok) {
        showImportDiagnostic(validation.message, true);
        callbacks.onAnnounce(validation.message);
        return;
      }
      showImportDiagnostic('');
      callbacks.onImportJson(text);
    } catch (err) {
      const msg = err?.message || 'Import failed: invalid or unreadable file.';
      showImportDiagnostic(msg, true);
      callbacks.onAnnounce(msg);
    }
  });

  function render(workspace, statusText = '') {
    lastWorkspace = workspace;
    const active =
      workspace.saves.find((s) => s.key === workspace.activeSaveKey) || workspace.saves[0];
    if (active && document.activeElement !== inputSaveName) {
      inputSaveName.value = active.name;
    }
    if (inputAutosave) inputAutosave.checked = Boolean(workspace.autosave);
    if (statusText && saveStatusEl) saveStatusEl.textContent = statusText;

    syncBatchUi(workspace);

    savesListEl.innerHTML = '';
    const total = workspace.saves.length;
    workspace.saves.forEach((save, idx) => {
      const isActive = save.key === workspace.activeSaveKey;
      const li = document.createElement('li');
      li.className = 'save-row';
      li.dataset.saveId = save.key;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'save-select-cb';
      cb.checked = selectedKeys.has(save.key);
      cb.setAttribute('aria-label', `Select savefile ${save.name}`);
      cb.addEventListener('change', () => {
        if (cb.checked) selectedKeys.add(save.key);
        else selectedKeys.delete(save.key);
        syncBatchUi(workspace);
      });

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'save-item-btn';
      selectBtn.setAttribute('aria-current', String(isActive));

      const indicator = document.createElement('span');
      indicator.className = `save-dot${isActive ? ' is-active' : ''}`;
      indicator.setAttribute('aria-hidden', 'true');

      const titleSpan = document.createElement('span');
      titleSpan.className = 'save-item-name';
      titleSpan.textContent = save.name;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'save-item-meta';
      metaSpan.textContent = `${save.buildings.length}/${LIMITS.MAX_BUILDINGS_PER_SAVE}`;

      selectBtn.append(indicator, titleSpan);
      if (isActive) {
        const badge = document.createElement('span');
        badge.className = 'badge badge-active-save';
        badge.textContent = 'Active';
        selectBtn.append(badge);
      }
      selectBtn.append(metaSpan);

      selectBtn.addEventListener('click', () => {
        if (!isActive) callbacks.onSwitchSave(save.key);
      });

      const sortWrap = document.createElement('div');
      sortWrap.className = 'save-sort-controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'save-mini-btn';
      upBtn.innerHTML = renderIconSvg('arrow-up', { size: 12 });
      upBtn.disabled = idx === 0;
      upBtn.setAttribute('aria-label', `Move ${save.name} up`);
      upBtn.addEventListener('click', () => callbacks.onReorderSave?.(save.key, idx - 1));

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'save-mini-btn';
      downBtn.innerHTML = renderIconSvg('arrow-down', { size: 12 });
      downBtn.disabled = idx === total - 1;
      downBtn.setAttribute('aria-label', `Move ${save.name} down`);
      downBtn.addEventListener('click', () => callbacks.onReorderSave?.(save.key, idx + 1));

      sortWrap.append(upBtn, downBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'roster-delete-btn';
      delBtn.innerHTML = renderIconSvg('x', { size: 13 });
      delBtn.disabled = total <= 1;
      delBtn.setAttribute('aria-label', `Delete savefile ${save.name}`);
      delBtn.title = total <= 1 ? 'At least one savefile required' : `Delete ${save.name}`;
      delBtn.addEventListener('click', () => callbacks.onDeleteSave(save.key));

      li.append(cb, selectBtn, sortWrap, delBtn);
      savesListEl.appendChild(li);
    });
  }

  return {
    render,
    save: callbacks.onSaveNow,
    createBlank: callbacks.onCreateBlank,
    clone: callbacks.onCloneCurrent,
    exportJson,
    exportXml,
    exportZip,
    importJson,
    setStatus(text) {
      if (saveStatusEl) saveStatusEl.textContent = text;
    },
    getSelectedKeys: () => Array.from(selectedKeys),
  };
}
