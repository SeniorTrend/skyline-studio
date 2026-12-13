// Coordinate the shared Structure panel. Each control group owns its own DOM updates.
import { computeStructureMetrics } from '../../buildingGeometry.js';
import { createBulkheadControls } from './bulkheadControls.js';
import { createTaperGroups } from './taperGroups.js';
import { createZoneCards } from './zoneCards.js';

export function createStructureTabController(options) {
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
    btnAddTaperGroup.addEventListener('click', () => {
      if (getCurrentBuildingKey()) callbacks.onAddTaperGroup?.();
    });
  }

  if (btnClearZoneHighlight) {
    btnClearZoneHighlight.addEventListener('click', () => {
      callbacks.onHighlightZone?.(null);
    });
  }

  // Clicking empty background inside Structure tab clears active zone highlight (#27)
  const structPane = panelEl?.querySelector('[data-editor-tabpanel="structure"]');
  if (structPane) {
    structPane.addEventListener('click', (e) => {
      if (!getHighlightedZoneKey?.()) return;
      if (e.target.closest('.zone-card') || e.target.closest('button') || e.target.closest('input') || e.target.closest('select')) {
        return;
      }
      callbacks.onHighlightZone?.(null);
    });
  }

  btnAddZone.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onAddZone('occupied');
  });
  btnAddMech.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onAddZone('mechanical');
  });
  if (selectAddZoneKind) {
    selectAddZoneKind.addEventListener('change', () => {
      const chosen = selectAddZoneKind.value;
      selectAddZoneKind.value = '';
      if (getCurrentBuildingKey() && (chosen === 'occupied' || chosen === 'mechanical')) {
        callbacks.onAddZone(chosen);
      }
    });
  }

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

  return { render, reset };
}
