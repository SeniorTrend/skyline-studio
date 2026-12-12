// Pro Ribbon Experimental UI controller:
// Drives Ribbon tabs, Start-Menu-like File backstage panel, collapsible band,
// rich contextual Building tab controls, and bottom Help & Status bar (using shared tooltips.js).

import { DAYTIME_TONES } from '../palettes.js';

const chromeEl = document.getElementById('ribbon-chrome');
const tabBtns = [...document.querySelectorAll('[data-ribbon-tab]')];
const panes = [...document.querySelectorAll('[data-ribbon-pane]')];
const btnCollapse = document.getElementById('r-toggle-collapse');
const buildingTabBtn = document.getElementById('rtab-building');

// File Start Menu
const btnFileStart = document.getElementById('btn-file-start');
const fileStartMenu = document.getElementById('file-start-menu');

// Bottom Status & Help Bar
const statusHelpBadge = document.getElementById('status-help-badge');
const statusHelpText = document.getElementById('status-help-text');
const statusSelection = document.getElementById('status-selection');
const statusCount = document.getElementById('status-count');
const activeSaveLabel = document.getElementById('ribbon-active-save');

const DEFAULT_HELP_TEXT =
  'Hover any command for a tooltip · Drag sky to pan · Scroll to zoom (1×–2×) · Right-click anywhere for quick actions';

// ---------------------------------------------------------------------------
// 1. File Start Menu (Office / AutoCAD Backstage-style)
// ---------------------------------------------------------------------------

function closeFileStartMenu() {
  if (!fileStartMenu || fileStartMenu.hidden) return;
  fileStartMenu.hidden = true;
  btnFileStart?.setAttribute('aria-expanded', 'false');
}

function toggleFileStartMenu() {
  if (!fileStartMenu) return;
  const willOpen = fileStartMenu.hidden;
  fileStartMenu.hidden = !willOpen;
  btnFileStart?.setAttribute('aria-expanded', String(willOpen));
}

btnFileStart?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleFileStartMenu();
});

document.addEventListener('pointerdown', (e) => {
  if (!fileStartMenu || fileStartMenu.hidden) return;
  if (!fileStartMenu.contains(e.target) && e.target !== btnFileStart) {
    closeFileStartMenu();
  }
});

window.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Escape' && fileStartMenu && !fileStartMenu.hidden) {
      e.preventDefault();
      e.stopPropagation();
      closeFileStartMenu();
    }
  },
  true
);

// ---------------------------------------------------------------------------
// 2. Ribbon Tabs & Collapse
// ---------------------------------------------------------------------------

function setRibbonTab(tabKey) {
  closeFileStartMenu();
  for (const btn of tabBtns) {
    btn.setAttribute('aria-selected', String(btn.dataset.ribbonTab === tabKey));
  }
  for (const pane of panes) {
    pane.hidden = pane.dataset.ribbonPane !== tabKey;
  }
  if (chromeEl.classList.contains('is-collapsed')) {
    chromeEl.classList.remove('is-collapsed');
    btnCollapse.setAttribute('aria-expanded', 'true');
    btnCollapse.innerHTML = '&#9652; Ribbon';
  }
}

for (const btn of tabBtns) {
  btn.addEventListener('click', () => setRibbonTab(btn.dataset.ribbonTab));
}

btnCollapse.addEventListener('click', () => {
  closeFileStartMenu();
  const collapsed = chromeEl.classList.toggle('is-collapsed');
  btnCollapse.setAttribute('aria-expanded', String(!collapsed));
  btnCollapse.innerHTML = collapsed ? '&#9662; Ribbon' : '&#9652; Ribbon';
});

// ---------------------------------------------------------------------------
// 3. Sync Universal Tooltip Hover into Always-Visible Bottom Help Bar
// ---------------------------------------------------------------------------

window.addEventListener('skyline-tooltip-hover', (e) => {
  const info = e.detail;
  if (!info) {
    if (statusHelpBadge) statusHelpBadge.textContent = 'Help';
    if (statusHelpText) statusHelpText.textContent = DEFAULT_HELP_TEXT;
    return;
  }
  if (statusHelpBadge) statusHelpBadge.textContent = info.title || 'Help';
  if (statusHelpText) statusHelpText.textContent = info.desc || info.title || DEFAULT_HELP_TEXT;
});

