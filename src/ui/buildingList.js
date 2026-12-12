// Standalone Building List (Skyline Outliner) UI module integrated into the Left Studio Sidebar.
// When on 'all', supports BOTH 'tree' (collapsible Foreground/Background subtrees)
// and 'divided' (unified list separated by clean Foreground/Background dividers).

import { LIMITS } from '../constants.js';
import { getTone } from '../palettes.js';
import { renderIconSvg } from './icons.js';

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
  let layerFilter = initialPrefs?.layerFilter || 'all';
  let allViewMode = initialPrefs?.allViewMode || 'tree'; // 'tree' | 'divided'
  let searchQuery = '';
  const subtreeOpen = {
    foreground: initialPrefs?.subtreeOpen?.foreground !== false,
    background: initialPrefs?.subtreeOpen?.background !== false,
  };
  let lastBuildings = [];
  let lastSelectedBuildingKey = null;

  if (searchInputEl) {
    searchInputEl.addEventListener('input', () => {
      searchQuery = searchInputEl.value.trim().toLowerCase();
      if (btnClearSearch) btnClearSearch.hidden = searchQuery.length === 0;
      render(lastBuildings, lastSelectedBuildingKey);
    });
  }
  if (btnClearSearch && searchInputEl) {
    btnClearSearch.addEventListener('click', () => {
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
    btn.addEventListener('click', () => {
      layerFilter = btn.dataset.layerFilter || 'all';
      syncToggleButtons();
      onPrefsChange?.({ layerFilter });
      render(lastBuildings, lastSelectedBuildingKey);
    });
  }

  for (const btn of allModeBtns) {
    btn.addEventListener('click', () => {
      allViewMode = btn.dataset.allMode || 'tree';
      syncToggleButtons();
      onPrefsChange?.({ allViewMode });
      render(lastBuildings, lastSelectedBuildingKey);
    });
  }

  btnClearAll.addEventListener('click', () => onRequestClearAll());

  function buildBuildingRow(b, selectedBuildingKey, showLayerTag = false) {
    const li = document.createElement('li');
    li.className = `roster-row${b.hidden ? ' is-hidden-building' : ''}${b.locked ? ' is-locked-building' : ''}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'roster-item-btn';
    btn.setAttribute('aria-current', String(b.key === selectedBuildingKey));

    const tone = getTone(b.tone);
    const dot = document.createElement('span');
    dot.className = 'roster-dot';
    dot.style.backgroundColor = tone.fill;

    const name = document.createElement('span');
    name.className = 'roster-name';
    name.textContent = b.name;

    const meta = document.createElement('span');
    meta.className = 'roster-meta';
    const layerTag = showLayerTag && b.layer === 'background' ? 'Background · ' : '';
    const zoneWord = b.zones.length === 1 ? 'zone' : 'zones';
    const mechTag = b.hasMechanical ? ' · Mechanical' : '';
    meta.textContent = `${layerTag}${Math.round(b.height)} m · ${b.zones.length} ${zoneWord}${mechTag}`;
    btn.setAttribute(
      'aria-label',
      `${b.name}, ${b.layer} layer, ${Math.round(b.height)} meters tall, ${b.zones.length} ${zoneWord}${b.hasMechanical ? ', includes mechanical floors' : ''}${b.hidden ? ', hidden' : ''}${b.locked ? ', locked' : ''}`
    );

    btn.append(dot, name, meta);
    btn.addEventListener('click', () => onSelect(b.key));
    btn.addEventListener('contextmenu', (e) => {
      if (typeof onContextMenu === 'function') {
        e.preventDefault();
        onContextMenu(b, e);
      }
    });

    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = `roster-flag-btn${b.hidden ? ' is-active' : ''}`;
    hideBtn.innerHTML = renderIconSvg(b.hidden ? 'eye-off' : 'eye', { size: 13 });
    hideBtn.setAttribute('aria-pressed', String(Boolean(b.hidden)));
    hideBtn.setAttribute('aria-label', b.hidden ? `Show ${b.name}` : `Hide ${b.name}`);
    hideBtn.title = b.hidden ? `Show ${b.name}` : `Hide ${b.name}`;
    hideBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onToggleHidden?.(b.key);
    });

    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = `roster-flag-btn${b.locked ? ' is-active' : ''}`;
    lockBtn.innerHTML = renderIconSvg(b.locked ? 'lock' : 'unlock', { size: 13 });
    lockBtn.setAttribute('aria-pressed', String(Boolean(b.locked)));
    lockBtn.setAttribute('aria-label', b.locked ? `Unlock ${b.name}` : `Lock ${b.name}`);
    lockBtn.title = b.locked ? `Unlock ${b.name}` : `Lock ${b.name}`;
    lockBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onToggleLocked?.(b.key);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'roster-delete-btn';
    delBtn.innerHTML = renderIconSvg('x', { size: 13 });
    delBtn.disabled = Boolean(b.locked);
    delBtn.setAttribute('aria-label', b.locked ? `${b.name} is locked` : `Delete ${b.name}`);
    delBtn.title = b.locked ? `Unlock ${b.name} before deleting` : `Delete ${b.name}`;
    delBtn.addEventListener('click', () => {
      if (!b.locked) onDelete(b.key);
    });

    li.append(btn, hideBtn, lockBtn, delBtn);
    return li;
  }

  function renderSubtreeGroup(layerKey, title, items, selectedBuildingKey) {
    const details = document.createElement('details');
    details.className = 'layer-subtree';
    details.open = subtreeOpen[layerKey];
    details.addEventListener('toggle', () => {
      subtreeOpen[layerKey] = details.open;
      onPrefsChange?.({ subtreeOpen: { ...subtreeOpen } });
    });

    const summary = document.createElement('summary');
    summary.className = 'layer-subtree-summary';
    const label = document.createElement('span');
    label.textContent = title;
    const count = document.createElement('span');
    count.className = 'layer-group-count';
    count.textContent = String(items.length);
    summary.append(label, count);
    details.appendChild(summary);

    const ul = document.createElement('ul');
    ul.className = 'building-list subtree-list';
    ul.setAttribute('role', 'list');
    if (items.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className = 'subtree-empty';
      emptyLi.textContent = `No ${title.toLowerCase()} buildings`;
      ul.appendChild(emptyLi);
    } else {
      for (const b of items) {
        ul.appendChild(buildBuildingRow(b, selectedBuildingKey, false));
      }
    }
    details.appendChild(ul);
    return details;
  }

  function renderDividedGroup(title, items, selectedBuildingKey) {
    const frag = document.createDocumentFragment();
    const divider = document.createElement('div');
    divider.className = 'layer-divider';
    divider.innerHTML = `<span>${title} (${items.length})</span>`;
    frag.appendChild(divider);

    const ul = document.createElement('ul');
    ul.className = 'building-list';
    ul.setAttribute('role', 'list');
    if (items.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className = 'subtree-empty';
      emptyLi.textContent = `No ${title.toLowerCase()} buildings`;
      ul.appendChild(emptyLi);
    } else {
      for (const b of items) {
        ul.appendChild(buildBuildingRow(b, selectedBuildingKey, false));
      }
    }
    frag.appendChild(ul);
    return frag;
  }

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
    listContainerEl.innerHTML = '';

    if (buildings.length === 0) {
      emptyEl.textContent = 'No buildings on the canvas. Click + Add or double-click the sky.';
      emptyEl.hidden = false;
      return;
    }

    if (matching.length === 0) {
      emptyEl.textContent = `No buildings matching "${searchInputEl?.value.trim() || searchQuery}".`;
      emptyEl.hidden = false;
      return;
    }

    const sortedAll = [...matching].sort((a, b) => a.x - b.x);

    if (layerFilter === 'all') {
      emptyEl.hidden = true;
      const fg = sortedAll.filter((b) => b.layer === 'foreground');
      const bg = sortedAll.filter((b) => b.layer === 'background');

      if (allViewMode === 'tree') {
        listContainerEl.appendChild(renderSubtreeGroup('foreground', 'Foreground', fg, selectedBuildingKey));
        listContainerEl.appendChild(renderSubtreeGroup('background', 'Background', bg, selectedBuildingKey));
      } else {
        listContainerEl.appendChild(renderDividedGroup('Foreground', fg, selectedBuildingKey));
        listContainerEl.appendChild(renderDividedGroup('Background', bg, selectedBuildingKey));
      }
      return;
    }

    const filtered = sortedAll.filter((b) => b.layer === layerFilter);
    if (filtered.length === 0) {
      emptyEl.textContent = searchQuery
        ? `No ${layerFilter} buildings matching "${searchInputEl?.value.trim() || searchQuery}".`
        : `No ${layerFilter} buildings.`;
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;
    const ul = document.createElement('ul');
    ul.className = 'building-list';
    ul.setAttribute('role', 'list');
    for (const b of filtered) {
      ul.appendChild(buildBuildingRow(b, selectedBuildingKey, false));
    }
    listContainerEl.appendChild(ul);
  }

  function applyPrefs(nextPrefs) {
    layerFilter = nextPrefs.layerFilter || 'all';
    allViewMode = nextPrefs.allViewMode || 'tree';
    subtreeOpen.foreground = nextPrefs.subtreeOpen?.foreground !== false;
    subtreeOpen.background = nextPrefs.subtreeOpen?.background !== false;
    syncToggleButtons();
    render(lastBuildings, lastSelectedBuildingKey);
  }

  return {
    render,
    applyPrefs,
    setAllViewMode(mode) {
      allViewMode = mode;
      syncToggleButtons();
      onPrefsChange?.({ allViewMode });
      render(lastBuildings, lastSelectedBuildingKey);
    },
  };
}
