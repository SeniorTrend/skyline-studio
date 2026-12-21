// @ts-check
/** @import {ZonesTabOptions} from '../../types/editor.js' */
/** @import {Building} from '../../types/domain.js' */
import { zoneSummaries } from '../../building/zoneHierarchy.js';
import { createControllerScope } from '../controllerScope.js';
import { createKeyedList, setText } from '../keyedList.js';
import { renderIconSvg } from '../icons.js';
import { createZoneCards } from './zoneCards.js';

/** @param {ZonesTabOptions} options */
export function createZonesTabController(options) {
  const { zoneRows, zoneCount, zoneHighlightBarEl, zoneHighlightNameEl, zonePrompt,
    btnAddZone, btnAddMech, btnClearZoneHighlight, callbacks, getHighlightedZoneKey } = options;
  const scope = createControllerScope();
  const details = createZoneCards(options);

  /** @param {string} key */
  function createRow(key) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'zone-summary';
    element.dataset.zoneKey = key;
    element.setAttribute('aria-controls', 'tab-panel-zones');
    const icon = document.createElement('span');
    const name = document.createElement('span');
    const floors = document.createElement('span');
    const elevation = document.createElement('span');
    name.className = 'zone-summary-name';
    floors.className = 'zone-summary-floors';
    elevation.className = 'zone-summary-elevation';
    element.append(icon, name, floors, elevation);
    element.addEventListener('click', () => callbacks.onHighlightZone(key));

    /**
     * @param {ReturnType<typeof zoneSummaries>[number]} row
     * @param {number} _index
     * @param {string | null} selectedKey
     */
    function update(row, _index, selectedKey) {
      if (element.dataset.kind !== row.kind) {
        element.dataset.kind = row.kind;
        icon.innerHTML = renderIconSvg(row.kind === 'lobby' ? 'lock' : 'layers', { size: 14 });
      }
      setText(name, row.name);
      setText(floors, row.floors);
      setText(elevation, row.elevation);
      element.setAttribute('aria-pressed', String(row.key === selectedKey));
      element.dataset.tipTitle = row.name;
      element.dataset.tipDesc = row.floors + ' · ' + row.elevation + '. Select to edit this zone and highlight it on the canvas.';
    }
    return { element, update };
  }
  const renderRows = createKeyedList(zoneRows, createRow);

  scope.listen(btnAddZone, 'click', () => callbacks.onAddZone('occupied'));
  scope.listen(btnAddMech, 'click', () => callbacks.onAddZone('mechanical'));
  scope.listen(btnClearZoneHighlight, 'click', () => callbacks.onHighlightZone(null));

  /** @param {Building} building */
  function render(building) {
    options.hierarchyEmpty.hidden = true;
    options.zoneNavigation.hidden = false;
    const selectedKey = getHighlightedZoneKey();
    const index = building.zones.findIndex(zone => zone.key === selectedKey);
    const rows = zoneSummaries(building);
    renderRows(rows, selectedKey);
    setText(zoneCount, rows.length + (rows.length === 1 ? ' zone' : ' zones'));
    zonePrompt.hidden = index >= 0;
    zoneHighlightBarEl.hidden = index < 0;
    if (index >= 0) setText(zoneHighlightNameEl, building.zones[index].label);
    btnAddZone.disabled = building.locked;
    btnAddMech.disabled = building.locked;
    details.render(building, index);
  }

  function reset() {
    options.hierarchyEmpty.hidden = false;
    options.zoneNavigation.hidden = true;
    renderRows([]);
    details.reset();
  }
  scope.onDestroy(reset);
  return { render, reset, destroy: scope.destroy };
}
