// @ts-check
/** @import {SkylineDocument, Workspace} from '../types/document.js' */
import { writeIdentityFields } from './identityFields.js';
// Savefile and workspace exporters (JSON, XML, PKZIP) plus filename/XML escaping helpers.

import { APP_VERSION } from '../constants.js';
import { buildZipArchive } from '../zip.js';

/** @param {string} name */
export function slugifyFilename(name) {
  return (
    String(name || 'skyline')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'skyline'
  );
}

/** @param {unknown} str */
export function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** @param {SkylineDocument} savefile */
export function exportSavefileToJson(savefile) {
  return JSON.stringify(
    {
      format: 'skyline-canvas-save',
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      name: savefile.name,
      updatedAt: savefile.updatedAt,
      config: savefile.config,
      buildings: writeIdentityFields(savefile.buildings),
    },
    null,
    2
  );
}

/** @param {SkylineDocument} savefile */
export function exportSavefileToXml(savefile) {
  const rc = savefile.config.randomConfig;
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<skylineSave appVersion="${escapeXml(APP_VERSION)}" name="${escapeXml(savefile.name)}" updatedAt="${escapeXml(savefile.updatedAt)}">`,
    '  <config>',
    `    <random count="${rc.count}" minHeight="${rc.minHeight}" maxHeight="${rc.maxHeight}" distribution="${escapeXml(rc.distribution)}" mean="${rc.mean}" stdDev="${rc.stdDev}" includeBackgroundLayer="${rc.includeBackgroundLayer}" seed="${escapeXml(rc.seed)}" />`,
  ];

  if (savefile.config.camera) {
    const c = savefile.config.camera;
    lines.push(
      `    <camera zoom="${c.zoom}" offsetX="${c.offsetX}" offsetY="${c.offsetY}" />`
    );
  }
  lines.push('  </config>');
  lines.push(`  <buildings count="${savefile.buildings.length}">`);

  for (const b of savefile.buildings) {
    lines.push(
      `    <building id="${escapeXml(b.key)}" name="${escapeXml(b.name)}" x="${b.x}" width="${b.width}" layer="${escapeXml(b.layer)}" tone="${escapeXml(b.tone)}" showZoneDividers="${Boolean(b.showZoneDividers)}">`
    );
    lines.push(
      `      <bulkhead width="${b.bulkhead.width}" height="${b.bulkhead.height}" offsetRatio="${b.bulkhead.offsetRatio}" taperLeftDeg="${b.bulkhead.taperLeftDeg || 0}" taperRightDeg="${b.bulkhead.taperRightDeg || 0}" apexTriangle="${Boolean(b.bulkhead.apexTriangle)}" integrateEquilateral="${Boolean(b.bulkhead.integrateEquilateral)}" integratedFloors="${b.bulkhead.integratedFloors || 0}"${b.bulkhead.parapet ? ' parapet="true"' : ''} />`
    );
    if (Array.isArray(b.taperGroups) && b.taperGroups.length > 0) {
      lines.push('      <taperGroups>');
      for (const tg of b.taperGroups) {
        lines.push(
          `        <taperGroup id="${escapeXml(tg.key)}" name="${escapeXml(tg.name)}" mode="${escapeXml(tg.mode)}" symmetric="${Boolean(tg.symmetric)}" taperLeftDeg="${tg.taperLeftDeg}" taperRightDeg="${tg.taperRightDeg}" targetTopWidth="${tg.targetTopWidth}" followBelow="${Boolean(tg.followBelow)}" />`
        );
      }
      lines.push('      </taperGroups>');
    }
    lines.push('      <zones>');
    for (const zone of b.zones) {
      // XML v1 retains inactive mechanical fields on occupied and lobby records.
      const z = /** @type {import('../types/domain.js').ZoneInput} */ (zone);
      const screen = z.facadeScreen ? ` facadeScreen="${escapeXml(z.facadeScreen)}"` : '';
      lines.push(
        `        <zone id="${escapeXml(z.key)}" label="${escapeXml(z.label)}" kind="${escapeXml(z.kind)}" floors="${z.floors}" floorHeight="${z.floorHeight}" width="${z.width ?? ''}" offsetRatio="${z.offsetRatio ?? 0.5}" taperLeftDeg="${z.taperLeftDeg || 0}" taperRightDeg="${z.taperRightDeg || 0}" taperGroupId="${escapeXml(z.taperGroupKey || '')}" followBelow="${Boolean(z.followBelow)}" dividerMode="${escapeXml(z.dividerMode || 'none')}" mechStyle="${escapeXml(z.mechStyle)}" barWidthRatio="${z.barWidthRatio}" barHeightRatio="${z.barHeightRatio}" barcodeFacadeWidth="${z.barcodeFacadeWidth}" barcodeLouverWidth="${z.barcodeLouverWidth}" barcodeSpanRatio="${z.barcodeSpanRatio}"${screen} />`
      );
    }
    lines.push('      </zones>');
    lines.push('    </building>');
  }

  lines.push('  </buildings>');
  lines.push('</skylineSave>');
  return lines.join('\n');
}

/** @param {Workspace} workspace */
export function exportWorkspaceToZipBytes(workspace) {
  const entries = [];
  const usedSlugs = new Set();

  const manifestSaves = [];
  for (const save of workspace.saves) {
    let slug = slugifyFilename(save.name);
    let n = 2;
    while (usedSlugs.has(slug)) {
      slug = `${slugifyFilename(save.name)}-${n++}`;
    }
    usedSlugs.add(slug);

    const jsonPath = `saves/${slug}.json`;
    const xmlPath = `saves/${slug}.xml`;
    entries.push({ name: jsonPath, content: exportSavefileToJson(save) });
    entries.push({ name: xmlPath, content: exportSavefileToXml(save) });

    manifestSaves.push({
      id: save.key,
      name: save.name,
      updatedAt: save.updatedAt,
      buildingCount: save.buildings.length,
      jsonPath,
      xmlPath,
    });
  }

  entries.unshift({
    name: 'workspace.json',
    content: JSON.stringify(
      {
        format: 'skyline-canvas-workspace',
        appVersion: APP_VERSION,
        exportedAt: new Date().toISOString(),
        activeSaveId: workspace.activeSaveKey,
        defaultSaveId: workspace.defaultSaveKey,
        autosave: workspace.autosave,
        saves: manifestSaves,
      },
      null,
      2
    ),
  });

  return buildZipArchive(entries);
}

/** @param {Workspace} workspace @param {string[]} [saveKeys] */
export function exportSelectedSavesToZipBytes(workspace, saveKeys = []) {
  const wanted = new Set(Array.isArray(saveKeys) ? saveKeys : []);
  const selectedSaves = (workspace?.saves || []).filter((s) => wanted.has(s.key));
  const filteredWorkspace = {
    ...workspace,
    saves: selectedSaves.length > 0 ? selectedSaves : workspace?.saves || [],
  };
  return exportWorkspaceToZipBytes(filteredWorkspace);
}
