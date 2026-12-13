// @ts-check
/** @import * as Domain from '../types/domain.js' */
/** @import * as Doc from '../types/document.js' */
// Boundary between portable documents and the computed building model.
import { LIMITS } from '../constants.js';
import { generateRandomSeedString } from '../math.js';
import { normalizeBuilding, normalizeRandomConfig } from '../buildingSchema.js';
import { validateImportText } from './importValidator.js';

/** @returns {Doc.Config} */
export function createDefaultConfig() {
  return {
    randomConfig: normalizeRandomConfig({}, generateRandomSeedString()),
    camera: null,
  };
}

/**
 * @param {Domain.AuthoredBuilding} b
 * @returns {Domain.AuthoredBuilding}
 */
export function serializeBuildingForSave(b) {
  return {
    key: b.key,
    name: b.name,
    x: b.x,
    width: b.width,
    layer: b.layer,
    tone: b.tone,
    showZoneDividers: Boolean(b.showZoneDividers),
    siteWidthLocked: b.siteWidthLocked !== false,
    userEdited: Boolean(b.userEdited),
    hasCustomName: Boolean(b.hasCustomName),
    hidden: Boolean(b.hidden),
    locked: Boolean(b.locked),
    taperGroups: (b.taperGroups || []).map((g) => ({ ...g })),
    bulkhead: { ...b.bulkhead },
    zones: b.zones.map((z) => ({ ...z })),
  };
}

/**
 * @param {Doc.ConfigInput | undefined} raw
 * @returns {Doc.Config}
 */
export function normalizeConfig(raw, fallbackSeed = generateRandomSeedString()) {
  return {
    randomConfig: normalizeRandomConfig(raw?.randomConfig, fallbackSeed),
    camera:
      raw?.camera &&
      Number.isFinite(Number(raw.camera.zoom)) &&
      Number.isFinite(Number(raw.camera.offsetX)) &&
      Number.isFinite(Number(raw.camera.offsetY))
        ? {
            zoom: Number(raw.camera.zoom),
            offsetX: Number(raw.camera.offsetX),
            offsetY: Number(raw.camera.offsetY),
          }
        : null,
  };
}

/**
 * @param {Doc.DocumentInput} raw
 * @param {string} fallbackKey
 * @param {string} updatedAt
 * @param {string} [fallbackSeed]
 * @returns {Doc.ResolvedDocument}
 */
function resolveSave(raw, fallbackKey, updatedAt, fallbackSeed) {
  const rawBuildings = Array.isArray(raw?.buildings) ? raw.buildings : [];
  const buildings = rawBuildings
    .slice(0, LIMITS.MAX_BUILDINGS_PER_SAVE)
    .map((b, i) => normalizeBuilding(b, `bldg-${i + 1}`));

  return {
    key: String(raw?.key || fallbackKey),
    name: String(raw?.name || 'Untitled Skyline').trim() || 'Untitled Skyline',
    updatedAt: String(raw?.updatedAt || updatedAt),
    buildings,
    config: normalizeConfig(raw?.config, fallbackSeed),
  };
}

/**
 * @param {Doc.DocumentInput} raw
 * @returns {Doc.SkylineDocument}
 */
export function normalizeSavefile(raw, fallbackKey = 'save-1') {
  const save = resolveSave(raw, fallbackKey, new Date().toISOString());
  return { ...save, buildings: save.buildings.map(serializeBuildingForSave) };
}

/**
 * @param {string} jsonText
 * @returns {Doc.ImportResult}
 */
export function parseSkylineImport(jsonText) {
  const validation = validateImportText(jsonText);
  if (!validation.ok) {
    throw Object.assign(new Error(validation.message), { errorCode: validation.errorCode });
  }
  return /** @type {Doc.ImportResult} */ (validation);
}

/**
 * Resolve a standalone save or the active save of a workspace for rendering.
 * Do not generate dates or random seeds for missing metadata in a read-only view.
 * @param {string} jsonText
 */
export function readSkylineDocument(jsonText) {
  const { kind, data } = parseSkylineImport(jsonText);
  if (kind === 'save') return resolveSave(data, 'save-1', '', '');
  const selectedKey = data.activeSaveKey || data.defaultSaveKey;
  const save = data.saves.find(item => item?.key === selectedKey) ?? data.saves[0];
  if (!Array.isArray(save?.buildings)) {
    throw Object.assign(new Error('Workspace has no readable save.'), { errorCode: 'invalid' });
  }
  return resolveSave(save, 'save-1', '', '');
}
