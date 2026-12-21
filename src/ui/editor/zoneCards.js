// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
import { renderIconSvg } from '../icons.js';
import { createKeyedList } from '../keyedList.js';
import { buildFloorControls, syncFloorControls } from './floorControls.js';
import { buildWidthControls, syncZoneWidth } from './footprintControls.js';
import { buildTaperSetRow, buildTaperRow, syncZoneTaper } from './taperControls.js';
import { buildDividerRow, syncDivider } from './dividerControls.js';
import { buildMechStylePanel, syncMechanicalControls } from './mechanicalControls.js';

/** @param {Editor.ZonesTabOptions} options */
export function createZoneCards({ zonesListEl, getZonePositionMode, callbacks }) {
  const renderRows = createKeyedList(zonesListEl, createCard);

  /** @param {string} key */
  function createCard(key) {
    const element = document.createElement('div');
    element.className = 'zone-card';
    element.dataset.zoneKey = key;
    /** @type {string | undefined} */
    let previousLayout;
    /** @type {Domain.Zone} */
    let current;
    /** @param {Domain.Zone} zone @param {number} _rowIndex @param {Editor.ZoneCardState} state */
    function update(zone, _rowIndex, state) {
      const { building, positionMode, zoneIndex, groupLayout } = state;
      const geometry = building.zoneGeometries[zoneIndex];
      current = zone;
      const layout = JSON.stringify([building.key, building.locked, zoneIndex, zone.kind, zone.label,
        zone.kind === 'mechanical' ? zone.mechStyle : null,
        zone.unknownKind, positionMode, groupLayout]);
      if (previousLayout !== layout) {
        previousLayout = layout;
        element.replaceChildren();
        addControls(element, building, zoneIndex, positionMode, () => current);
      } else {
        syncZoneHeader(element, geometry);
        syncFloorControls(element, geometry);
        syncZoneTaper(element, geometry);
        syncDivider(element, geometry);
        if (geometry.kind === 'mechanical') syncMechanicalControls(element, geometry);
      }
      syncZoneWidth(element, geometry, building);
      if (building.locked) {
        for (const control of element.querySelectorAll('input, select, button')) control.setAttribute('disabled', '');
      }
      const up = /** @type {HTMLButtonElement | null} */ (element.querySelector('.zone-move-up'));
      if (up) up.disabled = building.locked || zone.kind === 'lobby' || zoneIndex === building.zones.length - 1;
    }
    return { element, update };
  }

  /**
   * @param {HTMLElement} card
   * @param {Domain.Building} building
   * @param {number} zoneIndex
   * @param {Editor.ZonePosition} positionMode
   * @param {() => Domain.Zone} getCurrentZone
   */
  function addControls(card, building, zoneIndex, positionMode, getCurrentZone) {
    const zone = building.zones[zoneIndex];
    const zoneGeometry = building.zoneGeometries[zoneIndex];
    card.dataset.kind = zone.kind;

    const topRow = document.createElement('div');
    topRow.className = 'zone-card-top';

    let kindEl;
    if (zone.kind === 'lobby') {
      kindEl = document.createElement('span');
      kindEl.className = 'zone-kind-locked';
      kindEl.textContent = 'Lobby';
      kindEl.title = 'Lobby cannot be removed';
    } else {
      const kindSelect = document.createElement('select');
      kindSelect.className = 'zone-kind-select';
      kindSelect.setAttribute('aria-label', `Zone ${zoneIndex + 1} type`);
      for (const [val, text] of [
        ['occupied', 'Occupied'],
        ['mechanical', 'Mechanical'],
      ]) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = text;
        kindSelect.appendChild(opt);
      }
      kindSelect.value = zone.kind;
      kindSelect.addEventListener('change', () => {
        const nextKind = kindSelect.value;
        /** @type {Domain.ZoneInput} */
        const patch = { kind: nextKind };
        if (nextKind === 'mechanical' && getCurrentZone().floorHeight < 4.5) patch.floorHeight = 6.0;
        callbacks.onUpdateZone(zone.key, patch);
      });
      kindEl = kindSelect;
    }

    const elevBadge = document.createElement('span');
    elevBadge.className = 'zone-elev-badge';
    elevBadge.textContent = `${zoneGeometry.yBottom.toFixed(1)}–${zoneGeometry.yTop.toFixed(1)}m`;

    const controls = document.createElement('div');
    controls.className = 'zone-card-controls';

    const btnUp = document.createElement('button');
    btnUp.type = 'button';
    btnUp.className = 'btn btn-xs zone-move-up';
    btnUp.innerHTML = renderIconSvg('arrow-up', { size: 12 }) + 'Higher';
    btnUp.setAttribute('aria-label', `Move ${zone.label} higher`);
    btnUp.addEventListener('click', () => callbacks.onMoveZone(zone.key, 1));

    const btnDown = document.createElement('button');
    btnDown.type = 'button';
    btnDown.className = 'btn btn-xs';
    btnDown.innerHTML = renderIconSvg('arrow-down', { size: 12 }) + 'Lower';
    btnDown.disabled = zoneIndex === 0 || building.zones[zoneIndex - 1].kind === 'lobby';
    btnDown.setAttribute('aria-label', `Move ${zone.label} lower`);
    btnDown.addEventListener('click', () => callbacks.onMoveZone(zone.key, -1));

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn btn-xs btn-danger';
    btnDel.innerHTML = renderIconSvg('trash-2', { size: 12 }) + 'Remove';
    const isLobbyLocked = zone.kind === 'lobby';
    btnDel.disabled = isLobbyLocked || building.zones.length <= 1;
    btnDel.setAttribute(
      'aria-label',
      isLobbyLocked ? 'Lobby cannot be removed' : `Remove ${zone.label}`
    );
    if (isLobbyLocked) btnDel.title = 'Lobby cannot be removed';
    btnDel.addEventListener('click', () => {
      if (!isLobbyLocked) callbacks.onRemoveZone(zone.key, zone.label);
    });

    controls.append(btnUp, btnDown, btnDel);
    topRow.append(kindEl, elevBadge, controls);

    if (zone.unknownKind) {
      const unkBadge = document.createElement('div');
      unkBadge.className = 'zone-unknown-badge';
      unkBadge.textContent = `Unknown type "${zone.unknownKind}" — treated as Occupied`;
      card.appendChild(unkBadge);
    }

    const inputsRow = buildFloorControls(zone, zoneGeometry, callbacks);
    const { widthRow, offsetRow } = buildWidthControls(building, zone, zoneGeometry, positionMode, callbacks);
    const taperSetRow = buildTaperSetRow(building, zone, zoneGeometry, zoneIndex, callbacks);
    const taperRow = buildTaperRow(zone, zoneGeometry, callbacks);

    const widthBoundsEl = document.createElement('div');
    widthBoundsEl.className = 'zone-width-bounds-readout';
    const lowerW = zoneGeometry.baseWidth ?? zoneGeometry.width;
    const upperW = zoneGeometry.topWidth ?? zoneGeometry.width;
    widthBoundsEl.textContent = `Lower ${lowerW.toFixed(1)} m · Upper ${upperW.toFixed(1)} m`;

    const dividerRow = buildDividerRow(zone, callbacks);

    card.append(topRow, inputsRow, widthRow);
    if (offsetRow) card.appendChild(offsetRow);
    card.append(taperSetRow, taperRow, widthBoundsEl, dividerRow);

    if (zone.kind === 'mechanical') {
      card.appendChild(buildMechStylePanel(zone, callbacks));
    }
  }

  /**
   * @param {HTMLElement} card
   * @param {Domain.ZoneGeometry} zoneGeometry
   */
  function syncZoneHeader(card, zoneGeometry) {
    card.dataset.kind = zoneGeometry.kind;
    const select = /** @type {HTMLSelectElement | null} */ (card.querySelector('.zone-kind-select'));
    if (select && document.activeElement !== select) select.value = zoneGeometry.kind;

    const elevBadge = card.querySelector('.zone-elev-badge');
    if (elevBadge) elevBadge.textContent = `${zoneGeometry.yBottom.toFixed(1)}–${zoneGeometry.yTop.toFixed(1)}m`;
  }

  /** @param {Domain.Building} building @param {number} zoneIndex */
  function render(building, zoneIndex) {
    if (zoneIndex < 0) return reset();
    renderRows([building.zones[zoneIndex]], {
      building,
      positionMode: getZonePositionMode?.() || 'align',
      zoneIndex,
      groupLayout: (building.taperGroups || []).map(group => [group.key, group.name]),
    });
  }

  function reset() {
    renderRows([]);
  }

  return { render, reset };
}
