// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
import { LIMITS } from '../../constants.js';
import { clamp, roundTo } from '../../math.js';
import { numberField } from './numberField.js';

/**
 * @param {Domain.Building} building
 * @param {Domain.Zone} zone
 * @param {Domain.ZoneGeometry} zoneGeometry
 * @param {number} zoneIndex
 * @param {Editor.ZoneFieldCallbacks} callbacks
 */
export function buildTaperSetRow(building, zone, zoneGeometry, zoneIndex, callbacks) {
  // Taper Set assignment & Follow-Below flush join row
  const taperSetRow = document.createElement('div');
  taperSetRow.className = 'zone-taper-set-row';

  const grpWrap = document.createElement('div');
  grpWrap.className = 'zone-taper-group-wrap';
  const grpLabel = document.createElement('label');
  const grpSelectKey = `zone-taper-grp-${zone.key}`;
  grpLabel.htmlFor = grpSelectKey;
  grpLabel.textContent = 'Taper Set';
  const groupSelect = document.createElement('select');
  groupSelect.id = grpSelectKey;
  groupSelect.className = 'zone-taper-group-select';
  const noneOpt = document.createElement('option');
  noneOpt.value = '';
  noneOpt.textContent = 'None (Manual)';
  groupSelect.appendChild(noneOpt);
  for (const tg of building.taperGroups || []) {
    const opt = document.createElement('option');
    opt.value = tg.key;
    opt.textContent = tg.name;
    groupSelect.appendChild(opt);
  }
  groupSelect.value = zoneGeometry.taperGroupKey || '';
  groupSelect.addEventListener('change', () => {
    callbacks.onUpdateZone(zone.key, { taperGroupKey: groupSelect.value || null });
  });
  grpWrap.append(grpLabel, groupSelect);
  taperSetRow.appendChild(grpWrap);

  if (zoneIndex > 0) {
    const fbLabel = document.createElement('label');
    fbLabel.className = 'zone-divider-toggle zone-follow-below-wrap';
    const followBelowInput = document.createElement('input');
    followBelowInput.type = 'checkbox';
    followBelowInput.className = 'zone-follow-below-input';
    const lockedBySet = Boolean(zoneGeometry.effectiveFollowBelow && !zoneGeometry.followBelow);
    followBelowInput.checked = Boolean(zoneGeometry.effectiveFollowBelow);
    followBelowInput.disabled = lockedBySet;
    if (lockedBySet) {
      fbLabel.title = 'Flush-joined automatically by its Taper Set';
    }
    followBelowInput.addEventListener('change', () => {
      callbacks.onUpdateZone(zone.key, { followBelow: followBelowInput.checked });
    });
    const fbText = document.createElement('span');
    fbText.textContent = 'Follow Below';
    fbLabel.append(followBelowInput, fbText);
    taperSetRow.appendChild(fbLabel);
  }
  return taperSetRow;
}

/**
 * @param {Domain.Zone} zone
 * @param {Domain.ZoneGeometry} zoneGeometry
 * @param {Editor.ZoneFieldCallbacks} callbacks
 */
export function buildTaperRow(zone, zoneGeometry, callbacks) {
  const row = document.createElement('div');
  row.className = 'zone-taper-row';
  for (const side of ['left', 'right']) {
    const property = side === 'left' ? 'taperLeftDeg' : 'taperRightDeg';
    const { field } = numberField({
      key: `zone-taper-${side[0]}-${zone.key}`, label: side === 'left' ? 'Taper L (°)' : 'Taper R (°)',
      className: `zone-taper-${side}-input`, min: LIMITS.MIN_TAPER_DEG, max: LIMITS.MAX_TAPER_DEG,
      step: 0.5, value: zoneGeometry[property] ?? 0, disabled: Boolean(zoneGeometry.taperGroupKey),
    }, value => {
      callbacks.onUpdateZone(zone.key, {
        [property]: roundTo(clamp(value, LIMITS.MIN_TAPER_DEG, LIMITS.MAX_TAPER_DEG), 1),
      });
    }, callbacks.onSync);
    row.appendChild(field);
  }
  return row;
}

/** @param {HTMLElement} card @param {Domain.ZoneGeometry} zoneGeometry */
export function syncZoneTaper(card, zoneGeometry) {
  const groupSelect = /** @type {HTMLSelectElement | null} */ (card.querySelector('.zone-taper-group-select'));
  if (groupSelect && document.activeElement !== groupSelect) {
    groupSelect.value = zoneGeometry.taperGroupKey || '';
  }
  const followBelowInput = /** @type {HTMLInputElement | null} */ (card.querySelector('.zone-follow-below-input'));
  if (followBelowInput) {
    const lockedBySet = Boolean(zoneGeometry.effectiveFollowBelow && !zoneGeometry.followBelow);
    followBelowInput.checked = Boolean(zoneGeometry.effectiveFollowBelow);
    followBelowInput.disabled = lockedBySet;
  }

  const leftTaperInput = /** @type {HTMLInputElement | null} */ (card.querySelector('.zone-taper-left-input'));
  if (leftTaperInput) {
    leftTaperInput.disabled = Boolean(zoneGeometry.taperGroupKey);
    if (document.activeElement !== leftTaperInput) leftTaperInput.value = String(zoneGeometry.taperLeftDeg ?? 0);
  }
  const rightTaperInput = /** @type {HTMLInputElement | null} */ (card.querySelector('.zone-taper-right-input'));
  if (rightTaperInput) {
    rightTaperInput.disabled = Boolean(zoneGeometry.taperGroupKey);
    if (document.activeElement !== rightTaperInput) rightTaperInput.value = String(zoneGeometry.taperRightDeg ?? 0);
  }
  const widthBoundsEl = card.querySelector('.zone-width-bounds-readout');
  if (widthBoundsEl) {
    const lowerW = zoneGeometry.baseWidth ?? zoneGeometry.width;
    const upperW = zoneGeometry.topWidth ?? zoneGeometry.width;
    widthBoundsEl.textContent = `Lower ${lowerW.toFixed(1)} m · Upper ${upperW.toFixed(1)} m`;
  }
}
