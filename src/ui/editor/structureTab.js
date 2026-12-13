// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
// Coordinate the shared Structure panel. Each control group owns its own DOM updates.
import { createControllerScope } from '../controllerScope.js';
import { computeStructureMetrics } from '../../buildingGeometry.js';
import { createBulkheadControls } from './bulkheadControls.js';
import { createTaperGroups } from './taperGroups.js';
import { createZoneCards } from './zoneCards.js';

/** @param {Editor.TabOptions} options */
export function createStructureTabController(options) {
  const scope = createControllerScope();
  const {
    panelEl,
    structLargestWidthEl,
    structSiteWidthEl,
    structSetbacksEl,
    zoneHighlightBarEl,
    zoneHighlightNameEl,
    btnClearZoneHighlight,
    btnAddTaperGroup,
    btnAddZone,
    btnAddMech,
    selectAddZoneKind,
    getCurrentBuildingKey,
    getHighlightedZoneKey,
    callbacks,
  } = options;
  const bulkhead = createBulkheadControls(options);
  const taperGroups = createTaperGroups(options);
  const zoneCards = createZoneCards(options);

  if (btnAddTaperGroup) {
    scope.listen(btnAddTaperGroup, 'click', () => {
      if (getCurrentBuildingKey()) callbacks.onAddTaperGroup?.();
    });
  }

  if (btnClearZoneHighlight) {
    scope.listen(btnClearZoneHighlight, 'click', () => {
      callbacks.onHighlightZone?.(null);
    });
  }

  // Clicking empty background inside Structure tab clears active zone highlight (#27)
  const structPane = panelEl?.querySelector('[data-editor-tabpanel="structure"]');
  if (structPane) {
    scope.listen(structPane, 'click', (e) => {
      if (!getHighlightedZoneKey?.()) return;
      if (e.target instanceof Element && e.target.closest('.zone-card, button, input, select')) {
        return;
      }
      callbacks.onHighlightZone?.(null);
    });
  }

  scope.listen(btnAddZone, 'click', () => {
    if (getCurrentBuildingKey()) callbacks.onAddZone('occupied');
  });
  scope.listen(btnAddMech, 'click', () => {
    if (getCurrentBuildingKey()) callbacks.onAddZone('mechanical');
  });
  if (selectAddZoneKind) {
    scope.listen(selectAddZoneKind, 'change', () => {
      const chosen = selectAddZoneKind.value;
      selectAddZoneKind.value = '';
      if (getCurrentBuildingKey() && (chosen === 'occupied' || chosen === 'mechanical')) {
        callbacks.onAddZone(chosen);
      }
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

    const highlightedKey = getHighlightedZoneKey?.() || null;
    const highlightedZone = highlightedKey ? selected.zones.find((z) => z.key === highlightedKey) : null;
    if (zoneHighlightBarEl) {
      zoneHighlightBarEl.hidden = !highlightedZone;
      if (zoneHighlightNameEl && highlightedZone) {
        zoneHighlightNameEl.textContent = highlightedZone.label;
      }
    }

    bulkhead.render(selected);
    taperGroups.render(selected);
    zoneCards.render(selected);
  }

  function reset() {
    taperGroups.reset();
    zoneCards.reset();
  }

  scope.onDestroy(bulkhead.destroy);
  scope.onDestroy(reset);
  return { render, reset, destroy: scope.destroy };
}
