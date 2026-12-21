// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
import { LIMITS } from '../../constants.js';
import { clamp, roundTo } from '../../math.js';
import { numberField } from './numberField.js';

/**
 * @param {string} side
 * @param {number} offset
 * @param {number} slack
 * @param {HTMLInputElement} width
 * @param {string} zoneKey
 * @param {Editor.ZoneFieldCallbacks} callbacks
 */
function offsetField(side, offset, slack, width, zoneKey, callbacks) {
  return numberField({
    key: `zone-${side}-off-${zoneKey}`,
    label: side === 'left' ? 'Left Offset (m)' : 'Right Offset (m)',
    className: `zone-${side}-offset-input`,
    min: 0, max: roundTo(slack, 1), step: 0.5, value: offset,
  }, value => {
    const available = Number(width.dataset.siteWidth) - Number(width.value);
    if (available <= 0.01) return;
    const left = side === 'left' ? value : available - value;
    callbacks.onUpdateZone(zoneKey, { offsetRatio: clamp(left / available, 0, 1) });
  }, callbacks.onSync).field;
}

/**
 * @param {Domain.Building} building
 * @param {Domain.Zone} zone
 * @param {Domain.ZoneGeometry} zoneGeometry
 * @param {Editor.ZonePosition} positionMode
 * @param {Editor.ZoneFieldCallbacks} callbacks
 */
export function buildWidthControls(building, zone, zoneGeometry, positionMode, callbacks) {
  const widthRow = document.createElement('div');
  widthRow.className = 'zone-width-row';
  const { field, input: widthInput } = numberField({
    key: `zone-width-${zone.key}`, label: zone.kind === 'lobby' ? 'Lobby Width (m)' : 'Zone Width (m)',
    className: 'zone-width-input', min: Math.min(LIMITS.MIN_ZONE_WIDTH, building.width),
    max: LIMITS.MAX_WIDTH, step: 1, value: zoneGeometry.width,
  }, value => {
    if (value > 0) callbacks.onUpdateZone(zone.key, { width: value });
  }, callbacks.onSync);
  widthInput.dataset.siteWidth = String(building.width);
  widthRow.append(field);
  if (positionMode === 'align' || positionMode === 'both') {
    const alignment = numberField({
      key: `zone-align-${zone.key}`, label: 'Align (%)', className: 'zone-align-input',
      min: 0, max: 100, step: 5, value: Math.round((zoneGeometry.offsetRatio ?? 0.5) * 100),
    }, value => callbacks.onUpdateZone(zone.key, { offsetRatio: clamp(value / 100, 0, 1) }), callbacks.onSync);
    widthRow.append(alignment.field);
    const alignPresets = document.createElement('div');
    alignPresets.className = 'zone-align-presets';
    alignPresets.setAttribute('role', 'group');
    alignPresets.setAttribute('aria-label', `${zone.label} horizontal alignment`);
    for (const [labelTxt, ratioVal] of /** @type {const} */ ([
      ['L', 0],
      ['C', 0.5],
      ['R', 1],
    ])) {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'btn btn-xs zone-align-preset-btn';
      pBtn.dataset.ratio = String(ratioVal);
      pBtn.textContent = labelTxt;
      pBtn.setAttribute(
        'aria-pressed',
        String(Math.abs((zoneGeometry.offsetRatio ?? 0.5) - ratioVal) <= 0.12)
      );
      pBtn.addEventListener('click', () => {
        callbacks.onUpdateZone(zone.key, { offsetRatio: ratioVal });
      });
      alignPresets.appendChild(pBtn);
    }
    widthRow.append(alignPresets);
  }

  let offsetRow = null;
  if (positionMode === 'offset' || positionMode === 'both') {
    offsetRow = document.createElement('div');
    offsetRow.className = 'zone-offset-row';
    const slack = Math.max(0, building.width - zoneGeometry.width);
    const left = roundTo(slack * (zoneGeometry.offsetRatio ?? 0.5), 1);
    const right = roundTo(Math.max(0, slack - left), 1);
    offsetRow.append(
      offsetField('left', left, slack, widthInput, zone.key, callbacks),
      offsetField('right', right, slack, widthInput, zone.key, callbacks)
    );
  }
  return { widthRow, offsetRow };
}

/**
 * @param {HTMLElement} card
 * @param {Domain.ZoneGeometry} zoneGeometry
 * @param {Domain.Building} building
 * @param {boolean} isFlush
 */
function syncOffsets(card, zoneGeometry, building, isFlush) {
  const slack = Math.max(0, building.width - zoneGeometry.width);
  const leftOffVal = roundTo(slack * (zoneGeometry.offsetRatio ?? 0.5), 1);
  const rightOffVal = roundTo(Math.max(0, slack - leftOffVal), 1);
  const leftInput = /** @type {HTMLInputElement | null} */ (card.querySelector('.zone-left-offset-input'));
  if (leftInput) {
    leftInput.disabled = isFlush;
    leftInput.max = String(roundTo(slack, 1));
    if (document.activeElement !== leftInput) leftInput.value = String(leftOffVal);
  }
  const rightInput = /** @type {HTMLInputElement | null} */ (card.querySelector('.zone-right-offset-input'));
  if (rightInput) {
    rightInput.disabled = isFlush;
    rightInput.max = String(roundTo(slack, 1));
    if (document.activeElement !== rightInput) rightInput.value = String(rightOffVal);
  }
}

/**
 * @param {HTMLElement} card
 * @param {Domain.ZoneGeometry} zoneGeometry
 * @param {Domain.Building} building
 */
export function syncZoneWidth(card, zoneGeometry, building) {
  const widthInput = /** @type {HTMLInputElement | null} */ (card.querySelector('.zone-width-input'));
  const isFlush = Boolean(zoneGeometry.effectiveFollowBelow);
  if (widthInput) {
    widthInput.min = String(Math.min(LIMITS.MIN_ZONE_WIDTH, building.width));
    widthInput.max = String(LIMITS.MAX_WIDTH);
    widthInput.dataset.siteWidth = String(building.width);
    widthInput.disabled = isFlush;
    if (document.activeElement !== widthInput) {
      widthInput.value = String(zoneGeometry.width);
    }
  }

  const alignInput = /** @type {HTMLInputElement | null} */ (card.querySelector('.zone-align-input'));
  if (alignInput) {
    alignInput.disabled = isFlush;
    if (document.activeElement !== alignInput) {
      alignInput.value = String(Math.round((zoneGeometry.offsetRatio ?? 0.5) * 100));
    }
  }
  for (const pBtn of /** @type {NodeListOf<HTMLButtonElement>} */ (card.querySelectorAll('.zone-align-preset-btn'))) {
    pBtn.disabled = isFlush;
    const ratio = Number(pBtn.dataset.ratio);
    pBtn.setAttribute('aria-pressed', String(Math.abs((zoneGeometry.offsetRatio ?? 0.5) - ratio) <= 0.12));
  }
  syncOffsets(card, zoneGeometry, building, isFlush);
}
