// @ts-check
/** @import * as Editor from '../../types/editor.js' */
/** @import * as Domain from '../../types/domain.js' */
import { LIMITS } from '../../constants.js';
import { MECH_DEFAULTS } from '../../buildingSchema.js';
import { createLabeledSlider, syncRangeVisual } from '../rangeSlider.js';

/**
 * @param {Extract<Domain.Zone, { kind: 'mechanical' }>} zone
 * @param {Editor.ZoneFieldCallbacks} callbacks
 */
export function buildMechStylePanel(zone, callbacks) {
  const mechPanel = document.createElement('div');
  mechPanel.className = 'mech-style-panel';

  const styleRow = document.createElement('div');
  styleRow.className = 'mech-style-row';
  const styleKey = `zone-mech-style-${zone.key}`;
  const styleLabel = document.createElement('label');
  styleLabel.htmlFor = styleKey;
  styleLabel.textContent = 'Style';

  const styleSelect = document.createElement('select');
  styleSelect.id = styleKey;
  styleSelect.className = 'mech-style-select';
  for (const [val, text] of [
    ['barcode', 'Barcode (1 WTC / 30 HY)'],
    ['bar', 'Centered Bar (ICC / Lotte / CTF)'],
    ['louver', 'Full Louver Band'],
  ]) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = text;
    styleSelect.appendChild(opt);
  }
  styleSelect.value = zone.mechStyle || MECH_DEFAULTS.STYLE;
  styleSelect.addEventListener('change', () => {
    callbacks.onUpdateZone(zone.key, { mechStyle: /** @type {Domain.MechanicalAppearance['mechStyle']} */ (styleSelect.value) });
  });

  styleRow.append(styleLabel, styleSelect);
  mechPanel.appendChild(styleRow);

  if ((zone.mechStyle || MECH_DEFAULTS.STYLE) === 'barcode') {
    const sliders = document.createElement('div');
    sliders.className = 'mech-bar-sliders';

    const facadeWidth = createLabeledSlider({
      id: `zone-bc-fw-${zone.key}`,
      label: 'Facade Width',
      min: LIMITS.MIN_BARCODE_FACADE_W,
      max: LIMITS.MAX_BARCODE_FACADE_W,
      step: 0.5,
      value: zone.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH,
      rangeClass: 'mech-bc-fw-range',
      valClass: 'mech-bc-fw-val',
      formatValue: (v) => `${v.toFixed(1)} m`,
      formatAria: (v) => `${v.toFixed(1)} meters`,
      onInput: (v) => callbacks.onUpdateZone(zone.key, { barcodeFacadeWidth: v }),
    });

    const louverWidth = createLabeledSlider({
      id: `zone-bc-lw-${zone.key}`,
      label: 'Louver Width',
      min: LIMITS.MIN_BARCODE_LOUVER_W,
      max: LIMITS.MAX_BARCODE_LOUVER_W,
      step: 0.5,
      value: zone.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH,
      rangeClass: 'mech-bc-lw-range',
      valClass: 'mech-bc-lw-val',
      formatValue: (v) => `${v.toFixed(1)} m`,
      formatAria: (v) => `${v.toFixed(1)} meters`,
      onInput: (v) => callbacks.onUpdateZone(zone.key, { barcodeLouverWidth: v }),
    });

    const span = createLabeledSlider({
      id: `zone-bc-span-${zone.key}`,
      label: 'Span Length',
      min: Math.round(LIMITS.MIN_BARCODE_SPAN_RATIO * 100),
      max: Math.round(LIMITS.MAX_BARCODE_SPAN_RATIO * 100),
      step: 2,
      value: Math.round((zone.barcodeSpanRatio ?? MECH_DEFAULTS.BARCODE_SPAN_RATIO) * 100),
      rangeClass: 'mech-bc-span-range',
      valClass: 'mech-bc-span-val',
      formatValue: (v) => `${Math.round(v)}%`,
      formatAria: (v) => `${Math.round(v)} percent of zone width`,
      onInput: (v) => callbacks.onUpdateZone(zone.key, { barcodeSpanRatio: v / 100 }),
    });

    sliders.append(facadeWidth.item, louverWidth.item, span.item);
    mechPanel.appendChild(sliders);
  } else if (zone.mechStyle === 'bar') {
    const sliders = document.createElement('div');
    sliders.className = 'mech-bar-sliders';

    const barWidth = createLabeledSlider({
      id: `zone-bar-w-${zone.key}`,
      label: 'Bar Width',
      min: Math.round(LIMITS.MIN_BAR_WIDTH_RATIO * 100),
      max: Math.round(LIMITS.MAX_BAR_WIDTH_RATIO * 100),
      step: 2,
      value: Math.round((zone.barWidthRatio ?? MECH_DEFAULTS.BAR_WIDTH_RATIO) * 100),
      rangeClass: 'mech-bar-w-range',
      valClass: 'mech-bar-w-val',
      formatValue: (v) => `${Math.round(v)}%`,
      formatAria: (v) => `${Math.round(v)} percent of zone width`,
      onInput: (v) => callbacks.onUpdateZone(zone.key, { barWidthRatio: v / 100 }),
    });

    const barHeight = createLabeledSlider({
      id: `zone-bar-h-${zone.key}`,
      label: 'Bar Height',
      min: Math.round(LIMITS.MIN_BAR_HEIGHT_RATIO * 100),
      max: Math.round(LIMITS.MAX_BAR_HEIGHT_RATIO * 100),
      step: 5,
      value: Math.round((zone.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO) * 100),
      rangeClass: 'mech-bar-h-range',
      valClass: 'mech-bar-h-val',
      formatValue: (v) => `${Math.round(v)}%`,
      formatAria: (v) => `${Math.round(v)} percent of zone height`,
      onInput: (v) => callbacks.onUpdateZone(zone.key, { barHeightRatio: v / 100 }),
    });

    sliders.append(barWidth.item, barHeight.item);
    mechPanel.appendChild(sliders);
  }

  return mechPanel;
}

