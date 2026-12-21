// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
import { createControllerScope } from '../controllerScope.js';
import { BULKHEAD_ALIGNMENT, LIMITS } from '../../constants.js';
import { getBulkheadRect } from '../../buildingGeometry.js';
import { computeRecommendedEquilateralFloors } from '../../buildingSchema.js';
import { clamp, roundTo } from '../../math.js';

/** @param {Editor.StructureTabOptions} options */
export function createBulkheadControls({
  bhElevBadgeEl,
  inputBhHeight,
  inputBhWidth,
  inputBhOffset,
  btnBhLeft,
  btnBhCenter,
  btnBhRight,
  inputBhApex,
  inputBhIntegrateEq,
  bhIntFloorsRow,
  inputBhIntFloors,
  bhIntFloorsHint,
  bhTaperRow,
  inputBhTaperL,
  inputBhTaperR,
  getCurrentBuildingKey,
  callbacks,
}) {
  const scope = createControllerScope();
  /** @type {Domain.Building | null} */
  let lastRenderedBuilding = null;
  scope.listen(inputBhHeight, 'input', () => {
    const val = Number(inputBhHeight.value);
    if (getCurrentBuildingKey() && Number.isFinite(val) && val > 0) {
      callbacks.onUpdate({ bulkhead: { height: val } });
    }
  });
  scope.listen(inputBhHeight, 'blur', () => callbacks.onSync());

  scope.listen(inputBhWidth, 'input', () => {
    const val = Number(inputBhWidth.value);
    if (getCurrentBuildingKey() && Number.isFinite(val) && val > 0) {
      callbacks.onUpdate({ bulkhead: { width: val } });
    }
  });
  scope.listen(inputBhWidth, 'blur', () => callbacks.onSync());

  scope.listen(inputBhOffset, 'input', () => {
    const val = Number(inputBhOffset.value);
    if (getCurrentBuildingKey() && Number.isFinite(val)) {
      callbacks.onUpdate({ bulkhead: { offsetRatio: val / 100 } });
    }
  });
  scope.listen(inputBhOffset, 'blur', () => callbacks.onSync());

  scope.listen(btnBhLeft, 'click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ bulkhead: { offsetRatio: BULKHEAD_ALIGNMENT.left } });
  });
  scope.listen(btnBhCenter, 'click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ bulkhead: { offsetRatio: BULKHEAD_ALIGNMENT.center } });
  });
  scope.listen(btnBhRight, 'click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ bulkhead: { offsetRatio: BULKHEAD_ALIGNMENT.right } });
  });

  if (inputBhApex) {
    scope.listen(inputBhApex, 'change', () => {
      if (!getCurrentBuildingKey()) return;
      const checked = inputBhApex.checked;
      callbacks.onUpdate({
        bulkhead: {
          apexTriangle: checked,
          ...(checked ? { integrateEquilateral: false, integratedFloors: 0 } : {}),
        },
      });
    });
  }

  if (inputBhIntegrateEq) {
    scope.listen(inputBhIntegrateEq, 'change', () => {
      if (!getCurrentBuildingKey()) return;
      const checked = inputBhIntegrateEq.checked;
      if (!checked) {
        callbacks.onUpdate({ bulkhead: { integrateEquilateral: false, integratedFloors: 0 } });
      } else {
        const zoneGeometries = lastRenderedBuilding?.zoneGeometries || [];
        const topZoneGeometry = zoneGeometries[zoneGeometries.length - 1] || null;
        const recFloors = computeRecommendedEquilateralFloors(
          topZoneGeometry,
          lastRenderedBuilding?.bulkhead?.height || 6
        );
        callbacks.onUpdate({
          bulkhead: {
            integrateEquilateral: true,
            apexTriangle: false,
            integratedFloors: recFloors,
          },
        });
      }
    });
  }

  if (inputBhIntFloors) {
    scope.listen(inputBhIntFloors, 'input', () => {
      const val = Number(inputBhIntFloors.value);
      if (getCurrentBuildingKey() && Number.isFinite(val)) {
        callbacks.onUpdate({ bulkhead: { integratedFloors: Math.max(0, Math.round(val)) } });
      }
    });
    scope.listen(inputBhIntFloors, 'blur', () => callbacks.onSync());
  }

  if (inputBhTaperL) {
    scope.listen(inputBhTaperL, 'input', () => {
      const val = Number(inputBhTaperL.value);
      if (getCurrentBuildingKey() && Number.isFinite(val)) {
        callbacks.onUpdate({
          bulkhead: {
            taperLeftDeg: roundTo(clamp(val, LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1),
          },
        });
      }
    });
    scope.listen(inputBhTaperL, 'blur', () => callbacks.onSync());
  }

  if (inputBhTaperR) {
    scope.listen(inputBhTaperR, 'input', () => {
      const val = Number(inputBhTaperR.value);
      if (getCurrentBuildingKey() && Number.isFinite(val)) {
        callbacks.onUpdate({
          bulkhead: {
            taperRightDeg: roundTo(clamp(val, LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1),
          },
        });
      }
    });
    scope.listen(inputBhTaperR, 'blur', () => callbacks.onSync());
  }

  /** @param {Domain.Bulkhead} bulkhead @param {boolean} isIntegrated @param {number} maxAbsorb */
  function syncCrownControls(bulkhead, isIntegrated, maxAbsorb) {
    if (inputBhApex) inputBhApex.checked = Boolean(bulkhead.apexTriangle);
    if (inputBhIntegrateEq) inputBhIntegrateEq.checked = isIntegrated;
    if (bhIntFloorsRow) bhIntFloorsRow.hidden = !isIntegrated;
    if (inputBhIntFloors) {
      inputBhIntFloors.max = String(maxAbsorb);
      if (document.activeElement !== inputBhIntFloors) {
        inputBhIntFloors.value = String(bulkhead.integratedFloors ?? 0);
      }
    }
    if (bhIntFloorsHint) bhIntFloorsHint.textContent = `max ${maxAbsorb}`;
    if (bhTaperRow) bhTaperRow.hidden = Boolean(bulkhead.apexTriangle || isIntegrated);
    if (inputBhTaperL && document.activeElement !== inputBhTaperL) {
      inputBhTaperL.value = String(bulkhead.taperLeftDeg ?? 0);
    }
    if (inputBhTaperR && document.activeElement !== inputBhTaperR) {
      inputBhTaperR.value = String(bulkhead.taperRightDeg ?? 0);
    }
  }

  /** @param {Domain.Building} selected */
  function render(selected) {
    lastRenderedBuilding = selected;
    const bhRect = getBulkheadRect(selected);
    if (bhElevBadgeEl) {
      bhElevBadgeEl.textContent = `${bhRect.yBottom.toFixed(1)}–${bhRect.yTop.toFixed(1)}m`;
    }

    const topZone =
      Array.isArray(selected.zoneGeometries) && selected.zoneGeometries.length > 0
        ? selected.zoneGeometries[selected.zoneGeometries.length - 1]
        : null;
    const roofWidth = topZone && topZone.topWidth > 0 ? topZone.topWidth : (topZone?.width || selected.width);
    const bulkhead = selected.bulkhead;
    const isIntegrated = Boolean(bulkhead.integrateEquilateral);
    const maxAbsorb = Math.max(0, Math.round(topZone?.floors ?? 1) - 1);

    inputBhWidth.max = String(Math.max(LIMITS.MIN_BULKHEAD_WIDTH, roundTo(roofWidth - 2, 1)));
    inputBhWidth.disabled = isIntegrated;
    inputBhOffset.disabled = isIntegrated;
    btnBhLeft.disabled = isIntegrated;
    btnBhCenter.disabled = isIntegrated;
    btnBhRight.disabled = isIntegrated;
    if (document.activeElement !== inputBhHeight) {
      inputBhHeight.value = bulkhead.height.toFixed(1);
    }
    if (document.activeElement !== inputBhWidth) {
      inputBhWidth.value = String(bulkhead.width);
    }
    const offsetPct = Math.round(bulkhead.offsetRatio * 100);
    if (document.activeElement !== inputBhOffset) inputBhOffset.value = String(offsetPct);

    btnBhLeft.setAttribute('aria-pressed', String(bulkhead.offsetRatio <= 0.25));
    btnBhCenter.setAttribute(
      'aria-pressed',
      String(bulkhead.offsetRatio >= 0.4 && bulkhead.offsetRatio <= 0.6)
    );
    btnBhRight.setAttribute('aria-pressed', String(bulkhead.offsetRatio >= 0.75));

    syncCrownControls(bulkhead, isIntegrated, maxAbsorb);
  }

  return { render, destroy: scope.destroy };
}
