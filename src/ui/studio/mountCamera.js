// @ts-check
import { requiredElement, requiredInput } from '../controls.js';
import {
  clampCameraPan,
  createCamera,
  frameSkylineDefault,
  getVisibleWorldMetrics,
  setViewport,
  worldToScreen,
  zoomAtScreenPoint,
} from '../../camera.js';
import { syncRangeVisual } from '../rangeSlider.js';
import { clamp, roundTo } from '../../math.js';
import { CAMERA_LIMITS } from '../../constants.js';

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'scope' | 'canvas' | 'canvasViewport' | 'store' | 'initialSave'
 *   | 'getSelection' | 'getWindows' | 'drawFrame' | 'requestRender' | 'scheduleAutosave'>} options
 */
export function mountCamera({
  scope, canvas, canvasViewport, store, initialSave, getSelection, getWindows, drawFrame,
  requestRender, scheduleAutosave,
}) {
  const scaleReadout = requiredElement('scale-readout');
  const viewportReadout = requiredElement('viewport-readout');
  const scaleBarLine = requiredElement('scale-bar-line');
  const scaleBarLabel = requiredElement('scale-bar-label');
  const btnZoomOut = document.getElementById('btn-zoom-out');
  const btnZoomIn = document.getElementById('btn-zoom-in');
  const btnZoom1x = requiredElement('btn-zoom-1x');
  const btnZoom2x = requiredElement('btn-zoom-2x');
  const btnResetView = document.getElementById('btn-reset-view');
  const zoomSlider = requiredInput('zoom-slider');
  let camera = createCamera(1280, 720);
  let dpr = Math.min(window.devicePixelRatio || 1, 3);

  const getLeftInset = () => getWindows().getLeftInset();
  const getRightInset = () => getWindows().getRightInset();
  const getBottomInset = () => getWindows().getBottomInset();
  /** @param {import('../../types/document.js').Config['camera']} saved */
  function restore(saved) {
    if (!saved) return reframeDefault();
    camera = clampCameraPan({
      ...camera,
      zoom: clamp(saveCameraZoom(saved.zoom), CAMERA_LIMITS.MIN_ZOOM, CAMERA_LIMITS.MAX_ZOOM),
      offsetX: saved.offsetX,
      offsetY: saved.offsetY,
    });
    updateHudReadouts();
  }
  /** @param {import('../../types/domain.js').Building} building */
  function centerBuilding(building) {
    const safeLeft = CAMERA_LIMITS.RULER_WIDTH_PX + getLeftInset() + 24;
    const safeRight = camera.viewportWidth - getRightInset() - 24;
    const targetScreenX = (safeLeft + safeRight) / 2;
    camera = clampCameraPan(
      {
        ...camera,
        offsetX: building.x + building.width / 2 - targetScreenX / camera.zoom,
      },
      getBottomInset()
    );
    updateHudReadouts();
    requestRender();
    scheduleAutosave();
  }
  /** @param {string} key */
  function ensureVisible(key) {
    const b = store.getByKey(key);
    if (b) {
      const center = worldToScreen(camera, b.x + b.width / 2, b.height / 2);
      const safeLeft = CAMERA_LIMITS.RULER_WIDTH_PX + getLeftInset() + 30;
      const safeRight = camera.viewportWidth - getRightInset() - 40;
      if (center.x < safeLeft || center.x > safeRight) {
        const targetScreenX = (safeLeft + safeRight) / 2;
        camera = clampCameraPan({
          ...camera,
          offsetX: b.x + b.width / 2 - targetScreenX / camera.zoom,
        });
        updateHudReadouts();
      }
    }
  }
  function updateHudReadouts() {
    const metrics = getVisibleWorldMetrics(camera);
    const zoomStr = camera.zoom.toFixed(2);
    const scale = camera.zoom === 1 ? '1:1' : `${zoomStr}×`;
    scaleReadout.textContent = `${scale} · 1 m = ${zoomStr} px`;
    viewportReadout.textContent = `${Math.round(metrics.widthMeters)} × ${Math.round(metrics.heightMeters)} m`;

    zoomSlider.value = String(roundTo(camera.zoom, 2));
    zoomSlider.setAttribute('aria-valuetext', `${zoomStr} times, 1 meter equals ${zoomStr} pixels`);
    syncRangeVisual(zoomSlider);

    btnZoom1x.setAttribute('aria-pressed', String(Math.abs(camera.zoom - 1.0) < 0.01));
    btnZoom2x.setAttribute('aria-pressed', String(Math.abs(camera.zoom - 2.0) < 0.01));

    const barMeters = 100;
    const barPx = Math.round(barMeters * camera.zoom);
    scaleBarLine.style.inlineSize = `${barPx}px`;
    scaleBarLabel.textContent = `${barMeters} m (${barPx} px)`;
  }

  function reframeDefault() {
    camera = frameSkylineDefault(
      camera,
      store.getBounds(),
      getRightInset(),
      getBottomInset(),
      getLeftInset()
    );
    updateHudReadouts();
    requestRender();
  }
  function resizeCanvas(initialBoot = false) {
    const rect = canvasViewport.getBoundingClientRect();
    const cssW = Math.max(1, Math.floor(rect.width));
    const cssH = Math.max(1, Math.floor(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 3);

    const nextPixelW = Math.round(cssW * dpr);
    const nextPixelH = Math.round(cssH * dpr);
    const sizeChanged = canvas.width !== nextPixelW || canvas.height !== nextPixelH;

    if (sizeChanged) {
      canvas.width = nextPixelW;
      canvas.height = nextPixelH;
    }
    // Browser zoom can change the CSS viewport and DPR while keeping the bitmap size.
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    camera = setViewport(camera, cssW, cssH);
    getWindows().syncPanelLayout();

    if (initialBoot) {
      restore(initialSave.config?.camera);
      drawFrame();
    } else {
      updateHudReadouts();
      // Resize clears the backing store. Redraw before the browser can paint a blank frame.
      if (sizeChanged) drawFrame();
      else requestRender();
    }
  }
  /** @param {number} z */
  function saveCameraZoom(z) {
    return Number.isFinite(Number(z)) ? Number(z) : CAMERA_LIMITS.DEFAULT_ZOOM;
  }

  /** @param {number} targetZoom @param {number} [anchorX] @param {number} [anchorY] */
  function applyZoom(targetZoom, anchorX, anchorY) {
    const totalLeft = CAMERA_LIMITS.RULER_WIDTH_PX + getLeftInset();
    const usableRight = camera.viewportWidth - getRightInset();
    const bottomInset = getBottomInset();
    const key = getSelection();
    const selected = key ? store.getByKey(key) : null;

    let defaultAx = (totalLeft + usableRight) / 2;
    if (selected) {
      const selScreenX = worldToScreen(camera, selected.x + selected.width / 2, 0).x;
      if (selScreenX >= totalLeft && selScreenX <= usableRight) defaultAx = selScreenX;
    }
    const groundScreenY = worldToScreen(camera, 0, 0).y;
    const maxAnchorY = Math.max(120, camera.viewportHeight - bottomInset - 36);
    const defaultAy = clamp(groundScreenY, 100, maxAnchorY);

    camera = zoomAtScreenPoint(camera, targetZoom, anchorX ?? defaultAx, anchorY ?? defaultAy);
    updateHudReadouts();
    requestRender();
    scheduleAutosave();
  }

  scope.listen(btnZoomOut, 'click', () => applyZoom(roundTo(camera.zoom - 0.2, 2)));
  scope.listen(btnZoomIn, 'click', () => applyZoom(roundTo(camera.zoom + 0.2, 2)));
  scope.listen(btnZoom1x, 'click', () => applyZoom(1.0));
  scope.listen(btnZoom2x, 'click', () => applyZoom(2.0));
  scope.listen(btnResetView, 'click', () => reframeDefault());
  scope.listen(zoomSlider, 'input', () => applyZoom(Number(zoomSlider.value)));

  return { getCamera: () => camera, setCamera: /** @param {import('../../types/view.js').Camera} next */ next => { camera = next; }, getDpr: () => dpr, restore, centerBuilding, ensureVisible, resizeCanvas, updateHudReadouts, reframeDefault, applyZoom };
}
