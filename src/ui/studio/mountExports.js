// @ts-check
import { createDownload } from '../download.js';
import {
  exportBuildingToPngBlob,
  exportBuildingToSvg,
  exportSkylineMapToPngBlob,
} from '../../export/visualExporter.js';
import { slugifyFilename } from '../../storage.js';

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'scope' | 'store' | 'workspaceStorage' | 'uiPrefs' | 'getEffectiveBackdrop'
 *   | 'systemHighContrastMq' | 'getSelection' | 'announce'>} options
 */
export function mountExports({
  scope, store, workspaceStorage, uiPrefs, getEffectiveBackdrop, systemHighContrastMq,
  getSelection, announce,
}) {
  const triggerBlobDownload = createDownload(scope);

  /** @param {import('../../types/domain.js').Building | null} target */
  function selected(target) {
    const key = getSelection();
    return target || (key ? store.getByKey(key) : null);
  }

  function getExportRenderFlags() {
    const p = uiPrefs.get();
    return {
      backdrop: getEffectiveBackdrop(),
      isDusk: getEffectiveBackdrop() === 'dusk',
      crispFloorLines: Boolean(p.experimental?.crispFloorLines),
      highContrast: Boolean(p.accessibility?.highContrast || systemHighContrastMq.matches),
    };
  }

  /** @param {import('../../types/domain.js').Building | null} [targetBuilding] */
  async function exportSelectedBuildingPng(targetBuilding = null) {
    const b = selected(targetBuilding);
    if (!b) {
      announce('Select a building first to export as PNG.');
      return;
    }
    const blob = await exportBuildingToPngBlob(b, getExportRenderFlags());
    if (blob) {
      triggerBlobDownload(blob, `${slugifyFilename(b.name)}-1to1.png`);
      announce(`Exported ${b.name} as 1:1 PNG.`);
    }
  }

  /** @param {import('../../types/domain.js').Building | null} [targetBuilding] */
  function exportSelectedBuildingSvg(targetBuilding = null) {
    const b = selected(targetBuilding);
    if (!b) {
      announce('Select a building first to export as SVG.');
      return;
    }
    const svg = exportBuildingToSvg(b, getExportRenderFlags());
    if (svg) {
      triggerBlobDownload(
        new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
        `${slugifyFilename(b.name)}-1to1.svg`
      );
      announce(`Exported ${b.name} as 1:1 SVG.`);
    }
  }

  async function exportSkylineMapPng() {
    const save = workspaceStorage.getActiveSave();
    const res = await exportSkylineMapToPngBlob(store.getAll(), getExportRenderFlags());
    if (res?.blob) {
      triggerBlobDownload(res.blob, `${slugifyFilename(save?.name || 'skyline')}-skyline-1to1.png`);
      announce(
        res.clamped
          ? `Exported skyline map PNG (${res.width}×${res.height} px, clamped to 16384 px limit).`
          : `Exported skyline map as 1:1 PNG (${res.width}×${res.height} px).`
      );
    }
  }

  function closeExportSubmenu() {
    const submenu = document.getElementById('export-submenu');
    const toggle = document.getElementById('btn-export-menu');
    if (submenu) submenu.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  scope.listen(document.getElementById('btn-export-bldg-png'), 'click', () => {
    closeExportSubmenu();
    exportSelectedBuildingPng().catch(() => announce('Could not export the building PNG.'));
  });
  scope.listen(document.getElementById('btn-export-bldg-svg'), 'click', () => {
    closeExportSubmenu();
    exportSelectedBuildingSvg();
  });
  scope.listen(document.getElementById('btn-export-map-png'), 'click', () => {
    closeExportSubmenu();
    exportSkylineMapPng().catch(() => announce('Could not export the skyline PNG.'));
  });

  return { exportSelectedBuildingPng, exportSelectedBuildingSvg, exportSkylineMapPng };
}
