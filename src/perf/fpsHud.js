// @ts-check
import { classifyFpsHealth, createFpsTracker } from './frameTiming.js';

const HUD_STATES = Object.freeze({ OFF: 'OFF', RUNNING: 'RUNNING' });

const HEALTH_STROKE = Object.freeze({
  good: '#22c55e',
  warn: '#f59e0b',
  low: '#ef4444',
});

/** @param {{badgeEl?: HTMLElement | null, updateIntervalMs?: number}} [options] */
export function createFpsHudController({ badgeEl, updateIntervalMs = 250 } = {}) {
  const tracker = createFpsTracker({ maxHistory: 24 });
  /** @type {typeof HUD_STATES[keyof typeof HUD_STATES]} */
  let state = HUD_STATES.OFF;
  /** @type {number | null} */
  let frameRequest = null;
  let lastPaintMs = 0;

  /** @type {HTMLSpanElement | null} */
  let fpsEl = null;
  /** @type {HTMLCanvasElement | null} */
  let sparkCanvas = null;
  /** @type {CanvasRenderingContext2D | null} */
  let sparkCtx = null;
  /** @type {HTMLSpanElement | null} */
  let metaEl = null;

  function ensureDom() {
    if (!badgeEl || fpsEl) return;
    badgeEl.textContent = '';

    fpsEl = document.createElement('span');
    fpsEl.className = 'fps-main';
    fpsEl.textContent = '… FPS';

    sparkCanvas = document.createElement('canvas');
    sparkCanvas.className = 'fps-spark';
    sparkCanvas.width = 42;
    sparkCanvas.height = 14;
    sparkCanvas.setAttribute('aria-hidden', 'true');
    sparkCtx = sparkCanvas.getContext?.('2d') || null;

    metaEl = document.createElement('span');
    metaEl.className = 'fps-meta';

    badgeEl.append(fpsEl, sparkCanvas, metaEl);
  }

  /** @param {number[]} history @param {keyof typeof HEALTH_STROKE} health */
  function drawSparkline(history, health) {
    if (!sparkCtx || !sparkCanvas) return;
    const w = sparkCanvas.width;
    const h = sparkCanvas.height;
    sparkCtx.clearRect(0, 0, w, h);
    if (history.length < 2) return;

    const maxFps = Math.max(60, ...history);
    sparkCtx.strokeStyle = HEALTH_STROKE[health] || HEALTH_STROKE.good;
    sparkCtx.lineWidth = 1.25;
    sparkCtx.beginPath();
    const stepX = w / (history.length - 1);
    for (let i = 0; i < history.length; i++) {
      const x = i * stepX;
      const ratio = Math.max(0, Math.min(1, history[i] / maxFps));
      const y = h - 1.5 - ratio * (h - 3);
      if (i === 0) sparkCtx.moveTo(x, y);
      else sparkCtx.lineTo(x, y);
    }
    sparkCtx.stroke();
  }

  /** @param {number} nowMs */
  function renderBadge(nowMs) {
    if (!badgeEl) return;
    ensureDom();
    if (!fpsEl || !metaEl) return;
    const m = tracker.getMetrics(nowMs, { pushHistory: true });
    const health = classifyFpsHealth(m.fps);
    badgeEl.dataset.fpsHealth = health;
    fpsEl.textContent = `${m.fps} FPS`;

    const parts = [];
    if (m.onePercentLow > 0) parts.push(`1% ${m.onePercentLow}`);
    if (m.avgRenderMs > 0) parts.push(`${m.avgRenderMs.toFixed(1)}ms`);
    if (m.memoryMB !== null) parts.push(`${Math.round(m.memoryMB)}MB`);
    metaEl.textContent = parts.join(' · ');

    drawSparkline(m.history, health);
  }

  /** @param {number} nowMs */
  function tick(nowMs) {
    if (state === HUD_STATES.OFF) {
      frameRequest = null;
      return;
    }
    tracker.recordFrame(nowMs);
    if (nowMs - lastPaintMs >= updateIntervalMs) {
      lastPaintMs = nowMs;
      renderBadge(nowMs);
    }
    frameRequest = requestAnimationFrame(tick);
  }

  /** @param {boolean} next */
  function setEnabled(next) {
    const nextState = next ? HUD_STATES.RUNNING : HUD_STATES.OFF;
    if (state === nextState) return;
    state = nextState;

    if (state === HUD_STATES.OFF) {
      if (frameRequest !== null) {
        cancelAnimationFrame(frameRequest);
        frameRequest = null;
      }
      tracker.reset();
      if (badgeEl) badgeEl.hidden = true;
      return;
    }

    tracker.reset();
    lastPaintMs = 0;
    ensureDom();
    if (badgeEl) {
      badgeEl.hidden = false;
      badgeEl.dataset.fpsHealth = 'good';
      if (fpsEl) fpsEl.textContent = '… FPS';
      if (metaEl) metaEl.textContent = '';
      if (sparkCtx && sparkCanvas) sparkCtx.clearRect(0, 0, sparkCanvas.width, sparkCanvas.height);
    }
    frameRequest = requestAnimationFrame(tick);
  }

  /** @param {number} durationMs */
  function recordRenderMs(durationMs) {
    if (state === HUD_STATES.OFF) return;
    tracker.recordRenderDuration(durationMs);
  }

  function destroy() {
    setEnabled(false);
  }

  return {
    setEnabled,
    isEnabled: () => state === HUD_STATES.RUNNING,
    recordRenderMs,
    getMetrics: /** @param {number} nowMs */ (nowMs) => tracker.getMetrics(nowMs),
    destroy,
  };
}
