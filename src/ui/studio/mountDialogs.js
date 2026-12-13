// @ts-check
import { requiredButton, requiredDialog, requiredElement, requiredInput, requiredTextarea } from '../controls.js';
import { createDialogsController } from '../dialogs.js';

export function dialogControls() {
  return {
    confirmClearDialog: requiredDialog('confirm-clear-dialog'),
    clearDialogDesc: requiredElement('clear-dialog-desc'),
    btnCancelClear: requiredButton('btn-cancel-clear'),
    btnConfirmClear: requiredButton('btn-confirm-clear'),
    confirmReplaceDialog: requiredDialog('confirm-replace-dialog'),
    replaceDialogTitle: requiredElement('replace-dialog-title'),
    replaceDialogDesc: requiredElement('replace-dialog-desc'),
    btnCancelReplace: requiredButton('btn-cancel-replace'),
    btnConfirmReplace: requiredButton('btn-confirm-replace'),
    deleteWarnDialog: requiredDialog('delete-warn-dialog'),
    deleteWarnDesc: requiredElement('delete-warn-desc'),
    btnCancelDeleteWarn: requiredButton('btn-cancel-delete-warn'),
    btnConfirmDeleteWarn: requiredButton('btn-confirm-delete-warn'),
    shortcutsDialog: requiredDialog('shortcuts-dialog'),
    shortcutsBodyEl: requiredElement('shortcuts-body'),
    btnCloseShortcuts: requiredButton('btn-close-shortcuts'),
    paletteDialog: requiredDialog('command-palette-dialog'),
    paletteInput: requiredInput('palette-input'),
    paletteListEl: requiredElement('palette-list'),
    btnClosePalette: requiredButton('btn-close-palette'),
    changelogDialog: requiredDialog('changelog-dialog'),
    btnCloseChangelog: requiredButton('btn-close-changelog'),
    btnOpenLicense: requiredButton('btn-open-license'),
    licenseDialog: requiredDialog('license-dialog'),
    licenseTextBox: requiredTextarea('license-text-box'),
    btnCopyLicense: requiredButton('btn-copy-license'),
    btnCloseLicense: requiredButton('btn-close-license'),
    btnCloseLicenseX: requiredButton('btn-close-license-x'),
  };
}

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'commands' | 'store' | 'selection' | 'markBuildingsChanged' | 'syncAllViews'
 *   | 'announce'>} options
 */
export function mountDialogs({ commands, store, selection, markBuildingsChanged, syncAllViews, announce }) {
  return createDialogsController({
    ...dialogControls(),
    onConfirmClearAll: () => {
      commands.clearZoneMemory();
      store.replaceAll([]);
      selection.buildingKey = null;
      selection.zoneKey = null;
      markBuildingsChanged({ customized: false, label: 'Clear All Buildings' });
      syncAllViews();
      announce('Cleared all buildings.');
    },
  });
}
