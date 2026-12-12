// The application supplies commands and pushes state changes to this view.
// Only the Ribbon's own controls are read here.
import { BULKHEAD_ALIGNMENT, LIMITS } from '../constants.js';
import { DAYTIME_TONES } from '../palettes.js';

const DEFAULT_HELP_TEXT =
  'Hover any command for a tooltip · Drag sky to pan · Scroll to zoom (1×–2×) · Right-click anywhere for quick actions';

const control = key => document.getElementById(key);

function pressed(key, active) {
  control(key).setAttribute('aria-pressed', String(active));
}

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function syncField(element, value) {
  if (element !== document.activeElement && element.value !== String(value)) {
    element.value = value;
  }
}

function bindShell(listen) {
  const chrome = control('ribbon-chrome');
  const tabs = chrome.querySelectorAll('[data-ribbon-tab]');
  const panes = chrome.querySelectorAll('[data-ribbon-pane]');
  const collapse = control('r-toggle-collapse');
  const start = control('btn-file-start');
  const menu = control('file-start-menu');

  function setMenu(open) {
    menu.hidden = !open;
    start.setAttribute('aria-expanded', String(open));
  }

  function setCollapsed(collapsed) {
    chrome.classList.toggle('is-collapsed', collapsed);
    collapse.setAttribute('aria-expanded', String(!collapsed));
    setText(collapse, collapsed ? '▾ Ribbon' : '▴ Ribbon');
  }

  listen(start, 'click', () => setMenu(menu.hidden));
  listen(control('r-view-open-files'), 'click', () => setMenu(true));
  listen(document, 'pointerdown', event => {
    if (!menu.hidden && !menu.contains(event.target) && !start.contains(event.target)) setMenu(false);
  });
  listen(window, 'keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      event.stopPropagation();
      setMenu(false);
    }
  }, true);
  listen(collapse, 'click', () => {
    setMenu(false);
    setCollapsed(!chrome.classList.contains('is-collapsed'));
  });
  for (const tab of tabs) {
    listen(tab, 'click', () => {
      setMenu(false);
      for (const button of tabs) button.setAttribute('aria-selected', String(button === tab));
      for (const pane of panes) pane.hidden = pane.dataset.ribbonPane !== tab.dataset.ribbonTab;
      setCollapsed(false);
    });
  }
  return () => setMenu(false);
}

function bindActions(actions, bind, closeMenu) {
  const { files, editor, tooltips } = actions;
  const backstage = {
    'r-start-save': files.save,
    'r-start-new': files.createBlank,
    'r-start-clone': files.clone,
    'r-start-json': files.exportJson,
    'r-start-xml': files.exportXml,
    'r-start-zip': files.exportZip,
    'r-start-import': files.importJson,
    'r-start-exp-bldg-png': actions.exportBuildingPng,
    'r-start-exp-bldg-svg': actions.exportBuildingSvg,
    'r-start-exp-map-png': actions.exportMapPng,
    'r-start-settings': actions.openSettings,
    'r-start-tour': actions.startTour,
    'r-file-about': actions.openAbout,
    'r-file-shortcuts': actions.openShortcuts,
    'r-file-tour': actions.startTour,
  };
  for (const [key, run] of Object.entries(backstage)) {
    bind(key, () => {
      closeMenu();
      run();
    });
  }

  const buttons = {
    'r-qat-save': files.save,
    'r-qat-undo': actions.undo,
    'r-qat-redo': actions.redo,
    'r-clip-copy': actions.copy,
    'r-clip-cut': actions.cut,
    'r-clip-paste': actions.paste,
    'r-home-clear': actions.requestClearAll,
    'r-home-layout-mode': actions.toggleAllPanelsMode,
    'r-view-sidebar-toggle': actions.toggleSidebar,
    'r-view-editor-toggle': actions.toggleEditor,
    'r-view-sidebar-mode': () => actions.toggleWindowMode('sidebar'),
    'r-view-editor-mode': () => actions.toggleWindowMode('editor'),
    'r-view-reset-windows': actions.resetWindowLayout,
    'r-view-fps': actions.toggleFpsCounter,
    'r-view-measure': actions.toggleMeasureMode,
    'r-view-trace': actions.toggleTracePanel,
    'r-gen-apply': actions.generator.generate,
    'r-gen-random': actions.requestRandomize,
    'r-gen-default': actions.requestRestoreDefault,
    'r-gen-open-panel': actions.openGenerator,
    'r-help-changelog': actions.openAbout,
    'r-help-tooltips': () => {
      const enabled = !tooltips.isEnabled();
      tooltips.setEnabled(enabled);
      pressed('r-help-tooltips', enabled);
      setText(control('r-help-tooltips'), enabled ? 'Rich Tooltips: On' : 'Rich Tooltips: Off');
    },
  };
  for (const [key, run] of Object.entries(buttons)) bind(key, run);

  for (const prefix of ['r-home', 'r-bldg']) {
    bind(prefix + '-dup', editor.onDuplicate);
    bind(prefix + '-del', editor.onRemove);
    bind(prefix + '-add-zone', () => editor.onAddZone('occupied'));
    bind(prefix + '-add-mech', () => editor.onAddZone('mechanical'));
    bind(prefix + '-reroll', editor.onRerollName);
  }
}

