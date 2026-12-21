// @ts-check
import { requiredElement, requiredButton } from '../controls.js';

/**
 * The editor and its companion share one list, with the same rows and selection.
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'scope' | 'uiPrefs' | 'panelState' | 'setWindowOpen' | 'editorUI'> & {syncPanelLayout(): void, revealSelection(): void}} options
 */
export function mountHierarchy({ scope, uiPrefs, panelState, setWindowOpen, editorUI, syncPanelLayout, revealSelection }) {
  const panel = requiredElement('zone-hierarchy');
  const navigation = requiredElement('zone-navigation');
  const slot = requiredElement('hierarchy-slot');
  const inline = requiredElement('zones-inline');
  const placement = requiredElement('hierarchy-placement');
  const left = requiredButton('hierarchy-left');
  const right = requiredButton('hierarchy-right');
  const toggle = requiredButton('toggle-hierarchy');
  const local = requiredButton('editor-hierarchy');

  function sync() {
    const { hierarchyOpen, hierarchySide } = uiPrefs.get();
    const visible = hierarchyOpen && panelState.editorOpen;
    const parent = hierarchyOpen ? slot : inline;
    if (navigation.parentElement !== parent) parent.append(navigation);
    panel.hidden = !hierarchyOpen;
    inline.hidden = hierarchyOpen;
    placement.hidden = !hierarchyOpen;
    editorUI.panelEl.dataset.hierarchy = hierarchyOpen ? hierarchySide : 'closed';
    left.setAttribute('aria-pressed', String(hierarchySide === 'left'));
    right.setAttribute('aria-pressed', String(hierarchySide === 'right'));
    toggle.setAttribute('aria-expanded', String(visible));
    toggle.setAttribute('aria-pressed', String(visible));
    local.setAttribute('aria-expanded', String(hierarchyOpen));
  }

  /** @param {boolean} open */
  function show(open) {
    uiPrefs.update({ hierarchyOpen: open });
    if (open && !panelState.editorOpen) setWindowOpen('editor', true);
    else syncPanelLayout();
    if (open) revealSelection();
  }

  scope.listen(toggle, 'click', () => show(!panelState.editorOpen || !uiPrefs.get().hierarchyOpen));
  scope.listen(local, 'click', () => show(!uiPrefs.get().hierarchyOpen));
  scope.listen(requiredButton('hide-hierarchy'), 'click', () => {
    show(false);
    local.focus({ preventScroll: true });
  });
  scope.listen(left, 'click', () => {
    uiPrefs.update({ hierarchySide: 'left' });
    sync();
  });
  scope.listen(right, 'click', () => {
    uiPrefs.update({ hierarchySide: 'right' });
    sync();
  });
  return { sync };
}
