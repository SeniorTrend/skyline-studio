// @ts-check
import { createControllerScope } from '../controllerScope.js';
import { requiredButton, requiredElement } from '../controls.js';
import { setText } from '../keyedList.js';
import { bindPanelGesture } from './panelGesture.js';
import { fitDiagnostics, inspectSkyline } from '../../perf/diagnostics.js';

/** @typedef {NonNullable<import('../../types/studio.js').UiPreferences['diagnosticsPosition']>} Position */
/** @typedef {ReturnType<typeof import('../../perf/frameTiming.js').createFpsTracker>} Tracker */

/** @param {number} width @param {number} height @param {string} unit */
function dimensions(width, height, unit) {
  return Math.round(width) + ' × ' + Math.round(height) + ' ' + unit;
}

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'canvas' | 'store' | 'getCamera' | 'uiPrefs' | 'requestRender'> &
 *   {getLastDrawCount(): number, syncFpsHud(): void}} options
 */
export function mountDiagnostics({ canvas, store, getCamera, uiPrefs, getLastDrawCount, syncFpsHud, requestRender }) {
  const scope = createControllerScope();
  const stage = requiredElement('stage');
  const toggle = requiredButton('toggle-diagnostics');
  const panel = requiredElement('diagnostics-window');
  const handle = requiredElement('diagnostics-handle');
  const close = requiredButton('close-diagnostics');
  const list = requiredElement('diagnostics-readings');
  const viewport = requiredElement('canvas-viewport');

  /** @param {string} title */
  function heading(title) {
    const heading = document.createElement('h3');
    heading.textContent = title;
    list.append(heading);
  }
  /** @param {string} label @param {string} description */
  function reading(label, description) {
    const row = document.createElement('dl');
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    term.dataset.tipTitle = label;
    term.dataset.tipDesc = description;
    row.append(term, value);
    list.append(row);
    return /** @param {number | string} next */ next => setText(value, String(next));
  }
  heading('Skyline');
  const total = reading('Buildings', 'All buildings in this save, including hidden buildings.');
  const visible = reading('In view', 'Shown buildings with a zone or bulkhead intersecting the canvas.');
  const drawn = reading('Redrawn', 'Building paint calls in the last frame. A cached frame can reuse every building.');
  const zones = reading('Zones', 'All floor zones, including lobbies.');
  const floors = reading('Floors', 'All floors, including mechanical floors.');
  heading('Viewport');
  const browser = reading('Window', 'Browser viewport in CSS pixels.');
  const surface = reading('Canvas', 'Drawing area in CSS pixels.');
  const bitmap = reading('Bitmap', 'Canvas backing store in device pixels.');
  const world = reading('Visible world', 'Width and height of the canvas in metres.');
  const cameraZoom = reading('Camera zoom', 'CSS pixels per metre.');
  const scale = reading('Interface scale', 'Interface Scale in General Settings.');
  const ratio = reading('Pixel ratio', 'Device pixels per CSS pixel reported by the browser.');
  heading('Performance');
  const fps = reading('Frame rate', 'Browser animation frames per second over the last second.');
  const duration = reading('Average draw', 'Average CPU time per skyline draw over the last 30 draws.');

  /** @param {ReturnType<Tracker['getMetrics']>} metrics */
  function sample(metrics) {
    const camera = getCamera();
    const counts = inspectSkyline(store.getAll(), camera);
    total(counts.buildings);
    visible(counts.visible);
    drawn(getLastDrawCount());
    zones(counts.zones);
    floors(counts.floors);
    browser(dimensions(window.innerWidth, window.innerHeight, 'px'));
    surface(dimensions(camera.viewportWidth, camera.viewportHeight, 'px'));
    bitmap(dimensions(canvas.width, canvas.height, 'px'));
    world(dimensions(counts.world.widthMeters, counts.world.heightMeters, 'm'));
    cameraZoom(camera.zoom.toFixed(2) + '×');
    scale(uiPrefs.get().interfaceScale + '%');
    ratio(window.devicePixelRatio.toFixed(2) + '×');
    fps(metrics.sampleCount > 1 ? metrics.fps + ' FPS' : '…');
    duration(metrics.sampleCount ? metrics.avgRenderMs.toFixed(2) + ' ms' : '…');
  }

  /** @param {Position} point */
  function position(point) {
    const { x, y } = fitDiagnostics(point, panel.getBoundingClientRect(), stage.getBoundingClientRect());
    panel.style.left = x + 'px';
    panel.style.top = y + 'px';
  }

  function restorePosition() {
    if (panel.hidden) return;
    const saved = uiPrefs.get().diagnosticsPosition;
    position(saved ?? { x: viewport.offsetLeft + (viewport.clientWidth - panel.offsetWidth) / 2, y: 12 });
  }

  function remember() {
    uiPrefs.update({ diagnosticsPosition: { x: panel.offsetLeft, y: panel.offsetTop } });
  }

  const stopDrag = bindPanelGesture(scope, window, handle, {
    start(event) {
      if (panel.hidden) return;
      return { dx: panel.offsetLeft - event.clientX, dy: panel.offsetTop - event.clientY };
    },
    move(event, { dx, dy }) {
      position({ x: event.clientX + dx, y: event.clientY + dy });
    },
    end: remember,
  });
  const observer = new ResizeObserver(restorePosition);
  scope.onDestroy(() => observer.disconnect());

  /** @param {boolean} open */
  function setOpen(open) {
    if (open === !panel.hidden) return;
    stopDrag();
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-pressed', String(open));
    syncFpsHud();
    if (!open) {
      observer.disconnect();
      return;
    }
    restorePosition();
    observer.observe(stage);
    observer.observe(viewport);
    observer.observe(panel);
    handle.focus({ preventScroll: true });
    requestRender();
  }

  scope.listen(toggle, 'click', () => setOpen(Boolean(panel.hidden)));
  scope.listen(close, 'click', () => setOpen(false));
  scope.listen(panel, 'keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.target !== handle) return;
    const step = event.shiftKey ? 32 : 8;
    const point = { x: panel.offsetLeft, y: panel.offsetTop };
    switch (event.key) {
      case 'ArrowLeft': point.x -= step; break;
      case 'ArrowRight': point.x += step; break;
      case 'ArrowUp': point.y -= step; break;
      case 'ArrowDown': point.y += step; break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    position(point);
    remember();
  });
  return { getSample: () => panel.hidden ? null : sample, setOpen, restorePosition, destroy: scope.destroy };
}
