// @ts-check
/** @import * as Doc from './types/document.js' */
import { readIdentityFields, writeIdentityFields } from './storage/identityFields.js';
// Multi-savefile browser storage, configuration persistence, and autosave store.

import { APP_VERSION } from './constants.js';
import {
  createDefaultConfig, normalizeConfig, normalizeSavefile, parseSkylineImport,
} from './storage/document.js';
export { createDefaultConfig, serializeBuildingForSave, readSkylineDocument } from './storage/document.js';
import { createDefaultSkyline } from './presets.js';
import {
  slugifyFilename,
  exportSavefileToJson,
  exportSavefileToXml,
  exportSelectedSavesToZipBytes,
  exportWorkspaceToZipBytes,
} from './storage/exporters.js';
import { validateImportText } from './storage/importValidator.js';

export {
  slugifyFilename,
  exportSavefileToJson,
  exportSavefileToXml,
  exportSelectedSavesToZipBytes,
  exportWorkspaceToZipBytes,
  validateImportText,
};

export const WORKSPACE_STORAGE_KEY = 'skyline-studio:workspace:v1';

/**
 * Multi-savefile workspace store backed by localStorage (or an injected storage adapter for testing).
 * - Autosaving enabled by default
 * - Current active savefile automatically becomes the default savefile
 * @param {Doc.WorkspaceAdapter | null} [storageAdapter]
 */
