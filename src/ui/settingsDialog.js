// @ts-check
/** @import {UiPreferences, PreferencePatch} from '../types/studio.js' */
// General Settings dialog controller (Theme, Canvas Backdrop, Sidebar Layout, Defaults, Experimental).

import { INTERFACE_SCALES } from '../uiPrefs.js';
import { createControllerScope } from './controllerScope.js';
/** @param {ReturnType<typeof import('./studio/panelControls.js').settingsControls> & {
 * onChangePrefs(patch: PreferencePatch): void, onResetPrefs(): void, onClearHistory(): void,
 * onOpenAbout(): void, onOpenShortcuts(): void, onStartTour(): void
 * }} options */
export function createSettingsDialogController({
  dialogEl,
  btnClose,
  btnDone,
  btnResetPrefs,
  btnClearHistory,
  btnSettingsAbout,
  btnSettingsShortcuts,
  btnSettingsTour,
  themeBtns,
  systemHintEl,
  selectInterfaceScale,
  selectBackdrop,
  selectCompass,
  selectLayout,
  inputDefaultOccH,
  inputDefaultMechH,
  selectDefaultMechStyle,
  selectZonePositionMode,
  inheritanceInputs,
  inputHighContrast,
  inputFocusMode,
  inputCrispFloors,
  inputHoverCallouts,
  inputShowFps,
  onChangePrefs,
  onResetPrefs,
  onClearHistory,
  onOpenAbout,
  onOpenShortcuts,
  onStartTour,
}) {
  const scope = createControllerScope();
  selectInterfaceScale.replaceChildren(...INTERFACE_SCALES.map(scale => new Option(scale + '%', String(scale))));
  scope.listen(selectInterfaceScale, 'change', () => {
    onChangePrefs({ interfaceScale: Number(selectInterfaceScale.value) });
  });

  /** @param {UiPreferences} prefs @param {boolean} systemIsDark */
  function sync(prefs, systemIsDark) {
    for (const btn of themeBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.themeChoice === prefs.theme));
    }
    if (systemHintEl) {
      systemHintEl.textContent = `System is currently ${systemIsDark ? 'dark' : 'light'}`;
    }
    selectInterfaceScale.value = String(prefs.interfaceScale);
    selectBackdrop.value = prefs.canvasBackdrop;
    if (selectCompass) selectCompass.value = prefs.compassFacing || 'north';
    selectLayout.value = prefs.layoutMode;
    inputDefaultOccH.value = String(prefs.defaults.occupiedFloorHeight);
    inputDefaultMechH.value = String(prefs.defaults.mechFloorHeight);
    selectDefaultMechStyle.value = prefs.defaults.mechStyle;
    if (selectZonePositionMode) {
      selectZonePositionMode.value = prefs.defaults.zonePositionMode || 'align';
    }
    for (const [key, input] of Object.entries(inheritanceInputs)) {
      input.checked = prefs.defaults[/** @type {keyof typeof inheritanceInputs} */ (key)];
    }
    inheritanceInputs.allowInheritedOverhangs.disabled = !prefs.defaults.inheritSetbacks;
    if (inputHighContrast) inputHighContrast.checked = Boolean(prefs.accessibility?.highContrast);
    if (inputFocusMode) inputFocusMode.checked = Boolean(prefs.accessibility?.focusMode);
    inputCrispFloors.checked = Boolean(prefs.experimental.crispFloorLines);
    inputHoverCallouts.checked = Boolean(prefs.experimental.hoverCallouts);
    if (inputShowFps) inputShowFps.checked = Boolean(prefs.experimental.showFps);
  }

  for (const btn of themeBtns) {
    scope.listen(btn, 'click', () => {
      onChangePrefs({ theme: /** @type {UiPreferences['theme']} */ (btn.dataset.themeChoice) });
    });
  }

  scope.listen(selectBackdrop, 'change', () => {
    onChangePrefs({ canvasBackdrop: /** @type {UiPreferences['canvasBackdrop']} */ (selectBackdrop.value) });
  });

  if (selectCompass) {
    scope.listen(selectCompass, 'change', () => {
      onChangePrefs({ compassFacing: /** @type {UiPreferences['compassFacing']} */ (selectCompass.value) });
    });
  }

  scope.listen(selectLayout, 'change', () => {
    onChangePrefs({ layoutMode: /** @type {UiPreferences['layoutMode']} */ (selectLayout.value) });
  });

  scope.listen(inputDefaultOccH, 'change', () => {
    const v = Number(inputDefaultOccH.value);
    if (Number.isFinite(v)) onChangePrefs({ defaults: { occupiedFloorHeight: v } });
  });

  scope.listen(inputDefaultMechH, 'change', () => {
    const v = Number(inputDefaultMechH.value);
    if (Number.isFinite(v)) onChangePrefs({ defaults: { mechFloorHeight: v } });
  });

  scope.listen(selectDefaultMechStyle, 'change', () => {
    onChangePrefs({ defaults: { mechStyle: /** @type {UiPreferences['defaults']['mechStyle']} */ (selectDefaultMechStyle.value) } });
  });

  if (selectZonePositionMode) {
    scope.listen(selectZonePositionMode, 'change', () => {
      onChangePrefs({ defaults: { zonePositionMode: /** @type {UiPreferences['defaults']['zonePositionMode']} */ (selectZonePositionMode.value) } });
    });
  }

  for (const [key, input] of Object.entries(inheritanceInputs)) {
    scope.listen(input, 'change', () => onChangePrefs({ defaults: { [key]: input.checked } }));
  }

  if (inputHighContrast) {
    scope.listen(inputHighContrast, 'change', () => {
      onChangePrefs({ accessibility: { highContrast: inputHighContrast.checked } });
    });
  }

  if (inputFocusMode) {
    scope.listen(inputFocusMode, 'change', () => {
      onChangePrefs({ accessibility: { focusMode: inputFocusMode.checked } });
    });
  }

  scope.listen(inputCrispFloors, 'change', () => {
    onChangePrefs({ experimental: { crispFloorLines: inputCrispFloors.checked } });
  });

  scope.listen(inputHoverCallouts, 'change', () => {
    onChangePrefs({ experimental: { hoverCallouts: inputHoverCallouts.checked } });
  });

  if (inputShowFps) {
    scope.listen(inputShowFps, 'change', () => {
      onChangePrefs({ experimental: { showFps: inputShowFps.checked } });
    });
  }

  scope.listen(btnResetPrefs, 'click', () => {
    onResetPrefs();
  });

  scope.listen(btnClearHistory, 'click', () => {
    onClearHistory?.();
  });

  scope.listen(btnSettingsAbout, 'click', () => {
    dialogEl.close();
    onOpenAbout?.();
  });

  scope.listen(btnSettingsShortcuts, 'click', () => {
    dialogEl.close();
    onOpenShortcuts?.();
  });

  scope.listen(btnSettingsTour, 'click', () => {
    dialogEl.close();
    onStartTour?.();
  });

  scope.listen(btnClose, 'click', () => dialogEl.close());
  scope.listen(btnDone, 'click', () => dialogEl.close());
  scope.listen(dialogEl, 'click', (e) => {
    if (e.target === dialogEl) dialogEl.close();
  });

  scope.onDestroy(() => { if (dialogEl.open) dialogEl.close(); });
  return {
    destroy: scope.destroy,
    changePrefs: onChangePrefs,
    /** @param {UiPreferences} prefs @param {boolean} systemIsDark */
    open(prefs, systemIsDark) {
      sync(prefs, systemIsDark);
      if (!dialogEl.open) dialogEl.showModal();
    },
    sync,
  };
}
