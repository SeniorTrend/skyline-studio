// @ts-check
// Reusable accessible native range slider helpers (Modern Web Guidance compliant).

/** @param {HTMLInputElement} slider */
export function syncRangeVisual(slider) {
  slider.style.setProperty('--attr-min', slider.min || '0');
  slider.style.setProperty('--attr-max', slider.max || '100');
  slider.style.setProperty('--control-value', slider.value);
}

/**
 * Builds a labeled range slider block with live formatted value readout.
 * @param {{id: string, label: string, min: number, max: number, step: number,
 *   value: number, rangeClass: string, valClass: string,
 *   formatValue: (value: number) => string, formatAria: (value: number) => string,
 *   onInput: (value: number) => void}} options
 */
export function createLabeledSlider({
  id,
  label,
  min,
  max,
  step,
  value,
  rangeClass,
  valClass,
  formatValue,
  formatAria,
  onInput,
}) {
  const item = document.createElement('div');
  item.className = 'mech-slider-item';

  const head = document.createElement('div');
  head.className = 'mech-slider-head';

  const labelEl = document.createElement('label');
  labelEl.htmlFor = id;
  labelEl.textContent = label;

  const valEl = document.createElement('span');
  valEl.className = `mech-slider-val ${valClass}`;
  valEl.textContent = formatValue(value);

  head.append(labelEl, valEl);

  const range = document.createElement('input');
  range.type = 'range';
  range.id = id;
  range.className = rangeClass;
  range.min = String(min);
  range.max = String(max);
  range.step = String(step);
  range.value = String(value);
  range.setAttribute('aria-valuetext', formatAria(value));
  syncRangeVisual(range);

  range.addEventListener('input', () => {
    onInput(Number(range.value));
  });

  item.append(head, range);
  return { item, range, valEl };
}
