// @ts-check
import { matchingControls, requiredButton, requiredDialog, requiredElement, requiredInput, requiredSelect } from '../controls.js';

export function generatorControls() {
  return {
    inputCountRange: requiredInput('input-rand-count-range'),
    inputCountNum: requiredInput('input-rand-count-num'),
    inputDist: requiredSelect('input-rand-dist'),
    normalParamsRow: requiredElement('normal-params-row'),
    inputMean: requiredInput('input-rand-mean'),
    inputStdDev: requiredInput('input-rand-stddev'),
    inputMinH: requiredInput('input-rand-min-h'),
    inputMaxH: requiredInput('input-rand-max-h'),
    inputTwoLayers: requiredInput('input-rand-two-layers'),
    inputSeed: requiredInput('input-rand-seed'),
    btnNewSeed: requiredButton('btn-new-seed'),
    btnGenerate: requiredButton('btn-apply-rand'),
  };
}

export function settingsControls() {
  return {
    dialogEl: requiredDialog('settings-dialog'),
    btnClose: requiredButton('btn-close-settings'),
    btnDone: requiredButton('btn-done-settings'),
    btnResetPrefs: requiredButton('btn-reset-prefs'),
    btnClearHistory: requiredButton('btn-clear-history'),
    btnSettingsAbout: requiredButton('btn-settings-about'),
    btnSettingsShortcuts: requiredButton('btn-settings-shortcuts'),
    btnSettingsTour: requiredButton('btn-settings-tour'),
    themeBtns: matchingControls('[data-theme-choice]'),
    systemHintEl: requiredElement('settings-system-hint'),
    selectInterfaceScale: requiredSelect('settings-interface-scale'),
    selectBackdrop: requiredSelect('settings-backdrop'),
    selectCompass: requiredSelect('settings-compass'),
    selectLayout: requiredSelect('settings-layout'),
    inputDefaultOccH: requiredInput('settings-default-occ-h'),
    inputDefaultMechH: requiredInput('settings-default-mech-h'),
    selectDefaultMechStyle: requiredSelect('settings-default-mech-style'),
    selectZonePositionMode: requiredSelect('settings-zone-position-mode'),
    inheritanceInputs: {
      inheritLastZone: requiredInput('settings-inherit-zone'),
      inheritSetbacks: requiredInput('settings-inherit-setbacks'),
      inheritTapering: requiredInput('settings-inherit-tapering'),
      allowInheritedOverhangs: requiredInput('settings-inherit-overhangs'),
    },
    inputHighContrast: requiredInput('settings-high-contrast'),
    inputFocusMode: requiredInput('settings-focus-mode'),
    inputCrispFloors: requiredInput('settings-crisp-floors'),
    inputHoverCallouts: requiredInput('settings-hover-callouts'),
    inputShowFps: requiredInput('settings-show-fps'),
  };
}
