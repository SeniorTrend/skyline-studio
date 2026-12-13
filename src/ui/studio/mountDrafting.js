// @ts-check
import { requiredInput } from '../controls.js';
/** @typedef {ReturnType<typeof import('../../drafting/draftingTools.js').computeMeasurement>} Measurement */
import { clamp } from '../../math.js';

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'scope' | 'canvas' | 'getRibbon' | 'announce' | 'requestRender'>} options
 */
export function mountDrafting({ scope, canvas, getRibbon, announce, requestRender }) {
  let measureMode = false;
  /** @type {Measurement | null} */
  let activeMeasurement = null;
  /** @type {import('../../types/render.js').ReferenceUnderlay & {objectUrl: string | null}} */
  const traceUnderlay = {
    visible: true,
    image: null,
    objectUrl: null,
    opacity: 0.35,
    heightMeters: 250,
    offsetX: 0,
    offsetY: 0,
    naturalWidth: 0,
    naturalHeight: 0,
    rev: 0,
  };

  /** @type {{img: HTMLImageElement, url: string} | null} */
  let pending = null;

  function cancelPreview() {
    if (!pending) return;
    pending.img.onload = null;
    pending.img.onerror = null;
    URL.revokeObjectURL(pending.url);
    pending = null;
  }
  function release() {
    cancelPreview();
    if (traceUnderlay.objectUrl) URL.revokeObjectURL(traceUnderlay.objectUrl);
    traceUnderlay.objectUrl = null;
    traceUnderlay.image = null;
    traceUnderlay.rev += 1;
  }
  scope.onDestroy(release);

  /** @param {boolean | null} [force] */
  function toggleMeasureMode(force = null) {
    measureMode = force !== null ? Boolean(force) : !measureMode;
    if (!measureMode) {
      activeMeasurement = null;
    }
    const vmBtn = document.getElementById('vm-toggle-measure');
    if (vmBtn) vmBtn.setAttribute('aria-pressed', String(measureMode));
    canvas.style.cursor = measureMode ? 'crosshair' : 'grab';
    requestRender();
    getRibbon()?.renderMeasure(measureMode);
    announce(
      measureMode
        ? 'Tape-Measure mode enabled. Drag on canvas to measure (hold Shift to snap angles).'
        : 'Tape-Measure mode disabled.'
    );
  }

  const tracePanelEl = document.getElementById('trace-underlay-panel');
  /** @param {boolean | null} [force] */
  function toggleTracePanel(force = null) {
    if (!tracePanelEl) return;
    const nextOpen = force !== null ? Boolean(force) : Boolean(tracePanelEl.hidden);
    tracePanelEl.hidden = !nextOpen;
    const vmBtn = document.getElementById('vm-toggle-trace');
    if (vmBtn) vmBtn.setAttribute('aria-pressed', String(nextOpen));
    getRibbon()?.renderTrace(nextOpen);
  }

  const inputTraceFile = requiredInput('input-trace-file');
  const inputTraceVisible = requiredInput('input-trace-visible');
  const inputTraceOpacity = requiredInput('input-trace-opacity');
  const traceOpacityValEl = document.getElementById('trace-opacity-val');
  const inputTraceHeight = requiredInput('input-trace-height');
  const inputTraceX = requiredInput('input-trace-x');
  const inputTraceY = requiredInput('input-trace-y');

  scope.listen(document.getElementById('btn-trace-close'), 'click', () => toggleTracePanel(false));
  scope.listen(document.getElementById('btn-trace-upload'), 'click', () => inputTraceFile?.click());
  scope.listen(inputTraceFile, 'change', () => {
    const file = inputTraceFile.files?.[0];
    inputTraceFile.value = '';
    if (!file) return;
    cancelPreview();
    const nextUrl = URL.createObjectURL(file);
    const img = new Image();
    pending = { img, url: nextUrl };
    img.onload = () => {
      pending = null;
      if (traceUnderlay.objectUrl) URL.revokeObjectURL(traceUnderlay.objectUrl);
      traceUnderlay.objectUrl = nextUrl;
      traceUnderlay.image = img;
      traceUnderlay.naturalWidth = img.naturalWidth || 100;
      traceUnderlay.naturalHeight = img.naturalHeight || 100;
      traceUnderlay.visible = true;
      traceUnderlay.rev += 1;
      if (inputTraceVisible) inputTraceVisible.checked = true;
      requestRender();
      announce(`Loaded reference underlay: ${file.name}`);
    };
    img.onerror = () => {
      pending = null;
      URL.revokeObjectURL(nextUrl);
      announce('Could not load reference image.');
    };
    img.src = nextUrl;
  });
  scope.listen(inputTraceVisible, 'change', () => {
    traceUnderlay.visible = inputTraceVisible.checked;
    traceUnderlay.rev += 1;
    requestRender();
  });
  scope.listen(inputTraceOpacity, 'input', () => {
    const pct = Number(inputTraceOpacity.value || 35);
    traceUnderlay.opacity = clamp(pct / 100, 0.1, 0.9);
    traceUnderlay.rev += 1;
    if (traceOpacityValEl) traceOpacityValEl.textContent = `${Math.round(pct)}%`;
    requestRender();
  });
  scope.listen(inputTraceHeight, 'input', () => {
    const val = Number(inputTraceHeight.value);
    if (Number.isFinite(val) && val >= 10) {
      traceUnderlay.heightMeters = clamp(val, 10, 1500);
      traceUnderlay.rev += 1;
      requestRender();
    }
  });
  scope.listen(inputTraceX, 'input', () => {
    const val = Number(inputTraceX.value);
    if (Number.isFinite(val)) {
      traceUnderlay.offsetX = clamp(val, -2000, 12000);
      traceUnderlay.rev += 1;
      requestRender();
    }
  });
  scope.listen(inputTraceY, 'input', () => {
    const val = Number(inputTraceY.value);
    if (Number.isFinite(val)) {
      traceUnderlay.offsetY = clamp(val, -500, 1000);
      traceUnderlay.rev += 1;
      requestRender();
    }
  });
  scope.listen(document.getElementById('btn-trace-clear'), 'click', () => {
    release();
    requestRender();
    announce('Cleared reference image underlay.');
  });

  function resetDocument() {
    cancelPreview();
    activeMeasurement = null;
  }

  function clearMeasurement() {
    if (activeMeasurement) {
      activeMeasurement = null;
      requestRender();
      announce('Cleared measurement.');
    } else if (measureMode) toggleMeasureMode(false);
    else return false;
    return true;
  }

  return { toggleMeasureMode, toggleTracePanel, traceUnderlay, resetDocument, clearMeasurement, isMeasureMode: () => measureMode, getMeasurement: () => activeMeasurement, setMeasurement: /** @param {Measurement | null} value */ value => { activeMeasurement = value; requestRender(); } };
}
