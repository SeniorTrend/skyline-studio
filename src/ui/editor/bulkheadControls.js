import { BULKHEAD_ALIGNMENT, LIMITS } from '../../constants.js';
import { getBulkheadRect } from '../../buildingGeometry.js';
import { computeRecommendedEquilateralFloors } from '../../buildingSchema.js';
import { clamp, roundTo } from '../../math.js';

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
  let lastRenderedBuilding = null;
  inputBhHeight.addEventListener('input', () => {
    const val = Number(inputBhHeight.value);
    if (getCurrentBuildingKey() && Number.isFinite(val) && val > 0) {
      callbacks.onUpdate({ bulkhead: { height: val } });
    }
  });
  inputBhHeight.addEventListener('blur', () => callbacks.onSync());

  inputBhWidth.addEventListener('input', () => {
    const val = Number(inputBhWidth.value);
    if (getCurrentBuildingKey() && Number.isFinite(val) && val > 0) {
      callbacks.onUpdate({ bulkhead: { width: val } });
    }
  });
  inputBhWidth.addEventListener('blur', () => callbacks.onSync());

  inputBhOffset.addEventListener('input', () => {
    const val = Number(inputBhOffset.value);
    if (getCurrentBuildingKey() && Number.isFinite(val)) {
      callbacks.onUpdate({ bulkhead: { offsetRatio: val / 100 } });
    }
  });
  inputBhOffset.addEventListener('blur', () => callbacks.onSync());

  btnBhLeft.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ bulkhead: { offsetRatio: BULKHEAD_ALIGNMENT.left } });
  });
  btnBhCenter.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ bulkhead: { offsetRatio: BULKHEAD_ALIGNMENT.center } });
  });
  btnBhRight.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ bulkhead: { offsetRatio: BULKHEAD_ALIGNMENT.right } });
  });

  if (inputBhApex) {
    inputBhApex.addEventListener('change', () => {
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
    inputBhIntegrateEq.addEventListener('change', () => {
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
    inputBhIntFloors.addEventListener('input', () => {
      const val = Number(inputBhIntFloors.value);
      if (getCurrentBuildingKey() && Number.isFinite(val)) {
        callbacks.onUpdate({ bulkhead: { integratedFloors: Math.max(0, Math.round(val)) } });
      }
    });
    inputBhIntFloors.addEventListener('blur', () => callbacks.onSync());
  }

  if (inputBhTaperL) {
    inputBhTaperL.addEventListener('input', () => {
      const val = Number(inputBhTaperL.value);
      if (getCurrentBuildingKey() && Number.isFinite(val)) {
        callbacks.onUpdate({
          bulkhead: {
            taperLeftDeg: roundTo(clamp(val, LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1),
          },
        });
      }
    });
    inputBhTaperL.addEventListener('blur', () => callbacks.onSync());
  }

  if (inputBhTaperR) {
    inputBhTaperR.addEventListener('input', () => {
      const val = Number(inputBhTaperR.value);
      if (getCurrentBuildingKey() && Number.isFinite(val)) {
        callbacks.onUpdate({
          bulkhead: {
            taperRightDeg: roundTo(clamp(val, LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1),
          },
        });
      }
    });
    inputBhTaperR.addEventListener('blur', () => callbacks.onSync());
  }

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

  return { render };
}
