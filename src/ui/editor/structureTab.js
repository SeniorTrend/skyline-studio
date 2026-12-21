// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
// Coordinate the shared Structure panel. Each control group owns its own DOM updates.
import { createControllerScope } from '../controllerScope.js';
import { computeStructureMetrics } from '../../buildingGeometry.js';
import { createBulkheadControls } from './bulkheadControls.js';
import { createTaperGroups } from './taperGroups.js';

/** @param {Editor.StructureTabOptions} options */
export function createStructureTabController(options) {
  const scope = createControllerScope();
  const {
    structLargestWidthEl,
    structSiteWidthEl,
    structSetbacksEl,
    btnAddTaperGroup,
    getCurrentBuildingKey,
    callbacks,
  } = options;
  const bulkhead = createBulkheadControls(options);
  const taperGroups = createTaperGroups(options);

  if (btnAddTaperGroup) {
    scope.listen(btnAddTaperGroup, 'click', () => {
      if (getCurrentBuildingKey()) callbacks.onAddTaperGroup?.();
    });
  }

  /** @param {Domain.Building} selected */
  function syncStructureSummary(selected) {
    const struct = computeStructureMetrics(selected);
    if (structLargestWidthEl) structLargestWidthEl.textContent = `${struct.largestStructuralWidth.toFixed(1)} m`;
    if (structSiteWidthEl) structSiteWidthEl.textContent = `${struct.siteWidth.toFixed(1)} m (${struct.siteUtilization}%)`;
    if (structSetbacksEl) {
      if (struct.hasSetbacks && struct.hasTaper) {
        structSetbacksEl.textContent = 'Stepped & Tapered';
      } else if (struct.hasTaper) {
        structSetbacksEl.textContent = 'Tapered';
      } else if (struct.hasSetbacks) {
        structSetbacksEl.textContent = `${struct.setbackCount} setback${struct.setbackCount === 1 ? '' : 's'}`;
      } else {
        structSetbacksEl.textContent = 'Uniform';
      }
    }
  }

  /** @param {Domain.Building} selected */
  function render(selected) {
    syncStructureSummary(selected);

    bulkhead.render(selected);
    taperGroups.render(selected);
  }

  function reset() {
    taperGroups.reset();
  }

  scope.onDestroy(bulkhead.destroy);
  scope.onDestroy(reset);
  return { render, reset, destroy: scope.destroy };
}
