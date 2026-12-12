// General tab controller for the Building Editor:
// Name + reroll, CTBUH-style Building Information spec table, Layer, Site Width, and Position X.

import { computeBuildingMetrics } from '../../buildingGeometry.js';
import { renderIconSvg } from '../icons.js';
import { syncRangeVisual } from '../rangeSlider.js';

export function createGeneralTabController({
  inputName,
  btnRerollName,
  metricArchHeightEl,
  metricTipEl,
  metricRoofEl,
  metricTopFloorEl,
  metricFloorsInclEl,
  metricFloorsExclEl,
  btnLayerFg,
  btnLayerBg,
  inputWidthRange,
  inputWidthNum,
  btnSiteWidthLock,
  inputXNum,
  getCurrentBuildingKey,
  callbacks,
}) {
  let lastSiteWidthLocked = true;
  inputName.addEventListener('input', () => {
    if (!getCurrentBuildingKey()) return;
    callbacks.onUpdate({ name: inputName.value, hasCustomName: true, userEdited: true }, { keepTitleSynced: true });
  });
  inputName.addEventListener('blur', () => callbacks.onSync());

  btnRerollName.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onRerollName();
  });

  btnLayerFg.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ layer: 'foreground' });
  });
  btnLayerBg.addEventListener('click', () => {
    if (getCurrentBuildingKey()) callbacks.onUpdate({ layer: 'background' });
  });

  inputWidthRange.addEventListener('input', () => {
    const val = Number(inputWidthRange.value);
    if (getCurrentBuildingKey() && Number.isFinite(val)) {
      inputWidthNum.value = String(val);
      callbacks.onUpdate({ width: val });
    }
  });
  inputWidthNum.addEventListener('input', () => {
    const val = Number(inputWidthNum.value);
    if (getCurrentBuildingKey() && Number.isFinite(val)) callbacks.onUpdate({ width: val });
  });
  inputWidthNum.addEventListener('blur', () => callbacks.onSync());

  if (btnSiteWidthLock) {
    btnSiteWidthLock.addEventListener('click', () => {
      if (!getCurrentBuildingKey()) return;
      callbacks.onUpdate({ siteWidthLocked: !lastSiteWidthLocked });
    });
  }

  inputXNum.addEventListener('input', () => {
    const val = Number(inputXNum.value);
    if (getCurrentBuildingKey() && Number.isFinite(val)) callbacks.onUpdate({ x: val });
  });
  inputXNum.addEventListener('blur', () => callbacks.onSync());

  function render(selected) {
    if (document.activeElement !== inputName) {
      inputName.value = selected.name;
    }
    const isCustom = Boolean(selected.hasCustomName);
    btnRerollName.classList.toggle('is-custom-name-warn', isCustom);
    btnRerollName.dataset.customNameWarn = String(isCustom);
    btnRerollName.setAttribute(
      'data-tip-desc',
      isCustom
        ? 'Warning: this building was manually renamed. Rerolling will overwrite your custom name.'
        : 'Generate another authentic urban building name.'
    );

    const metrics = computeBuildingMetrics(selected);
    if (metricArchHeightEl) metricArchHeightEl.textContent = `${metrics.architecturalHeight.toFixed(1)} m`;
    if (metricTipEl) metricTipEl.textContent = `${metrics.tip.toFixed(1)} m`;
    if (metricRoofEl) metricRoofEl.textContent = `${metrics.roof.toFixed(1)} m`;
    if (metricTopFloorEl) metricTopFloorEl.textContent = `${metrics.topFloor.toFixed(1)} m`;
    if (metricFloorsInclEl) metricFloorsInclEl.textContent = String(metrics.floorCountInclMech);
    if (metricFloorsExclEl) metricFloorsExclEl.textContent = String(metrics.floorCountExclMech);

    btnLayerFg.setAttribute('aria-pressed', String(selected.layer === 'foreground'));
    btnLayerBg.setAttribute('aria-pressed', String(selected.layer === 'background'));

    inputWidthRange.value = String(selected.width);
    inputWidthRange.setAttribute('aria-valuetext', `${selected.width} meters`);
    syncRangeVisual(inputWidthRange);
    if (document.activeElement !== inputWidthNum) inputWidthNum.value = String(selected.width);
    if (btnSiteWidthLock) {
      lastSiteWidthLocked = selected.siteWidthLocked !== false;
      btnSiteWidthLock.setAttribute('aria-pressed', String(lastSiteWidthLocked));
      btnSiteWidthLock.classList.toggle('is-locked', lastSiteWidthLocked);
      btnSiteWidthLock.innerHTML = renderIconSvg(lastSiteWidthLocked ? 'lock' : 'unlock', { size: 13 });
      btnSiteWidthLock.setAttribute(
        'aria-label',
        lastSiteWidthLocked ? 'Site width locked (click to allow shrinking building)' : 'Site width unlocked (click to lock)'
      );
      btnSiteWidthLock.setAttribute(
        'data-tip-title',
        lastSiteWidthLocked ? 'Site Width Locked' : 'Site Width Unlocked'
      );
      btnSiteWidthLock.setAttribute(
        'data-tip-desc',
        lastSiteWidthLocked
          ? 'Locked: site can expand up to 200 m, but cannot shrink smaller than the building bulk. Click to unlock.'
          : 'Unlocked: shrinking Site Width also shrinks wider floor zones to fit. Click to lock.'
      );
    }
    if (document.activeElement !== inputXNum) inputXNum.value = String(selected.x);
  }

  return { render };
}