// ---------------------------------------------------------------------------
// 4. Bridge Ribbon & Start Menu Commands to Shared App Controls
// ---------------------------------------------------------------------------

function clickById(id) {
  const el = document.getElementById(id);
  if (el && !el.disabled) el.click();
}

// Quick Access + File Start Menu
document.getElementById('r-qat-save')?.addEventListener('click', () => clickById('btn-save-now'));
document.getElementById('r-start-save')?.addEventListener('click', () => {
  clickById('btn-save-now');
  closeFileStartMenu();
});
document.getElementById('r-start-new')?.addEventListener('click', () => {
  closeFileStartMenu();
  clickById('btn-new-blank-save');
});
document.getElementById('r-start-clone')?.addEventListener('click', () => {
  closeFileStartMenu();
  clickById('btn-clone-save');
});
document.getElementById('r-start-json')?.addEventListener('click', () => {
  closeFileStartMenu();
  clickById('btn-export-json');
});
document.getElementById('r-start-xml')?.addEventListener('click', () => {
  closeFileStartMenu();
  clickById('btn-export-xml');
});
document.getElementById('r-start-zip')?.addEventListener('click', () => {
  closeFileStartMenu();
  clickById('btn-export-zip');
});
document.getElementById('r-start-exp-bldg-png')?.addEventListener('click', () => {
  closeFileStartMenu();
  window.__skylineVisualExport?.exportBuildingPng();
});
document.getElementById('r-start-exp-bldg-svg')?.addEventListener('click', () => {
  closeFileStartMenu();
  window.__skylineVisualExport?.exportBuildingSvg();
});
document.getElementById('r-start-exp-map-png')?.addEventListener('click', () => {
  closeFileStartMenu();
  window.__skylineVisualExport?.exportSkylineMapPng();
});
document.getElementById('r-start-import')?.addEventListener('click', () => {
  closeFileStartMenu();
  clickById('btn-import-json');
});
document.getElementById('r-start-settings')?.addEventListener('click', () => {
  closeFileStartMenu();
  clickById('btn-open-settings');
});
document.getElementById('r-start-tour')?.addEventListener('click', () => {
  closeFileStartMenu();
  window.__skylineStartTour?.();
});

// View -> Windows Ribbon Group (per-window Show/Hide, Dock/Float, Files, Reset Layout)
document.getElementById('r-view-sidebar-toggle')?.addEventListener('click', () => clickById('btn-toggle-sidebar'));
document.getElementById('r-view-sidebar-mode')?.addEventListener('click', () => clickById('btn-sidebar-mode'));
document.getElementById('r-view-editor-toggle')?.addEventListener('click', () => clickById('btn-toggle-editor'));
document.getElementById('r-view-editor-mode')?.addEventListener('click', () => clickById('btn-editor-mode'));
document.getElementById('r-view-open-files')?.addEventListener('click', () => toggleFileStartMenu());
document.getElementById('r-view-reset-windows')?.addEventListener('click', () => window.__skylineResetWindows?.());
document.getElementById('r-view-fps')?.addEventListener('click', () => {
  window.__skylineToggleFps?.();
  syncRibbonMirrorState();
});
document.getElementById('r-view-measure')?.addEventListener('click', () => {
  window.__skylineDrafting?.toggleMeasure?.();
  syncRibbonMirrorState();
});
document.getElementById('r-view-trace')?.addEventListener('click', () => {
  window.__skylineDrafting?.toggleTracePanel?.();
  syncRibbonMirrorState();
});

// Home Clipboard & Create commands
document.getElementById('r-clip-cut')?.addEventListener('click', () => window.__skylineClipboard?.cut());
document.getElementById('r-clip-copy')?.addEventListener('click', () => window.__skylineClipboard?.copy());
document.getElementById('r-clip-paste')?.addEventListener('click', () => window.__skylineClipboard?.paste(null));
document.getElementById('r-home-dup')?.addEventListener('click', () => clickById('btn-duplicate'));
document.getElementById('r-home-del')?.addEventListener('click', () => clickById('btn-remove'));
document.getElementById('r-home-clear')?.addEventListener('click', () => clickById('btn-clear-all'));
document.getElementById('r-home-add-zone')?.addEventListener('click', () => clickById('btn-add-zone'));
document.getElementById('r-home-add-mech')?.addEventListener('click', () => clickById('btn-add-mech'));
document.getElementById('r-home-reroll')?.addEventListener('click', () => clickById('btn-reroll-name'));

