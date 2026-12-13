// @ts-check
// Lightweight rolling-window FPS, 1% low, render-time, sparkline history, and memory tracker.

/** @param {Performance | { memory?: { usedJSHeapSize: number } } | null} [perfObj] */
export function readJsHeapMemoryMB(perfObj = typeof performance !== 'undefined' ? performance : null) {
  const mem = perfObj && 'memory' in perfObj ? perfObj.memory : null;
  if (!mem || !Number.isFinite(mem.usedJSHeapSize)) return null;
  return Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(1));
}

export function createFpsTracker({
  windowMs = 1000,
  maxRenderSamples = 30,
  maxHistory = 28,
} = {}) {
  /** @type {number[]} */
  const frameTimestamps = [];
  /** @type {number[]} */
  const frameDeltas = [];
  /** @type {number[]} */
  const renderDurations = [];
  /** @type {number[]} */
  const fpsHistory = [];

  /** @param {number} nowMs */
  function pruneFrames(nowMs) {
    const cutoff = nowMs - windowMs;
    while (frameTimestamps.length > 0 && frameTimestamps[0] < cutoff) {
      frameTimestamps.shift();
      if (frameDeltas.length > 0 && frameDeltas.length >= frameTimestamps.length) {
        frameDeltas.shift();
      }
    }
  }

  /** @param {number} timestampMs */
  function recordFrame(timestampMs) {
    if (!Number.isFinite(timestampMs)) return;
    if (frameTimestamps.length > 0) {
      const dt = timestampMs - frameTimestamps[frameTimestamps.length - 1];
      if (dt > 0) frameDeltas.push(dt);
    }
    frameTimestamps.push(timestampMs);
    pruneFrames(timestampMs);
  }

  /** @param {number} durationMs */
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

  /** @param {number | null} [nowMs] */
  function getMetrics(nowMs = null, { pushHistory = false } = {}) {
    const refNow = nowMs !== null && Number.isFinite(nowMs) ? nowMs : (frameTimestamps.at(-1) ?? 0);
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

/** @param {number} fps */
export function classifyFpsHealth(fps) {
  if (fps >= 50) return 'good';
  if (fps >= 30) return 'warn';
  return 'low';
}
