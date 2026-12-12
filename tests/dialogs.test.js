import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createDialogsController } from '../src/ui/dialogs.js';

class TestDialog extends EventTarget {
  open = false;
  show() { this.open = true; }
  showModal() { this.show(); }
  close() { this.open = false; }
}

describe('Destructive prompts', () => {
  test('Escape consumes the keystroke and cancels the pending operation before close fires', () => {
    const confirmClearDialog = new TestDialog();
    const confirmReplaceDialog = new TestDialog();
    const deleteWarnDialog = new TestDialog();
    const btnConfirmDeleteWarn = new EventTarget();
    const btnConfirmReplace = new EventTarget();
    const dialogs = createDialogsController({
      confirmClearDialog, confirmReplaceDialog, deleteWarnDialog,
      btnConfirmDeleteWarn, btnConfirmReplace,
      btnConfirmClear: new EventTarget(), btnCloseChangelog: new EventTarget(),
      clearDialogDesc: {}, replaceDialogTitle: {}, replaceDialogDesc: {},
    });
    let confirmed = 0;
    const onConfirm = () => { confirmed += 1; };
    function escape(dialog) {
      assert.equal(dialog.open, true);
      const event = new Event('keydown', { cancelable: true });
      event.key = 'Escape';
      dialog.dispatchEvent(event);
      assert.equal(event.defaultPrevented, true);
      assert.equal(dialog.open, false);
    }
    dialogs.openClearConfirm(1);
    escape(confirmClearDialog);
    dialogs.openReplaceConfirm({ onConfirm });
    escape(confirmReplaceDialog);
    btnConfirmReplace.dispatchEvent(new Event('click'));
    dialogs.openDeleteBuildingConfirm({ onConfirm });
    escape(deleteWarnDialog);
    btnConfirmDeleteWarn.dispatchEvent(new Event('click'));
    assert.equal(confirmed, 0);

    dialogs.openDeleteBuildingConfirm({ onConfirm });
    deleteWarnDialog.dispatchEvent(new Event('close')); // Late close from the previous prompt.
    btnConfirmDeleteWarn.dispatchEvent(new Event('click'));
    assert.equal(confirmed, 1);
  });
});
