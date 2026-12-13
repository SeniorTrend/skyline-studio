// @ts-check
// Keep controls attached on ordinary state changes. Move a row only when its order changes.
/**
 * @param {HTMLElement} list
 * @param {HTMLElement} element
 * @param {Element | null} before
 */
function placeRow(list, element, before) {
  if (element === before) return;
  if (element.parentElement === list && list.moveBefore) {
    list.moveBefore(element, before);
    return;
  }
  const focused = document.activeElement;
  const restoreFocus = focused && element.contains(focused);
  list.insertBefore(element, before);
  if (restoreFocus && 'focus' in focused && typeof focused.focus === 'function') focused.focus({ preventScroll: true });
}

/**
 * @template Item, State
 * @typedef {{element: HTMLElement, update: (item: Item, index: number, state: State) => void}} ListRow
 */

/**
 * @template {{readonly key: string}} Item
 * @template State
 * @param {HTMLElement} list
 * @param {(key: Item['key']) => ListRow<Item, State>} createRow
 */
export function createKeyedList(list, createRow) {
  /** @type {Map<Item['key'], ListRow<Item, State>>} */
  const rows = new Map();

  // Only clearing the list can omit the state used by row updates.
  /** @param {[items: readonly Item[], state: State] | [items: readonly []]} args */
  return function render(...args) {
    const items = args[0];
    const present = new Set(items.map(item => item.key));
    for (const [key, row] of rows) {
      if (present.has(key)) continue;
      row.element.remove();
      rows.delete(key);
    }
    if (args.length === 1) return;
    const state = args[1];
    items.forEach((item, index) => {
      let row = rows.get(item.key);
      if (!row) {
        row = createRow(item.key);
        rows.set(item.key, row);
      }
      row.update(item, index, state);
      placeRow(list, row.element, list.children[index] ?? null);
    });
  };
}

/**
 * @param {Element} element
 * @param {string} value
 */
export function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}