/**
 * @param {HTMLElement} card
 * @param {string} rangeSel
 * @param {string} valSel
 * @param {number} numericVal
 * @param {(value: number) => string} formatVal
 * @param {(value: number) => string} formatAria
 */
function syncSliderPair(card, rangeSel, valSel, numericVal, formatVal, formatAria) {
  const range = /** @type {HTMLInputElement | null} */ (card.querySelector(rangeSel));
  const val = card.querySelector(valSel);
  if (!range || !val) return;
  if (document.activeElement !== range) range.value = String(numericVal);
  range.setAttribute('aria-valuetext', formatAria(numericVal));
  syncRangeVisual(range);
  val.textContent = formatVal(numericVal);
}

/**
 * @param {HTMLElement} card
 * @param {Extract<Domain.ZoneGeometry, { kind: 'mechanical' }>} zoneGeometry
 */
export function syncMechanicalControls(card, zoneGeometry) {
  syncSliderPair(
    card,
    '.mech-bar-w-range',
    '.mech-bar-w-val',
    Math.round((zoneGeometry.barWidthRatio ?? MECH_DEFAULTS.BAR_WIDTH_RATIO) * 100),
    (v) => `${v}%`,
    (v) => `${v} percent of zone width`
  );
  syncSliderPair(
    card,
    '.mech-bar-h-range',
    '.mech-bar-h-val',
    Math.round((zoneGeometry.barHeightRatio ?? MECH_DEFAULTS.BAR_HEIGHT_RATIO) * 100),
    (v) => `${v}%`,
    (v) => `${v} percent of zone height`
  );
  syncSliderPair(
    card,
    '.mech-bc-fw-range',
    '.mech-bc-fw-val',
    zoneGeometry.barcodeFacadeWidth ?? MECH_DEFAULTS.BARCODE_FACADE_WIDTH,
    (v) => `${v.toFixed(1)} m`,
    (v) => `${v.toFixed(1)} meters`
  );
  syncSliderPair(
    card,
    '.mech-bc-lw-range',
    '.mech-bc-lw-val',
    zoneGeometry.barcodeLouverWidth ?? MECH_DEFAULTS.BARCODE_LOUVER_WIDTH,
    (v) => `${v.toFixed(1)} m`,
    (v) => `${v.toFixed(1)} meters`
  );
  syncSliderPair(
    card,
    '.mech-bc-span-range',
    '.mech-bc-span-val',
    Math.round((zoneGeometry.barcodeSpanRatio ?? MECH_DEFAULTS.BARCODE_SPAN_RATIO) * 100),
    (v) => `${v}%`,
    (v) => `${v} percent of zone width`
  );
}
