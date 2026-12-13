// @ts-check
// WAI-ARIA Authoring Practices (APG) keyboard navigation helpers for tablists and dialogs.

import { createControllerScope } from './controllerScope.js';
/** @param {ParentNode} [root] */
export function bindTablistArrowNav(root = document) {
  const scope = createControllerScope();
  const tablists = /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('[role="tablist"]'));
  for (const tablist of tablists) {
    if (tablist.dataset.apgBound === 'true') continue;
    tablist.dataset.apgBound = 'true';
    scope.onDestroy(() => { delete tablist.dataset.apgBound; });

    scope.listen(tablist, 'keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const buttons = /** @type {NodeListOf<HTMLElement>} */ (tablist.querySelectorAll('[role="tab"]:not([disabled])'));
      const tabs = Array.from(buttons);
      if (tabs.length < 2) return;
      const idx = tabs.findIndex(tab => tab === document.activeElement);
      if (idx === -1) return;

      e.preventDefault();
      let nextIdx = idx;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabs.length - 1;

      tabs[nextIdx].focus();
      tabs[nextIdx].click();
    });
  }
  return { destroy: scope.destroy };
}
