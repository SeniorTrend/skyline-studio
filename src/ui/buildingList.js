// @ts-check
/** @import {Building} from '../types/domain.js' */
// Standalone Building List (Skyline Outliner) UI module integrated into the Left Studio Sidebar.
// When on 'all', supports BOTH 'tree' (collapsible Foreground/Background subtrees)
// and 'divided' (unified list separated by clean Foreground/Background dividers).

import { createControllerScope } from './controllerScope.js';
import { createKeyedList, setText } from './keyedList.js';
import { LIMITS } from '../constants.js';
import { getTone } from '../palettes.js';
import { renderIconSvg } from './icons.js';

/** @param {import('../types/studio.js').OutlinerOptions} options */
export function createBuildingListController({
  countEl,
  listContainerEl,
  emptyEl,
  searchInputEl = null,
  btnClearSearch = null,
  filterBtns,
  allModeRowEl,
  allModeBtns,
  btnClearAll,
  initialPrefs = null,
  onPrefsChange = null,
  onSelect,
  onDelete,
  onToggleHidden,
  onToggleLocked,
  onContextMenu,
  onRequestClearAll,
}) {
  const scope = createControllerScope();
  let layerFilter = initialPrefs?.layerFilter || 'all';
  let allViewMode = initialPrefs?.allViewMode || 'tree'; // 'tree' | 'divided'
  let searchQuery = '';
  const subtreeOpen = {
    foreground: initialPrefs?.subtreeOpen?.foreground !== false,
    background: initialPrefs?.subtreeOpen?.background !== false,
  };
  /** @type {Building[]} */
  let lastBuildings = [];
  /** @type {string | null} */
  let lastSelectedBuildingKey = null;

  if (searchInputEl) {
    scope.listen(searchInputEl, 'input', () => {
      searchQuery = searchInputEl.value.trim().toLowerCase();
      if (btnClearSearch) btnClearSearch.hidden = searchQuery.length === 0;
      render(lastBuildings, lastSelectedBuildingKey);
    });
  }
  if (btnClearSearch && searchInputEl) {
    scope.listen(btnClearSearch, 'click', () => {
      searchInputEl.value = '';
      searchQuery = '';
      btnClearSearch.hidden = true;
      searchInputEl.focus();
      render(lastBuildings, lastSelectedBuildingKey);
    });
  }

  function syncToggleButtons() {
    for (const b of filterBtns) {
      b.setAttribute('aria-pressed', String((b.dataset.layerFilter || 'all') === layerFilter));
    }
    for (const b of allModeBtns) {
      b.setAttribute('aria-pressed', String((b.dataset.allMode || 'tree') === allViewMode));
    }
  }
  syncToggleButtons();

  for (const btn of filterBtns) {
    scope.listen(btn, 'click', () => {
      layerFilter = btn.dataset.layerFilter || 'all';
      syncToggleButtons();
      onPrefsChange?.({ layerFilter });
      render(lastBuildings, lastSelectedBuildingKey);
    });
  }

  for (const btn of allModeBtns) {
    scope.listen(btn, 'click', () => {
      allViewMode = btn.dataset.allMode || 'tree';
      syncToggleButtons();
      onPrefsChange?.({ allViewMode });
      render(lastBuildings, lastSelectedBuildingKey);
    });
  }

  scope.listen(btnClearAll, 'click', () => onRequestClearAll());

  /** @param {string} key */
  function buildBuildingRow(key) {
    const element = document.createElement('li');
    element.className = 'roster-row';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'roster-item-btn';

    const dot = document.createElement('span');
    dot.className = 'roster-dot';
    const name = document.createElement('span');
    name.className = 'roster-name';
    const meta = document.createElement('span');
    meta.className = 'roster-meta';
    const height = document.createElement('span');
    const count = document.createElement('span');
    count.className = 'roster-zones';
    const mechanical = document.createElement('span');
    mechanical.className = 'roster-mechanical';
    mechanical.textContent = ' · Mechanical';
    meta.append(height, count, mechanical);
    button.append(dot, name, meta);

    /** @type {Building} */
    let current;
    button.addEventListener('click', () => onSelect(key));
    button.addEventListener('contextmenu', event => {
      if (!onContextMenu) return;
      event.preventDefault();
      onContextMenu(current, event);
    });

    const visibility = flagButton(() => onToggleHidden?.(key));
    const lock = flagButton(() => onToggleLocked?.(key));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'roster-delete-btn';
    remove.innerHTML = renderIconSvg('x', { size: 13 });
    remove.addEventListener('click', () => {
      if (!current.locked) onDelete(key);
    });
    element.append(button, visibility, lock, remove);

    /** @type {unknown[]} */
    let previous = [];
    /** @param {Building} building @param {number} _index @param {string | null} selectedKey */
    function update(building, _index, selectedKey) {
      current = building;
      const values = [building.name, building.height, building.tone, building.layer, building.hidden,
        building.locked, building.hasMechanical, building.zones.length, key === selectedKey];
      if (values.every((value, index) => value === previous[index])) return;
      previous = values;
      const zones = building.zones.length;
      const zoneText = `${zones} ${zones === 1 ? 'zone' : 'zones'}`;
      const meters = Math.round(building.height);
      element.classList.toggle('is-hidden-building', Boolean(building.hidden));
      element.classList.toggle('is-locked-building', Boolean(building.locked));
      button.setAttribute('aria-current', String(key === selectedKey));
      dot.style.backgroundColor = getTone(building.tone).fill;
      setText(name, building.name);
      setText(height, `${meters} m`);
      setText(count, ` · ${zoneText}`);
      mechanical.hidden = !building.hasMechanical;
      button.setAttribute('aria-label', [
        building.name, building.layer + ' layer', meters + ' meters tall', zoneText,
        building.hasMechanical && 'includes mechanical floors',
        building.hidden && 'hidden', building.locked && 'locked',
      ].filter(Boolean).join(', '));

      updateFlag(visibility, building.hidden, building.hidden ? 'eye-off' : 'eye',
        building.hidden ? `Show ${building.name}` : `Hide ${building.name}`);
      updateFlag(lock, building.locked, building.locked ? 'lock' : 'unlock',
        building.locked ? `Unlock ${building.name}` : `Lock ${building.name}`);
      remove.disabled = Boolean(building.locked);
      remove.setAttribute('aria-label', building.locked ? `${building.name} is locked` : `Delete ${building.name}`);
      remove.dataset.tipDesc = building.locked ? `Unlock ${building.name} before deleting` : `Delete ${building.name}`;
    }

    return { element, update };
  }

  /** @param {() => void} action */
  function flagButton(action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'roster-flag-btn';
    button.addEventListener('click', event => {
      event.stopPropagation();
      action();
    });
    return button;
  }

  /**
   * @param {HTMLButtonElement} button
   * @param {boolean} active
   * @param {string} icon
   * @param {string} label
   */
  function updateFlag(button, active, icon, label) {
    const pressed = String(Boolean(active));
    if (button.getAttribute('aria-pressed') !== pressed) {
      button.classList.toggle('is-active', Boolean(active));
      button.innerHTML = renderIconSvg(icon, { size: 13 });
      button.setAttribute('aria-pressed', pressed);
    }
    button.setAttribute('aria-label', label);
    button.dataset.tipDesc = label;
  }

  /** @param {keyof typeof subtreeOpen} layerKey @param {string} title */
  function mountGroup(layerKey, title) {
    const list = document.createElement('ul');
    list.className = 'building-list';
    list.setAttribute('role', 'list');
    const renderRows = createKeyedList(list, buildBuildingRow);
    const count = document.createElement('span');
    const empty = document.createElement('li');
    empty.className = 'subtree-empty';
    empty.textContent = `No ${title.toLowerCase()} buildings`;
    const details = document.createElement('details');

    if (layerFilter !== 'all') {
      listContainerEl.appendChild(list);
    } else if (allViewMode === 'tree') {
      details.className = 'layer-subtree';
      details.addEventListener('toggle', () => {
        if (!details.isConnected || subtreeOpen[layerKey] === details.open) return;
        subtreeOpen[layerKey] = details.open;
        onPrefsChange?.({ subtreeOpen: { ...subtreeOpen } });
      });
      const summary = document.createElement('summary');
      summary.className = 'layer-subtree-summary';
      const label = document.createElement('span');
      label.textContent = title;
      count.className = 'layer-group-count';
      summary.append(label, count);
      list.classList.add('subtree-list');
      details.append(summary, list);
      listContainerEl.appendChild(details);
    } else {
      const divider = document.createElement('div');
      divider.className = 'layer-divider';
      divider.appendChild(count);
      listContainerEl.append(divider, list);
    }

    /** @param {Building[]} items @param {string | null} selectedKey */
    function updateGroup(items, selectedKey) {
      if (details.open !== subtreeOpen[layerKey]) details.open = subtreeOpen[layerKey];
      setText(count, allViewMode === 'tree' ? String(items.length) : `${title} (${items.length})`);
      if (items.length) empty.remove();
      renderRows(items, selectedKey);
      if (!items.length && !empty.parentElement) list.appendChild(empty);
    }
    return updateGroup;
  }

  let layout = '';
  /** @type {Map<string, ReturnType<typeof mountGroup>>} */
  const groups = new Map();

  /** @param {Building[]} sorted @param {string | null} selectedKey */
  function renderGroups(sorted, selectedKey) {
    const nextLayout = layerFilter === 'all' ? allViewMode : layerFilter;
    if (layout !== nextLayout) {
      layout = nextLayout;
      groups.clear();
      listContainerEl.replaceChildren();
      for (const [key, title] of /** @type {const} */ ([['foreground', 'Foreground'], ['background', 'Background']])) {
        if (layerFilter === 'all' || layerFilter === key) groups.set(key, mountGroup(key, title));
      }
    }
    for (const [key, update] of groups) {
      update(sorted.filter(building => building.layer === key), selectedKey);
    }
  }

  /** @param {Building[]} buildings @param {string | null} selectedBuildingKey */
  function render(buildings, selectedBuildingKey) {
    lastBuildings = buildings;
    lastSelectedBuildingKey = selectedBuildingKey;

    const matching = searchQuery
      ? buildings.filter((b) => b.name.toLowerCase().includes(searchQuery))
      : buildings;

    countEl.textContent = searchQuery
      ? `${matching.length}/${buildings.length}`
      : `${buildings.length}/${LIMITS.MAX_BUILDINGS_PER_SAVE}`;
    btnClearAll.disabled = buildings.length === 0;
    allModeRowEl.hidden = layerFilter !== 'all';
    const visible = layerFilter === 'all' ? matching : matching.filter(b => b.layer === layerFilter);
    emptyEl.hidden = visible.length > 0;
    listContainerEl.hidden = !visible.length;
    renderGroups([...visible].sort((a, b) => a.x - b.x), selectedBuildingKey);
    if (!visible.length) {
      const layer = matching.length ? layerFilter + ' ' : '';
      let message = `No ${layer}buildings.`;
      if (!buildings.length) message = 'No buildings on the canvas. Click + Add or double-click the sky.';
      else if (searchQuery) message = `No ${layer}buildings matching "${searchInputEl?.value.trim() || searchQuery}".`;
      emptyEl.textContent = message;
    }
  }

  /** @param {import('../types/studio.js').UiPreferences} nextPrefs */
  function applyPrefs(nextPrefs) {
    layerFilter = nextPrefs.layerFilter || 'all';
    allViewMode = nextPrefs.allViewMode || 'tree';
    subtreeOpen.foreground = nextPrefs.subtreeOpen?.foreground !== false;
    subtreeOpen.background = nextPrefs.subtreeOpen?.background !== false;
    syncToggleButtons();
    render(lastBuildings, lastSelectedBuildingKey);
  }

  scope.onDestroy(() => {
    groups.clear();
    listContainerEl.replaceChildren();
  });
  return {
    destroy: scope.destroy,
    render,
    applyPrefs,
    /** @param {string} mode */
    setAllViewMode(mode) {
      allViewMode = mode;
      syncToggleButtons();
      onPrefsChange?.({ allViewMode });
      render(lastBuildings, lastSelectedBuildingKey);
    },
  };
}
