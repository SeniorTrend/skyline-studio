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
  const selectedIds = new Set();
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
    const validIds = new Set((workspace?.saves || []).map((s) => s.id));
    for (const id of Array.from(selectedIds)) {
      if (!validIds.has(id)) selectedIds.delete(id);
    }
    const count = selectedIds.size;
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

  btnExportJson?.addEventListener('click', () => {
    closeExportMenu();
    const save = callbacks.getFreshActiveSave();
    const json = exportSavefileToJson(save);
    triggerDownload(
      new Blob([json], { type: 'application/json;charset=utf-8' }),
      `${slugifyFilename(save.name)}.json`
    );
    callbacks.onAnnounce(`Exported ${save.name} as JSON.`);
  });

  btnExportXml?.addEventListener('click', () => {
    closeExportMenu();
    const save = callbacks.getFreshActiveSave();
    const xml = exportSavefileToXml(save);
    triggerDownload(
      new Blob([xml], { type: 'application/xml;charset=utf-8' }),
      `${slugifyFilename(save.name)}.xml`
    );
    callbacks.onAnnounce(`Exported ${save.name} as XML.`);
  });

  btnExportZip?.addEventListener('click', () => {
    closeExportMenu();
    const ws = callbacks.getFreshWorkspace();
    const zipBytes = exportWorkspaceToZipBytes(ws);
    triggerDownload(new Blob([zipBytes], { type: 'application/zip' }), 'skyline-workspace.zip');
    callbacks.onAnnounce(`Exported workspace ZIP with ${ws.saves.length} savefiles.`);
  });

  function doExportSelectedZip() {
    closeExportMenu();
    if (selectedIds.size === 0) return;
    const ws = callbacks.getFreshWorkspace();
    const ids = Array.from(selectedIds);
    const zipBytes = exportSelectedSavesToZipBytes(ws, ids);
    triggerDownload(
      new Blob([zipBytes], { type: 'application/zip' }),
      `skyline-selected-${ids.length}.zip`
    );
    callbacks.onAnnounce(`Exported ${ids.length} selected savefiles to ZIP.`);
  }

  btnExportSelectedZip?.addEventListener('click', doExportSelectedZip);
  btnBatchExportZip?.addEventListener('click', doExportSelectedZip);

  btnSelectAllSaves?.addEventListener('click', () => {
    if (!lastWorkspace) return;
    if (selectedIds.size === lastWorkspace.saves.length) {
      selectedIds.clear();
    } else {
      for (const s of lastWorkspace.saves) selectedIds.add(s.id);
    }
    render(lastWorkspace);
  });

  btnBatchDeleteSaves?.addEventListener('click', () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    selectedIds.clear();
    callbacks.onDeleteSaves?.(ids);
  });

  btnImportJson?.addEventListener('click', () => {
    showImportDiagnostic('');
    inputImportFile.value = '';
    inputImportFile.click();
  });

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
      workspace.saves.find((s) => s.id === workspace.activeSaveId) || workspace.saves[0];
    if (active && document.activeElement !== inputSaveName) {
      inputSaveName.value = active.name;
    }
    if (inputAutosave) inputAutosave.checked = Boolean(workspace.autosave);
    if (statusText && saveStatusEl) saveStatusEl.textContent = statusText;

    syncBatchUi(workspace);

    savesListEl.innerHTML = '';
    const total = workspace.saves.length;
    workspace.saves.forEach((save, idx) => {
      const isActive = save.id === workspace.activeSaveId;
      const li = document.createElement('li');
      li.className = 'save-row';
      li.dataset.saveId = save.id;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'save-select-cb';
      cb.checked = selectedIds.has(save.id);
      cb.setAttribute('aria-label', `Select savefile ${save.name}`);
      cb.addEventListener('change', () => {
        if (cb.checked) selectedIds.add(save.id);
        else selectedIds.delete(save.id);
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
        if (!isActive) callbacks.onSwitchSave(save.id);
      });

      const sortWrap = document.createElement('div');
      sortWrap.className = 'save-sort-controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'save-mini-btn';
      upBtn.innerHTML = renderIconSvg('arrow-up', { size: 12 });
      upBtn.disabled = idx === 0;
      upBtn.setAttribute('aria-label', `Move ${save.name} up`);
      upBtn.addEventListener('click', () => callbacks.onReorderSave?.(save.id, idx - 1));

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'save-mini-btn';
      downBtn.innerHTML = renderIconSvg('arrow-down', { size: 12 });
      downBtn.disabled = idx === total - 1;
      downBtn.setAttribute('aria-label', `Move ${save.name} down`);
      downBtn.addEventListener('click', () => callbacks.onReorderSave?.(save.id, idx + 1));

      sortWrap.append(upBtn, downBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'roster-delete-btn';
      delBtn.innerHTML = renderIconSvg('x', { size: 13 });
      delBtn.disabled = total <= 1;
      delBtn.setAttribute('aria-label', `Delete savefile ${save.name}`);
      delBtn.title = total <= 1 ? 'At least one savefile required' : `Delete ${save.name}`;
      delBtn.addEventListener('click', () => callbacks.onDeleteSave(save.id));

      li.append(cb, selectBtn, sortWrap, delBtn);
      savesListEl.appendChild(li);
    });
  }

  return {
    render,
    setStatus(text) {
      if (saveStatusEl) saveStatusEl.textContent = text;
    },
    getSelectedIds: () => Array.from(selectedIds),
  };
}
