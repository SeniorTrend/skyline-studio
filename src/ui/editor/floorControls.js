// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
import { LIMITS } from '../../constants.js';
import { numberField } from './numberField.js';

/**
 * @param {Domain.Zone} zone
 * @param {Domain.ZoneGeometry} zoneGeometry
 * @param {Editor.ZoneFieldCallbacks} callbacks
 */
export function buildFloorControls(zone, zoneGeometry, callbacks) {
  const row = document.createElement('div');
  row.className = 'zone-card-inputs';
  const floors = numberField({
    key: `zone-floors-${zone.key}`, label: 'Floors', className: 'zone-floors-input',
    min: LIMITS.MIN_ZONE_FLOORS, max: LIMITS.MAX_ZONE_FLOORS, step: 1, value: zone.floors,
  }, value => {
    if (value >= LIMITS.MIN_ZONE_FLOORS) callbacks.onUpdateZone(zone.key, { floors: Math.round(value) });
  }, callbacks.onSync);
  const height = numberField({
    key: `zone-height-${zone.key}`, label: 'Floor Height (m)', className: 'zone-height-input',
    min: LIMITS.MIN_ZONE_FLOOR_HEIGHT,
    max: zone.kind === 'mechanical' ? LIMITS.MAX_MECH_FLOOR_HEIGHT : LIMITS.MAX_ZONE_FLOOR_HEIGHT,
    step: 0.1, value: zone.floorHeight.toFixed(1),
  }, value => {
    if (value > 0) callbacks.onUpdateZone(zone.key, { floorHeight: value });
  }, callbacks.onSync);
  const span = document.createElement('span');
  span.className = 'zone-span-readout';
  span.textContent = `= ${zoneGeometry.height.toFixed(1)}m`;
  row.append(floors.field, height.field, span);
  return row;
}

/** @param {HTMLElement} card @param {Domain.ZoneGeometry} zoneGeometry */
export function syncFloorControls(card, zoneGeometry) {
  const floorsInput = /** @type {HTMLInputElement | null} */ (card.querySelector('.zone-floors-input'));
  if (floorsInput && document.activeElement !== floorsInput) {
    floorsInput.value = String(zoneGeometry.floors);
  }

  const heightInput = /** @type {HTMLInputElement | null} */ (card.querySelector('.zone-height-input'));
  if (heightInput && document.activeElement !== heightInput) {
    heightInput.value = zoneGeometry.floorHeight.toFixed(1);
  }
  const spanEl = card.querySelector('.zone-span-readout');
  if (spanEl) spanEl.textContent = `= ${zoneGeometry.height.toFixed(1)}m`;
}