const btnHomeLayout = document.getElementById('r-home-layout-mode');
btnHomeLayout?.addEventListener('click', () => {
  window.__skylineToggleAllPanelsMode?.();
  syncRibbonMirrorState();
});

document.getElementById('r-qat-undo')?.addEventListener('click', () => window.__skylineTimeline?.undo());
document.getElementById('r-qat-redo')?.addEventListener('click', () => window.__skylineTimeline?.redo());
document.getElementById('r-file-about')?.addEventListener('click', () => {
  closeFileStartMenu();
  clickById('btn-version');
});
document.getElementById('r-file-shortcuts')?.addEventListener('click', () => {
  closeFileStartMenu();
  window.__skylineOpenShortcuts?.();
});
document.getElementById('r-file-tour')?.addEventListener('click', () => {
  closeFileStartMenu();
  window.__skylineStartTour?.();
});
document.getElementById('r-help-shortcuts')?.addEventListener('click', () => window.__skylineOpenShortcuts?.());
document.getElementById('r-help-palette')?.addEventListener('click', () => window.__skylineOpenPalette?.());

// Contextual Building tab commands (full two-way sync with Building Editor!)
const rBldgName = document.getElementById('r-bldg-name');
const rBldgWidth = document.getElementById('r-bldg-width');
const rBldgX = document.getElementById('r-bldg-x');
const rBldgBhH = document.getElementById('r-bldg-bh-h');
const rBldgBhW = document.getElementById('r-bldg-bh-w');

