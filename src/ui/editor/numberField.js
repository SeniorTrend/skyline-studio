// @ts-check
// Number controls commit valid numeric edits and resync normalized values on blur.
/**
 * @param {{key: string, label: string, className: string, min: number, max: number,
 *   step: number, value: number | string, disabled?: boolean}} options
 * @param {(value: number) => void} update
 * @param {() => void} sync
 */
export function numberField({ key, label, className, min, max, step, value, disabled = false }, update, sync) {
  const field = document.createElement('div');
  field.className = 'compact-field';
  const caption = document.createElement('label');
  caption.htmlFor = key;
  caption.textContent = label;
  const input = document.createElement('input');
  input.type = 'number';
  input.id = key;
  input.className = className;
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.disabled = disabled;
  input.addEventListener('input', () => {
    const next = Number(input.value);
    if (Number.isFinite(next)) update(next);
  });
  input.addEventListener('blur', () => sync());
  field.append(caption, input);
  return { field, input };
}