function bindPreferences(changePrefs, listen) {
  const themes = document.querySelectorAll('[data-ribbon-theme]');
  const directions = document.querySelectorAll('[data-ribbon-compass]');
  for (const button of themes) {
    listen(button, 'click', () => changePrefs({ theme: button.dataset.ribbonTheme }));
  }
  for (const button of directions) {
    listen(button, 'click', () => changePrefs({ compassFacing: button.dataset.ribbonCompass }));
  }
  return ({ theme, compassFacing }) => {
    for (const button of themes) button.setAttribute('aria-pressed', String(button.dataset.ribbonTheme === theme));
    for (const button of directions) button.setAttribute('aria-pressed', String(button.dataset.ribbonCompass === compassFacing));
  };
}

function bindGenerator(generator, listen) {
  const fields = {
    count: control('r-gen-count'),
    distribution: control('r-gen-dist'),
    minHeight: control('r-gen-min'),
    maxHeight: control('r-gen-max'),
    seed: control('r-gen-seed'),
  };
  for (const [key, input] of Object.entries(fields)) {
    listen(input, 'change', () => generator.updateDraft({ [key]: input.value }));
  }
  return draft => {
    for (const [key, input] of Object.entries(fields)) syncField(input, draft[key]);
  };
}

function createSwatches(editor, listen) {
  const container = control('ribbon-tone-swatches');
  const swatches = DAYTIME_TONES.map(tone => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tone-swatch';
    button.dataset.ribbonTone = tone.key;
    button.style.background = `linear-gradient(135deg, ${tone.fill} 0%, ${tone.sideShade} 100%)`;
    button.setAttribute('aria-label', `${tone.label} facade tone`);
    button.dataset.tipTitle = tone.label;
    button.dataset.tipDesc = `Apply the ${tone.label} daytime architectural facade tone to the selected tower.`;
    listen(button, 'click', () => editor.onUpdate({ tone: tone.key }));
    return button;
  });
  container.replaceChildren(...swatches);
  return swatches;
}

