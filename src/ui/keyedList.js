// Keep controls attached on ordinary state changes. Move a row only when its order changes.
function placeRow(list, element, before) {
  if (element === before) return;
  if (element.parentElement === list && list.moveBefore) {
    list.moveBefore(element, before);
    return;
  }
  const focused = document.activeElement;
  const restoreFocus = focused && element.contains(focused);
  list.insertBefore(element, before);
  if (restoreFocus) focused.focus({ preventScroll: true });
}

export function createKeyedList(list, createRow) {
  const rows = new Map();
  return function render(items, state) {
    const present = new Set(items.map(item => item.key));
    for (const [key, row] of rows) {
      if (present.has(key)) continue;
      row.element.remove();
      rows.delete(key);
    }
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

export function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}
