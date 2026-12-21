// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
/** @param {Domain.Zone} zone @param {Editor.ZoneFieldCallbacks} callbacks */
export function buildDividerRow(zone, callbacks) {
  const dividerRow = document.createElement('div');
  dividerRow.className = 'zone-divider-row';
  const dividerLabel = document.createElement('label');
  dividerLabel.htmlFor = `zone-div-${zone.key}`;
  dividerLabel.textContent = 'Divider Bar';
  const dividerSelect = document.createElement('select');
  dividerSelect.id = `zone-div-${zone.key}`;
  dividerSelect.className = 'zone-divider-select';
  for (const [val, txt] of [
    ['none', 'None'],
    ['top', 'Top'],
    ['bottom', 'Bottom'],
    ['both', 'Both'],
  ]) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = txt;
    if ((zone.dividerMode || 'none') === val) opt.selected = true;
    dividerSelect.appendChild(opt);
  }
  dividerSelect.addEventListener('change', () => {
    callbacks.onUpdateZone(zone.key, { dividerMode: /** @type {Domain.Zone['dividerMode']} */ (dividerSelect.value) });
  });
  dividerRow.append(dividerLabel, dividerSelect);
  return dividerRow;
}

/** @param {HTMLElement} card @param {Domain.ZoneGeometry} zoneGeometry */
export function syncDivider(card, zoneGeometry) {
  const select = /** @type {HTMLSelectElement | null} */ (card.querySelector('.zone-divider-select'));
  if (select && document.activeElement !== select) select.value = zoneGeometry.dividerMode || 'none';
}