function bindBuilding(editor, bind, listen) {
  let selected = null;
  const swatches = createSwatches(editor, listen);
  const fields = [
    ['r-bldg-name', building => building.name, name => ({ name, hasCustomName: true })],
    ['r-bldg-width', building => building.width, width => ({ width })],
    ['r-bldg-x', building => building.x, x => ({ x })],
    ['r-bldg-bh-h', building => building.bulkhead.height.toFixed(1), height => ({ bulkhead: { height } })],
    ['r-bldg-bh-w', building => building.bulkhead.width, width => ({ bulkhead: { width } })],
  ];
  for (const [key, , patch] of fields) {
    const input = control(key);
    listen(input, 'input', () => {
      if (input.type === 'number' && !Number.isFinite(input.valueAsNumber)) return;
      const value = input.type === 'number' ? input.valueAsNumber : input.value;
      if (key.startsWith('r-bldg-bh-') && value <= 0) return;
      editor.onUpdate(patch(value));
    });
    listen(input, 'blur', editor.onSync);
  }
  bind('r-bldg-wider', () => editor.onUpdate({ width: selected.width + 4 }));
  bind('r-bldg-narrower', () => editor.onUpdate({ width: selected.width - 4 }));
  bind('r-bldg-fg', () => editor.onUpdate({ layer: 'foreground' }));
  bind('r-bldg-bg', () => editor.onUpdate({ layer: 'background' }));
  for (const [alignment, offsetRatio] of Object.entries(BULKHEAD_ALIGNMENT)) {
    bind('r-bldg-bh-' + alignment, () => editor.onUpdate({ bulkhead: { offsetRatio } }));
  }

  const dependent = [
    ...document.querySelectorAll('[data-ribbon-pane="building"] button, [data-ribbon-pane="building"] input'),
    ...['r-clip-cut', 'r-clip-copy', 'r-home-del', 'r-home-add-zone', 'r-home-add-mech',
      'r-home-reroll', 'r-start-exp-bldg-png', 'r-start-exp-bldg-svg'].map(control),
  ];
  return (building, { atLimit }) => {
    selected = building;
    for (const element of dependent) element.disabled = !building;
    control('rtab-building').classList.toggle('has-selection', Boolean(building));
    for (const [key, read] of fields) syncField(control(key), building ? read(building) : '');
    for (const prefix of ['r-home', 'r-bldg']) {
      control(prefix + '-dup').disabled = !building || atLimit;
      control(prefix + '-reroll').classList.toggle('is-custom-name-warn', Boolean(building?.hasCustomName));
    }
    for (const button of swatches) {
      button.setAttribute('aria-pressed', String(button.dataset.ribbonTone === building?.tone));
    }
    pressed('r-bldg-fg', building?.layer === 'foreground');
    pressed('r-bldg-bg', building?.layer === 'background');
    if (building?.bulkhead.integrateEquilateral) {
      for (const field of ['w', 'left', 'center', 'right']) control('r-bldg-bh-' + field).disabled = true;
    }
    setText(control('status-selection'), building ? `${building.name} · ${building.height.toFixed(1)} m` : 'No selection');
  };
}

function renderPanels({ sidebarOpen, editorOpen, sidebarFloating, editorFloating, mode }) {
  setText(control('r-home-layout-mode').querySelector('span:not([data-icon])'), 'Mode: ' + mode);
  pressed('r-view-sidebar-toggle', sidebarOpen);
  pressed('r-view-editor-toggle', editorOpen);
  pressed('r-view-sidebar-mode', sidebarFloating);
  pressed('r-view-editor-mode', editorFloating);
}

function renderHelp(info) {
  setText(control('status-help-badge'), info?.title || 'Help');
  setText(control('status-help-text'), info?.desc || info?.title || DEFAULT_HELP_TEXT);
}

function renderClipboard({ count, canPaste }) {
  control('r-clip-paste').disabled = !canPaste;
  control('r-home-clear').disabled = count === 0;
  setText(control('status-count'), `${count}/${LIMITS.MAX_BUILDINGS_PER_SAVE} buildings`);
}

export function createRibbonController(actions) {
  const controller = new AbortController();
  const listen = (target, type, handler, capture = false) => {
    target.addEventListener(type, handler, { signal: controller.signal, capture });
  };
  const bind = (key, run) => listen(control(key), 'click', () => run());
  const closeMenu = bindShell(listen);
  bindActions(actions, bind, closeMenu);
  return {
    renderSelection: bindBuilding(actions.editor, bind, listen),
    renderPreferences: bindPreferences(actions.changePrefs, listen),
    renderGenerator: bindGenerator(actions.generator, listen),
    renderClipboard,
    renderHelp,
    renderPanels,
    renderHistory(canUndo, canRedo) {
      control('r-qat-undo').disabled = !canUndo;
      control('r-qat-redo').disabled = !canRedo;
    },
    renderFps: active => pressed('r-view-fps', active),
    renderMeasure: active => pressed('r-view-measure', active),
    renderTrace: active => pressed('r-view-trace', active),
    renderSave: name => setText(control('ribbon-active-save'), name),
    destroy() {
      controller.abort();
      closeMenu();
      control('ribbon-tone-swatches').replaceChildren();
    },
  };
}
