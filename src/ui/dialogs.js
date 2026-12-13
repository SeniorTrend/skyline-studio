// @ts-check
/** @import {PaletteAction} from '../types/studio.js' */
import { createControllerScope } from './controllerScope.js';
// Minimal native <dialog> controllers for destructive Clear All confirmation and Changelog reference.
// Everyday controls (Files, Savefiles, Buildings, Generator) now live inline in the Left Studio Sidebar.

import { APP_VERSION } from '../constants.js';
import { CHANGELOG_ENTRIES } from '../changelog.js';
import { COPYRIGHT_NOTICE, LICENSE_TEXT } from '../license.js';
import { formatShortcut } from '../input/keybindings.js';

/** @param {ReturnType<typeof import('./studio/mountDialogs.js').dialogControls> & {onConfirmClearAll(): void}} options */
export function createDialogsController({
  confirmClearDialog,
  clearDialogDesc,
  btnCancelClear,
  btnConfirmClear,
  confirmReplaceDialog,
  replaceDialogTitle,
  replaceDialogDesc,
  btnCancelReplace,
  btnConfirmReplace,
  deleteWarnDialog,
  deleteWarnDesc,
  btnCancelDeleteWarn,
  btnConfirmDeleteWarn,
  shortcutsDialog,
  shortcutsBodyEl,
  btnCloseShortcuts,
  paletteDialog,
  paletteInput,
  paletteListEl,
  btnClosePalette,
  changelogDialog,
  btnCloseChangelog,
  btnOpenLicense,
  licenseDialog,
  licenseTextBox,
  btnCopyLicense,
  btnCloseLicense,
  btnCloseLicenseX,
  onConfirmClearAll,
}) {
  const scope = createControllerScope();
  let copyTimer = 0;
  /** @type {(() => void) | null} */
  let pendingReplaceAction = null;
  /** @type {(() => void) | null} */
  let pendingDeleteAction = null;
  /** @type {PaletteAction[]} */
  let paletteActions = [];

  // Consume Escape before the canvas sees it. A non-modal dialog opened
  // with show() also needs an explicit close, unlike a modal dialog.
  /** @param {HTMLDialogElement} dialog @param {HTMLElement} button @param {() => void} clearPending */
  function bindCancel(dialog, button, clearPending) {
    if (!dialog) return;
    function cancel() {
      clearPending();
      dialog.close();
    }
    scope.listen(button, 'click', cancel);
    scope.listen(dialog, 'keydown', event => {
      if (event.key !== 'Escape' || event.isComposing || !dialog.open) return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    });
    scope.listen(dialog, 'cancel', clearPending);
    scope.listen(dialog, 'close', () => {
      if (!dialog.open) clearPending();
    });
  }

  bindCancel(confirmClearDialog, btnCancelClear, () => {});
  bindCancel(confirmReplaceDialog, btnCancelReplace, () => { pendingReplaceAction = null; });
  bindCancel(deleteWarnDialog, btnCancelDeleteWarn, () => { pendingDeleteAction = null; });

  function cancelDelete() {
    pendingDeleteAction = null;
    if (deleteWarnDialog?.open) deleteWarnDialog.close();
  }

  scope.listen(btnConfirmClear, 'click', () => {
    cancelDelete();
    confirmClearDialog.close();
    onConfirmClearAll();
  });

  scope.listen(btnConfirmReplace, 'click', () => {
    const fn = pendingReplaceAction;
    pendingReplaceAction = null;
    cancelDelete();
    confirmReplaceDialog.close();
    if (fn) fn();
  });
  /** @param {HTMLDialogElement} dialogEl */
  function openModalSafe(dialogEl) {
    if (dialogEl && !dialogEl.open) {
      dialogEl.showModal();
    }
  }

  // Non-blocking delete warning dialog for user-edited buildings (opened via .show(), not .showModal())
  scope.listen(btnConfirmDeleteWarn, 'click', () => {
    const fn = pendingDeleteAction;
    cancelDelete();
    if (fn) fn();
  });
  scope.listen(btnCloseShortcuts, 'click', () => shortcutsDialog?.close());
  scope.listen(btnClosePalette, 'click', () => paletteDialog?.close());

  function renderPaletteItems(query = '') {
    if (!paletteListEl) return;
    const q = query.trim().toLowerCase();
    paletteListEl.innerHTML = '';
    const matches = paletteActions.filter(
      (a) => !q || a.label.toLowerCase().includes(q) || (a.category || '').toLowerCase().includes(q)
    );
    for (const item of matches.slice(0, 24)) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-item-btn';
      const labelSpan = document.createElement('span');
      labelSpan.textContent = item.label;
      btn.appendChild(labelSpan);
      if (item.shortcut) {
        const kbd = document.createElement('kbd');
        kbd.textContent = item.shortcut;
        btn.appendChild(kbd);
      }
      btn.addEventListener('click', () => {
        paletteDialog?.close();
        item.run();
      });
      li.appendChild(btn);
      paletteListEl.appendChild(li);
    }
  }

  scope.listen(paletteInput, 'input', () => renderPaletteItems(paletteInput.value));
  scope.listen(paletteInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      const firstBtn = paletteListEl?.querySelector('.palette-item-btn');
      if (firstBtn instanceof HTMLButtonElement) {
        e.preventDefault();
        firstBtn.click();
      }
    }
  });

  scope.listen(btnCloseChangelog, 'click', () => changelogDialog.close());

  const aboutCopyEl = changelogDialog?.querySelector('#about-copyright');
  if (aboutCopyEl) aboutCopyEl.textContent = COPYRIGHT_NOTICE;

  scope.listen(btnOpenLicense, 'click', () => {
    if (licenseTextBox) licenseTextBox.value = LICENSE_TEXT;
    openModalSafe(licenseDialog);
    if (licenseTextBox) {
      licenseTextBox.focus();
      licenseTextBox.select();
    }
  });
  scope.listen(btnCloseLicense, 'click', () => licenseDialog?.close());
  scope.listen(btnCloseLicenseX, 'click', () => licenseDialog?.close());
  scope.listen(btnCopyLicense, 'click', async () => {
    if (!licenseTextBox) return;
    const text = licenseTextBox.value;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        licenseTextBox.select();
        document.execCommand?.('copy');
      }
      if (scope.signal.aborted) return;
      btnCopyLicense.textContent = 'Copied!';
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        if (btnCopyLicense) btnCopyLicense.textContent = 'Copy';
      }, 1500);
    } catch {
      licenseTextBox.select();
      document.execCommand?.('copy');
    }
  });

  // Render internal changelog entries dynamically so Classic & Ribbon UIs never drift
  function renderChangelog() {
    if (!changelogDialog) return;
    const versionBadge = changelogDialog.querySelector('.badge-version');
    if (versionBadge) versionBadge.textContent = `v${APP_VERSION}`;
    const scrollEl = changelogDialog.querySelector('.changelog-scroll');
    if (!scrollEl) return;
    scrollEl.innerHTML = '';
    for (const entry of CHANGELOG_ENTRIES) {
      const sec = document.createElement('section');
      sec.className = 'changelog-entry';
      const h3 = document.createElement('h3');
      h3.textContent = `${entry.version} `;
      if (entry.badge) {
        const span = document.createElement('span');
        span.className = 'cl-date';
        span.textContent = entry.badge;
        h3.appendChild(span);
      }
      const ul = document.createElement('ul');
      for (const item of entry.items) {
        const li = document.createElement('li');
        const strong = document.createElement('strong');
        strong.textContent = `${item.title}: `;
        li.append(strong, document.createTextNode(item.body));
        ul.appendChild(li);
      }
      sec.append(h3, ul);
      scrollEl.appendChild(sec);
    }
  }
  renderChangelog();

  return {
    cancelDelete,
    destroy() {
      scope.destroy();
      clearTimeout(copyTimer);
      pendingReplaceAction = null;
      pendingDeleteAction = null;
      paletteActions = [];
      for (const dialog of [confirmClearDialog, confirmReplaceDialog, deleteWarnDialog,
        shortcutsDialog, paletteDialog, changelogDialog, licenseDialog]) {
        if (dialog?.open) dialog.close();
      }
      paletteListEl?.replaceChildren();
    },
    /** @param {number} count */
    openClearConfirm(count) {
      if (count === 0) return;
      clearDialogDesc.textContent = `This will remove all ${count} ${count === 1 ? 'building' : 'buildings'} currently on the canvas.`;
      openModalSafe(confirmClearDialog);
    },
    /** @param {{title: string, description: string, confirmLabel?: string, onConfirm: () => void}} options */
    openReplaceConfirm({ title, description, confirmLabel = 'Replace Skyline', onConfirm }) {
      replaceDialogTitle.textContent = title;
      replaceDialogDesc.textContent = description;
      btnConfirmReplace.textContent = confirmLabel;
      pendingReplaceAction = onConfirm;
      openModalSafe(confirmReplaceDialog);
    },
    /** @param {{buildingName: string, onConfirm: () => void}} options */
    openDeleteBuildingConfirm({ buildingName, onConfirm }) {
      if (!deleteWarnDialog) {
        onConfirm?.();
        return;
      }
      if (deleteWarnDesc) {
        deleteWarnDesc.textContent = `"${buildingName}" has been edited. Delete this building?`;
      }
      pendingDeleteAction = onConfirm;
      if (!deleteWarnDialog.open) {
        deleteWarnDialog.show(); // Non-blocking: does not dim or lock the canvas
      }
    },
    /** @param {readonly {label: string, keys: readonly string[]}[]} [bindings] */
    openShortcuts(bindings = []) {
      if (!shortcutsDialog || !shortcutsBodyEl) return;
      const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || '');
      shortcutsBodyEl.innerHTML = '';
      for (const b of bindings) {
        const row = document.createElement('div');
        row.className = 'shortcut-row';
        const lbl = document.createElement('span');
        lbl.textContent = b.label;
        const keys = document.createElement('span');
        keys.className = 'shortcut-keys';
        for (const k of b.keys) {
          const kbd = document.createElement('kbd');
          kbd.textContent = formatShortcut(k, { isMac });
          keys.appendChild(kbd);
        }
        row.append(lbl, keys);
        shortcutsBodyEl.appendChild(row);
      }
      openModalSafe(shortcutsDialog);
    },
    /** @param {PaletteAction[]} [actions] */
    openCommandPalette(actions = []) {
      if (!paletteDialog) return;
      paletteActions = actions;
      if (paletteInput) paletteInput.value = '';
      renderPaletteItems('');
      openModalSafe(paletteDialog);
      paletteInput?.focus();
    },
    openChangelog() {
      openModalSafe(changelogDialog);
    },
  };
}