export function createWorkspaceStorage(storageAdapter = null) {
  const backing =
    storageAdapter ||
    (typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null);

  /** @returns {Doc.Workspace} */
  function createInitialWorkspace() {
    const defaultSave = normalizeSavefile(
      {
        key: 'save-1',
        name: 'Default Skyline',
        updatedAt: new Date().toISOString(),
        buildings: createDefaultSkyline(),
        config: createDefaultConfig(),
      },
      'save-1'
    );
    return {
      schemaVersion: 1,
      appVersion: APP_VERSION,
      activeSaveKey: defaultSave.key,
      defaultSaveKey: defaultSave.key,
      autosave: true,
      saves: [defaultSave],
    };
  }

  /** @returns {Doc.Workspace} */
  function load() {
    if (!backing) return createInitialWorkspace();
    try {
      const raw = backing.getItem(WORKSPACE_STORAGE_KEY);
      if (!raw) return createInitialWorkspace();
      /** @type {Doc.WorkspaceInput} */
      const parsed = readIdentityFields(JSON.parse(raw));
      if (!parsed || !Array.isArray(parsed.saves) || parsed.saves.length === 0) {
        return createInitialWorkspace();
      }
      const saves = parsed.saves.map((s, i) => normalizeSavefile(s, `save-${i + 1}`));
      const preferredKey = parsed.defaultSaveKey || parsed.activeSaveKey || saves[0].key;
      const activeSaveKey = saves.some((s) => s.key === preferredKey) ? preferredKey : saves[0].key;
      return {
        schemaVersion: 1,
        appVersion: APP_VERSION,
        activeSaveKey,
        defaultSaveKey: activeSaveKey,
        autosave: typeof parsed.autosave === 'boolean' ? parsed.autosave : true,
        saves,
      };
    } catch {
      return createInitialWorkspace();
    }
  }

  let workspace = load();

  function persist() {
    if (!backing) return false;
    try {
      workspace.appVersion = APP_VERSION;
      backing.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(writeIdentityFields(workspace)));
      return true;
    } catch {
      return false;
    }
  }

  function nextSaveKey() {
    let n = workspace.saves.length + 1;
    while (workspace.saves.some((s) => s.key === `save-${n}`)) n += 1;
    return `save-${n}`;
  }

  function getWorkspace() {
    return workspace;
  }

  function getActiveSave() {
    return workspace.saves.find((s) => s.key === workspace.activeSaveKey) || workspace.saves[0];
  }

  /** @param {Pick<Doc.DocumentInput, 'buildings' | 'config'>} snapshot */
  function saveActiveSnapshot({ buildings, config }) {
    const active = getActiveSave();
    if (!active) return null;
    const normalized = normalizeSavefile(
      {
        ...active,
        updatedAt: new Date().toISOString(),
        buildings,
        config,
      },
      active.key
    );
    workspace = {
      ...workspace,
      defaultSaveKey: active.key,
      saves: workspace.saves.map((s) => (s.key === active.key ? normalized : s)),
    };
    persist();
    return normalized;
  }

  /** @param {string} key */
  function setActiveSave(key) {
    if (!workspace.saves.some((s) => s.key === key)) return null;
    // Current savefile becomes default savefile automatically
    workspace = {
      ...workspace,
      activeSaveKey: key,
      defaultSaveKey: key,
    };
    persist();
    return getActiveSave();
  }

  /** @param {Doc.DocumentInput} [options] */
  function createSave({ name, buildings = [], config = createDefaultConfig() } = {}) {
    const key = nextSaveKey();
    const save = normalizeSavefile(
      {
        key,
        name: name || `Skyline ${workspace.saves.length + 1}`,
        updatedAt: new Date().toISOString(),
        buildings,
        config,
      },
      key
    );
    workspace = {
      ...workspace,
      activeSaveKey: key,
      defaultSaveKey: key,
      saves: [...workspace.saves, save],
    };
    persist();
    return save;
  }

  /**
   * @param {string} key
   * @param {string} nextName
   * @returns {Doc.SkylineDocument | null}
   */
  function renameSave(key, nextName) {
    const trimmed = String(nextName || '').trim();
    if (!trimmed) return null;
    let updated = null;
    workspace = {
      ...workspace,
      saves: workspace.saves.map((s) => {
        if (s.key !== key) return s;
        updated = { ...s, name: trimmed, updatedAt: new Date().toISOString() };
        return updated;
      }),
    };
    persist();
    return updated;
  }

  /** @param {string} key */
  function deleteSave(key) {
    if (workspace.saves.length <= 1) return false;
    const nextSaves = workspace.saves.filter((s) => s.key !== key);
    if (nextSaves.length === workspace.saves.length) return false;
    const nextActiveKey =
      workspace.activeSaveKey === key ? nextSaves[0].key : workspace.activeSaveKey;
    workspace = {
      ...workspace,
      activeSaveKey: nextActiveKey,
      defaultSaveKey: nextActiveKey,
      saves: nextSaves,
    };
    persist();
    return true;
  }

  /** @param {string[]} [keys] */
  function deleteSaves(keys = []) {
    const toDelete = new Set(Array.isArray(keys) ? keys : []);
    if (toDelete.size === 0) return { deletedCount: 0, recreatedFallback: false };
    const before = workspace.saves.length;
    const remaining = workspace.saves.filter((s) => !toDelete.has(s.key));
    const deletedCount = before - remaining.length;
    if (deletedCount === 0) return { deletedCount: 0, recreatedFallback: false };

    if (remaining.length === 0) {
      workspace = createInitialWorkspace();
      persist();
      return { deletedCount, recreatedFallback: true };
    }

    const nextActiveKey = remaining.some((s) => s.key === workspace.activeSaveKey)
      ? workspace.activeSaveKey
      : remaining[0].key;
    workspace = {
      ...workspace,
      activeSaveKey: nextActiveKey,
      defaultSaveKey: nextActiveKey,
      saves: remaining,
    };
    persist();
    return { deletedCount, recreatedFallback: false };
  }

  /**
   * @param {string} key
   * @param {number} targetIndex
   */
  function reorderSave(key, targetIndex) {
    const idx = workspace.saves.findIndex((s) => s.key === key);
    if (idx === -1) return false;
    const clampedTarget = Math.max(0, Math.min(workspace.saves.length - 1, Math.floor(targetIndex)));
    if (clampedTarget === idx) return false;
    const nextSaves = [...workspace.saves];
    const [moved] = nextSaves.splice(idx, 1);
    nextSaves.splice(clampedTarget, 0, moved);
    workspace = { ...workspace, saves: nextSaves };
    persist();
    return true;
  }

  /** @param {boolean} enabled */
  function setAutosave(enabled) {
    workspace = { ...workspace, autosave: Boolean(enabled) };
    persist();
    return workspace.autosave;
  }

  /** @param {string} jsonText */
  function importSaveFromJsonText(jsonText) {
    const validation = parseSkylineImport(jsonText);
    if (validation.kind === 'workspace' && validation.data.saves.length > 0) {
      let lastCreated = null;
      for (const s of validation.data.saves) {
        const bldgs = Array.isArray(s?.buildings) ? s.buildings : [];
        const sName = String(s?.name || `Imported ${workspace.saves.length + 1}`).trim();
        const sConfig = normalizeConfig(s?.config);
        lastCreated = createSave({ name: sName, buildings: bldgs, config: sConfig });
      }
      if (lastCreated && validation.warnings?.length) {
        lastCreated.importWarnings = validation.warnings;
      }
      return lastCreated;
    }
    const parsed = validation.kind === 'save' ? validation.data : {};
    const buildings = Array.isArray(parsed?.buildings) ? parsed.buildings : [];
    const name = String(parsed?.name || `Imported ${workspace.saves.length + 1}`).trim();
    const config = normalizeConfig(parsed?.config);
    const created = createSave({ name, buildings, config });
    if (created && validation.warnings?.length) {
      created.importWarnings = validation.warnings;
    }
    return created;
  }

  function resetAll() {
    if (backing) {
      try {
        backing.removeItem?.(WORKSPACE_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    workspace = createInitialWorkspace();
    persist();
    return workspace;
  }

  return {
    getWorkspace,
    getActiveSave,
    saveActiveSnapshot,
    setActiveSave,
    createSave,
    renameSave,
    deleteSave,
    deleteSaves,
    reorderSave,
    setAutosave,
    importSaveFromJsonText,
    resetAll,
    persist,
  };
}
