// Lightweight rolling-window FPS, 1% low, render-time, sparkline history, and memory tracker.
// Runs zero rAF ticks and zero allocations when disabled.

export function readJsHeapMemoryMB(perfObj = typeof performance !== 'undefined' ? performance : null) {
  const mem = perfObj?.memory;
  if (!mem || !Number.isFinite(mem.usedJSHeapSize)) return null;
  return Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(1));
}

export function createFpsTracker({
  windowMs = 1000,
  maxRenderSamples = 30,
  maxHistory = 28,
} = {}) {
  const frameTimestamps = [];
  const frameDeltas = [];
  const renderDurations = [];
  const fpsHistory = [];

  function pruneFrames(nowMs) {
    const cutoff = nowMs - windowMs;
    while (frameTimestamps.length > 0 && frameTimestamps[0] < cutoff) {
      frameTimestamps.shift();
      if (frameDeltas.length > 0 && frameDeltas.length >= frameTimestamps.length) {
        frameDeltas.shift();
      }
    }
  }

  function recordFrame(timestampMs) {
    if (!Number.isFinite(timestampMs)) return;
    if (frameTimestamps.length > 0) {
      const dt = timestampMs - frameTimestamps[frameTimestamps.length - 1];
      if (dt > 0) frameDeltas.push(dt);
    }
    frameTimestamps.push(timestampMs);
    pruneFrames(timestampMs);
  }

  function recordRenderDuration(durationMs) {
    if (!Number.isFinite(durationMs) || durationMs < 0) return;
    renderDurations.push(durationMs);
    if (renderDurations.length > maxRenderSamples) {
      renderDurations.shift();
    }
  }

  function computeOnePercentLow() {
    if (frameDeltas.length === 0) return 0;
    const sorted = [...frameDeltas].sort((a, b) => b - a); // slowest frames first
    const tailCount = Math.max(1, Math.ceil(sorted.length * 0.01));
    let sum = 0;
    for (let i = 0; i < tailCount; i++) sum += sorted[i];
    const avgWorstDt = sum / tailCount;
    return avgWorstDt > 0 ? Math.round(1000 / avgWorstDt) : 0;
  }

  function getMetrics(nowMs = null, { pushHistory = false } = {}) {
    const refNow =
      Number.isFinite(nowMs)
        ? nowMs
        : frameTimestamps.length > 0
          ? frameTimestamps[frameTimestamps.length - 1]
          : 0;
    if (frameTimestamps.length > 0) pruneFrames(refNow);

    const count = frameTimestamps.length;
    let fps = 0;
    let avgFrameMs = 0;

    if (count >= 2) {
      const spanMs = frameTimestamps[count - 1] - frameTimestamps[0];
      if (spanMs > 0) {
        fps = ((count - 1) * 1000) / spanMs;
        avgFrameMs = spanMs / (count - 1);
      }
    }

    const roundedFps = Math.round(fps);
    const onePercentLow = computeOnePercentLow();

    if (pushHistory && count >= 2) {
      fpsHistory.push(roundedFps);
      if (fpsHistory.length > maxHistory) fpsHistory.shift();
    }

    let avgRenderMs = 0;
    if (renderDurations.length > 0) {
      let sum = 0;
      for (let i = 0; i < renderDurations.length; i++) sum += renderDurations[i];
      avgRenderMs = sum / renderDurations.length;
    }

    return {
      fps: roundedFps,
      onePercentLow,
      avgFrameMs: Number(avgFrameMs.toFixed(1)),
      avgRenderMs: Number(avgRenderMs.toFixed(2)),
      memoryMB: readJsHeapMemoryMB(),
      history: fpsHistory,
      sampleCount: count,
    };
  }

  function reset() {
    frameTimestamps.length = 0;
    frameDeltas.length = 0;
    renderDurations.length = 0;
    fpsHistory.length = 0;
  }

  return {
    recordFrame,
    recordRenderDuration,
    getMetrics,
    reset,
  };
}

export function classifyFpsHealth(fps) {
  if (fps >= 50) return 'good';
  if (fps >= 30) return 'warn';
  return 'low';
}

const HEALTH_STROKE = Object.freeze({
  good: '#22c55e',
  warn: '#f59e0b',
  low: '#ef4444',
});

export function createFpsHudController({ badgeEl, updateIntervalMs = 250 } = {}) {
  const tracker = createFpsTracker({ maxHistory: 24 });
  let enabled = false;
  let rafId = null;
  let lastPaintMs = 0;

  let fpsEl = null;
  let sparkCanvas = null;
  let sparkCtx = null;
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

  function renderBadge(nowMs) {
    if (!badgeEl) return;
    ensureDom();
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

  function tick(nowMs) {
    if (!enabled) {
      rafId = null;
      return;
    }
    tracker.recordFrame(nowMs);
    if (nowMs - lastPaintMs >= updateIntervalMs) {
      lastPaintMs = nowMs;
      renderBadge(nowMs);
    }
    rafId = requestAnimationFrame(tick);
  }

  function setEnabled(next) {
    const flag = Boolean(next);
    if (flag === enabled) return;
    enabled = flag;

    if (!enabled) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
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
    rafId = requestAnimationFrame(tick);
  }

  function recordRenderMs(durationMs) {
    if (!enabled) return;
    tracker.recordRenderDuration(durationMs);
  }

  function destroy() {
    setEnabled(false);
  }

  return {
    setEnabled,
    isEnabled: () => enabled,
    recordRenderMs,
    getMetrics: (nowMs) => tracker.getMetrics(nowMs),
    destroy,
  };
}