function bindMirrorInput(ribbonEl, editorKey, eventName = 'input') {
  if (!ribbonEl) return;
  ribbonEl.addEventListener(eventName, () => {
    const dest = document.getElementById(editorKey);
    if (!dest) return;
    dest.value = ribbonEl.value;
    dest.dispatchEvent(new Event('input', { bubbles: true }));
    dest.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

bindMirrorInput(rBldgName, 'input-name', 'input');
bindMirrorInput(rBldgWidth, 'input-width-num', 'input');
bindMirrorInput(rBldgX, 'input-x-num', 'input');
bindMirrorInput(rBldgBhH, 'input-bh-height', 'input');
bindMirrorInput(rBldgBhW, 'input-bh-width', 'input');

document.getElementById('r-bldg-reroll')?.addEventListener('click', () => clickById('btn-reroll-name'));
document.getElementById('r-bldg-fg')?.addEventListener('click', () => clickById('btn-layer-fg'));
document.getElementById('r-bldg-bg')?.addEventListener('click', () => clickById('btn-layer-bg'));
document.getElementById('r-bldg-add-zone')?.addEventListener('click', () => clickById('btn-add-zone'));
document.getElementById('r-bldg-add-mech')?.addEventListener('click', () => clickById('btn-add-mech'));
document.getElementById('r-bldg-dup')?.addEventListener('click', () => clickById('btn-duplicate'));
document.getElementById('r-bldg-del')?.addEventListener('click', () => clickById('btn-remove'));
document.getElementById('r-bldg-bh-left')?.addEventListener('click', () => clickById('btn-bh-left'));
document.getElementById('r-bldg-bh-center')?.addEventListener('click', () => clickById('btn-bh-center'));
document.getElementById('r-bldg-bh-right')?.addEventListener('click', () => clickById('btn-bh-right'));

function nudgeBuildingWidth(delta) {
  const numInput = document.getElementById('input-width-num');
  if (!numInput) return;
  const cur = Number(numInput.value) || 40;
  numInput.value = String(Math.min(200, Math.max(16, cur + delta)));
  numInput.dispatchEvent(new Event('input', { bubbles: true }));
  syncRibbonMirrorState();
}

document.getElementById('r-bldg-wider')?.addEventListener('click', () => nudgeBuildingWidth(4));
document.getElementById('r-bldg-narrower')?.addEventListener('click', () => nudgeBuildingWidth(-4));

// Quick Facade Swatches on the Building Ribbon Tab
const ribbonSwatchesEl = document.getElementById('ribbon-tone-swatches');
if (ribbonSwatchesEl) {
  for (const tone of DAYTIME_TONES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tone-swatch';
    btn.dataset.ribbonTone = tone.key;
    btn.style.background = `linear-gradient(135deg, ${tone.fill} 0%, ${tone.sideShade} 100%)`;
    btn.setAttribute('aria-label', `${tone.label} facade tone`);
    btn.dataset.tipTitle = tone.label;
    btn.dataset.tipDesc = `Apply the ${tone.label} daytime architectural facade tone to the selected tower.`;
    btn.addEventListener('click', () => {
      const target = document.querySelector(`#tone-swatches .tone-swatch[data-tone="${tone.key}"]`);
      if (target) target.click();
    });
    ribbonSwatchesEl.appendChild(btn);
  }
}

// Generate Ribbon Tab -> sync with Generate sidebar inputs
const rGenCount = document.getElementById('r-gen-count');
const rGenDist = document.getElementById('r-gen-dist');
const rGenMin = document.getElementById('r-gen-min');
const rGenMax = document.getElementById('r-gen-max');
const rGenSeed = document.getElementById('r-gen-seed');

function pushRibbonGenToSidebar() {
  const map = [
    [rGenCount, 'input-rand-count-num'],
    [rGenDist, 'input-rand-dist'],
    [rGenMin, 'input-rand-min-h'],
    [rGenMax, 'input-rand-max-h'],
    [rGenSeed, 'input-rand-seed'],
  ];
  for (const [src, targetKey] of map) {
    const dest = document.getElementById(targetKey);
    if (src && dest) {
      dest.value = src.value;
      dest.dispatchEvent(new Event('input', { bubbles: true }));
      dest.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
}

function pullSidebarGenToRibbon() {
  const map = [
    ['input-rand-count-num', rGenCount],
    ['input-rand-dist', rGenDist],
    ['input-rand-min-h', rGenMin],
    ['input-rand-max-h', rGenMax],
    ['input-rand-seed', rGenSeed],
  ];
  for (const [srcKey, dest] of map) {
    const src = document.getElementById(srcKey);
    if (src && dest && !dest.matches(':focus')) {
      dest.value = src.value;
    }
  }
}

for (const el of [rGenCount, rGenDist, rGenMin, rGenMax, rGenSeed]) {
  el?.addEventListener('change', pushRibbonGenToSidebar);
}

document.getElementById('r-gen-apply')?.addEventListener('click', () => {
  pushRibbonGenToSidebar();
  clickById('btn-apply-rand');
  setTimeout(pullSidebarGenToRibbon, 40);
});
document.getElementById('r-gen-random')?.addEventListener('click', () => {
  pushRibbonGenToSidebar();
  clickById('btn-randomize');
  setTimeout(pullSidebarGenToRibbon, 40);
});
document.getElementById('r-gen-default')?.addEventListener('click', () => {
  clickById('btn-reset-skyline');
});
document.getElementById('r-gen-open-panel')?.addEventListener('click', () => {
  const sidebar = document.getElementById('workspace-sidebar');
  if (sidebar?.hidden) clickById('btn-toggle-sidebar');
  clickById('tab-generate');
});

// View Ribbon Tab -> Theme & Compass shortcuts
for (const btn of document.querySelectorAll('[data-ribbon-theme]')) {
  btn.addEventListener('click', () => {
    const target = document.querySelector(`[data-theme-choice="${btn.dataset.ribbonTheme}"]`);
    if (target) target.click();
    syncRibbonMirrorState();
  });
}

for (const btn of document.querySelectorAll('[data-ribbon-compass]')) {
  btn.addEventListener('click', () => {
    const sel = document.getElementById('settings-compass');
    if (sel) {
      sel.value = btn.dataset.ribbonCompass;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    syncRibbonMirrorState();
  });
}

// Help Ribbon Tab
const btnToggleTips = document.getElementById('r-help-tooltips');
btnToggleTips?.addEventListener('click', () => {
  const ctrl = window.__skylineTooltips;
  if (!ctrl) return;
  const next = !ctrl.isEnabled();
  ctrl.setEnabled(next);
  btnToggleTips.setAttribute('aria-pressed', String(next));
  btnToggleTips.textContent = next ? 'Rich Tooltips: On' : 'Rich Tooltips: Off';
});

document.getElementById('r-help-changelog')?.addEventListener('click', () => clickById('btn-version'));

// Ctrl+S / Cmd+S quick save shortcut
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    clickById('btn-save-now');
  }
});

// ---------------------------------------------------------------------------
// 5. Mirror Selection, Building Editor Values, Count & Active States
// ---------------------------------------------------------------------------

const selectionDependentKeys = [
  'r-clip-cut',
  'r-clip-copy',
  'r-home-dup',
  'r-home-del',
  'r-home-add-zone',
  'r-home-add-mech',
  'r-home-reroll',
  'r-bldg-name',
  'r-bldg-reroll',
  'r-bldg-width',
  'r-bldg-x',
  'r-bldg-fg',
  'r-bldg-bg',
  'r-bldg-wider',
  'r-bldg-narrower',
  'r-bldg-add-zone',
  'r-bldg-add-mech',
  'r-bldg-dup',
  'r-bldg-del',
  'r-bldg-bh-h',
  'r-bldg-bh-w',
  'r-bldg-bh-left',
  'r-bldg-bh-center',
  'r-bldg-bh-right',
];

function syncMirrorField(editorKey, ribbonEl) {
  const src = document.getElementById(editorKey);
  if (src && ribbonEl && document.activeElement !== ribbonEl) {
    ribbonEl.value = src.value;
  }
}

function syncSelectionControls(hasSelection) {
  for (const id of selectionDependentKeys) {
    const el = document.getElementById(id);
    if (el) el.disabled = !hasSelection;
  }
  if (buildingTabBtn) {
    buildingTabBtn.classList.toggle('has-selection', hasSelection);
  }

  if (hasSelection) {
    syncMirrorField('input-name', rBldgName);
    syncMirrorField('input-width-num', rBldgWidth);
    syncMirrorField('input-x-num', rBldgX);
    syncMirrorField('input-bh-height', rBldgBhH);
    syncMirrorField('input-bh-width', rBldgBhW);

    const fgActive = document.getElementById('btn-layer-fg')?.getAttribute('aria-pressed') === 'true';
    document.getElementById('r-bldg-fg')?.setAttribute('aria-pressed', String(fgActive));
    document.getElementById('r-bldg-bg')?.setAttribute('aria-pressed', String(!fgActive));

    const warnCustom = document.getElementById('btn-reroll-name')?.dataset.customNameWarn === 'true';
    document.getElementById('r-bldg-reroll')?.classList.toggle('is-custom-name-warn', warnCustom);
    document.getElementById('r-home-reroll')?.classList.toggle('is-custom-name-warn', warnCustom);
  } else {
    for (const el of [rBldgName, rBldgWidth, rBldgX, rBldgBhH, rBldgBhW]) {
      if (el) el.value = '';
    }
    document.getElementById('r-bldg-reroll')?.classList.remove('is-custom-name-warn');
    document.getElementById('r-home-reroll')?.classList.remove('is-custom-name-warn');
  }
}

function syncPanelAndHistoryControls(hasSelection) {
  // Sync Home -> Panels -> Mode label from real per-window Dock/Float state
  if (btnHomeLayout && window.__skylineGetPanelsModeLabel) {
    const labelSpan = btnHomeLayout.querySelector('span:not([data-icon])');
    if (labelSpan) labelSpan.textContent = `Mode: ${window.__skylineGetPanelsModeLabel()}`;
  }

  // Sync View -> Windows & Drafting toggle statuses (aria-pressed)
  const sidebarEl = document.getElementById('workspace-sidebar');
  const editorEl = document.getElementById('building-editor-panel');
  const fpsEl = document.getElementById('fps-indicator');
  const traceEl = document.getElementById('trace-underlay-panel');
  const sidebarModeBtn = document.getElementById('btn-sidebar-mode');
  const editorModeBtn = document.getElementById('btn-editor-mode');

  const isSidebarShown = Boolean(sidebarEl && !sidebarEl.hidden);
  const isEditorShown = Boolean(editorEl && !editorEl.hidden);
  document.getElementById('r-view-sidebar-toggle')?.setAttribute('aria-pressed', String(isSidebarShown));
  document.getElementById('r-view-editor-toggle')?.setAttribute('aria-pressed', String(isEditorShown));
  document
    .getElementById('r-view-sidebar-mode')
    ?.setAttribute('aria-pressed', String(sidebarModeBtn?.getAttribute('aria-pressed') === 'true'));
  document
    .getElementById('r-view-editor-mode')
    ?.setAttribute('aria-pressed', String(editorModeBtn?.getAttribute('aria-pressed') === 'true'));
  document
    .getElementById('r-view-fps')
    ?.setAttribute('aria-pressed', String(Boolean(fpsEl && !fpsEl.hidden)));
  document
    .getElementById('r-view-measure')
    ?.setAttribute('aria-pressed', String(Boolean(window.__skylineDrafting?.isMeasureActive?.())));
  document
    .getElementById('r-view-trace')
    ?.setAttribute('aria-pressed', String(Boolean(traceEl && !traceEl.hidden)));

  const expBldgPng = document.getElementById('r-start-exp-bldg-png');
  const expBldgSvg = document.getElementById('r-start-exp-bldg-svg');
  if (expBldgPng) expBldgPng.disabled = !hasSelection;
  if (expBldgSvg) expBldgSvg.disabled = !hasSelection;

  // Sync Undo/Redo QAT disabled state
  const tl = window.__skylineTimeline;
  if (tl) {
    const uBtn = document.getElementById('r-qat-undo');
    const rBtn = document.getElementById('r-qat-redo');
    if (uBtn) uBtn.disabled = !tl.canUndo();
    if (rBtn) rBtn.disabled = !tl.canRedo();
  }
}

function syncRibbonMirrorState() {
  const editorSec = document.getElementById('editor-section');
  const hasSelection = Boolean(editorSec && !editorSec.hidden);

  syncSelectionControls(hasSelection);

  syncPanelAndHistoryControls(hasSelection);

  const titleEl = document.getElementById('editor-title');
  const roofMetric = document.getElementById('info-roof')?.textContent?.trim();
  if (statusSelection) {
    const title = titleEl?.textContent || 'Building';
    const suffix = roofMetric && roofMetric !== '—' ? ` · ${roofMetric}` : '';
    statusSelection.textContent = hasSelection ? title + suffix : 'No selection';
  }

  const countText = document.getElementById('building-count')?.textContent || '';
  if (statusCount && countText) statusCount.textContent = `${countText} buildings`;

  const saveInput = document.getElementById('input-save-name');
  if (activeSaveLabel && saveInput?.value) {
    activeSaveLabel.textContent = saveInput.value;
  }

  const activeSchemeBtn = document.querySelector('[data-theme-choice][aria-pressed="true"]');
  const curTheme = activeSchemeBtn?.dataset.themeChoice || 'system';
  for (const btn of document.querySelectorAll('[data-ribbon-theme]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.ribbonTheme === curTheme));
  }

  const compassSel = document.getElementById('settings-compass');
  const curCompass = compassSel?.value || 'north';
  for (const btn of document.querySelectorAll('[data-ribbon-compass]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.ribbonCompass === curCompass));
  }

  const btnRibbonPaste = document.getElementById('r-clip-paste');
  if (btnRibbonPaste && window.__skylineClipboard) {
    const countMatch = countText.match(/^(\d+)\s*\/\s*(\d+)/);
    const atLimit = countMatch ? Number(countMatch[1]) >= Number(countMatch[2]) : false;
    btnRibbonPaste.disabled = atLimit || !window.__skylineClipboard.hasClipboard();
  }

  pullSidebarGenToRibbon();
}

window.addEventListener('skyline-clipboard-change', () => syncRibbonMirrorState());
window.addEventListener('skyline-ui-sync', () => syncRibbonMirrorState());

const observer = new MutationObserver(() => syncRibbonMirrorState());
for (const id of [
  'editor-section',
  'building-count',
  'editor-title',
  'saves-list',
  'floor-summary',
  'workspace-sidebar',
  'building-editor-panel',
  'fps-indicator',
  'trace-underlay-panel',
  'btn-sidebar-mode',
  'btn-editor-mode',
]) {
  const node = document.getElementById(id);
  if (node) observer.observe(node, { attributes: true, childList: true, subtree: true, characterData: true });
}
syncRibbonMirrorState();
