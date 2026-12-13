// @ts-check
/** @import * as Doc from '../types/document.js' */
import { readIdentityFields } from './identityFields.js';
// Strict savefile & workspace import validator distinguishing empty, truncated, invalid,
// and unrecognized file standards.

import { ZONE_KINDS } from '../constants.js';

const RECOGNIZED_SAVE_FORMATS = new Set(['skyline-canvas-save']);
const RECOGNIZED_WORKSPACE_FORMATS = new Set(['skyline-canvas-workspace']);

/** @param {import('../types/domain.js').BuildingInput[]} [buildingsList] */
function collectUnknownZoneWarnings(buildingsList = []) {
  const unknownKinds = new Set();
  let count = 0;
  for (const b of buildingsList) {
    if (!Array.isArray(b?.zones)) continue;
    for (const z of b.zones) {
      const k = typeof z?.kind === 'string' ? z.kind.trim() : '';
      if (k && !ZONE_KINDS.includes(k)) {
        unknownKinds.add(k);
        count += 1;
      }
    }
  }
  if (count === 0) return [];
  const sample = [...unknownKinds].slice(0, 3).map((k) => `"${k}"`).join(', ');
  return [`${count} unrecognized zone type(s) (${sample}) treated as Occupied.`];
}

/** @param {string} trimmed @param {string} parseErrorMessage */
function looksTruncatedJson(trimmed, parseErrorMessage) {
  if (/unexpected end|end of json|unterminated/i.test(parseErrorMessage || '')) {
    return true;
  }
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return false;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{' || ch === '[') depth += 1;
    else if (ch === '}' || ch === ']') depth -= 1;
  }
  return inString || depth > 0;
}

/**
 * @param {unknown} rawText
 * @returns {({ok: true} & Doc.ImportResult) |
 *   {ok: false, errorCode: 'empty' | 'truncated' | 'invalid' | 'unrecognized', message: string}}
 */
export function validateImportText(rawText) {
  const text = typeof rawText === 'string' ? rawText : '';
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      ok: false,
      errorCode: 'empty',
      message: 'Import failed: file is empty.',
    };
  }

  let parsed;
  try {
    parsed = /** @type {Doc.DocumentInput & Partial<Doc.WorkspaceInput> & {format?: unknown}} */ (
      readIdentityFields(JSON.parse(trimmed))
    );
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (looksTruncatedJson(trimmed, errMsg)) {
      return {
        ok: false,
        errorCode: 'truncated',
        message: 'Import failed: file appears truncated or incomplete.',
      };
    }
    return {
      ok: false,
      errorCode: 'invalid',
      message: 'Import failed: invalid or malformed JSON syntax.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errorCode: 'invalid',
      message: 'Import failed: expected a Skyline Studio JSON object.',
    };
  }

  const fmt = typeof parsed.format === 'string' ? parsed.format : '';
  if (RECOGNIZED_SAVE_FORMATS.has(fmt)) {
    if (!Array.isArray(parsed.buildings)) {
      return {
        ok: false,
        errorCode: 'invalid',
        message: 'Import failed: savefile is missing a valid buildings list.',
      };
    }
    return { ok: true, kind: 'save', data: parsed, warnings: collectUnknownZoneWarnings(parsed.buildings) };
  }

  if (RECOGNIZED_WORKSPACE_FORMATS.has(fmt)) {
    if (!Array.isArray(parsed.saves)) {
      return {
        ok: false,
        errorCode: 'invalid',
        message: 'Import failed: workspace file is missing a valid saves list.',
      };
    }
    const allBuildings = parsed.saves.flatMap((s) => (Array.isArray(s?.buildings) ? s.buildings : []));
    return { ok: true, kind: 'workspace', data: /** @type {Doc.WorkspaceInput} */ (parsed), warnings: collectUnknownZoneWarnings(allBuildings) };
  }

  // Backward compatibility: accept legacy savefiles without `format` ONLY if they have valid `buildings` array with building-like objects
  if (!fmt && Array.isArray(parsed.buildings) && (parsed.buildings.length === 0 || typeof parsed.buildings[0]?.x === 'number')) {
    return { ok: true, kind: 'save', data: parsed, warnings: collectUnknownZoneWarnings(parsed.buildings) };
  }

  return {
    ok: false,
    errorCode: 'unrecognized',
    message: fmt
      ? `Import failed: unrecognized format "${fmt}". Expected a Skyline Studio JSON savefile.`
      : 'Import failed: unrecognized file standard. Expected a Skyline Studio JSON savefile.',
  };
}
