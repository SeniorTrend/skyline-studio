// @ts-check
/** @typedef {{layers?: number, perLayer?: number, createPerFrame?: number, cruiseFrames?: number,
 * layerCacheMode?: 'single' | 'per-layer', seed?: string, dpr?: number, canvas?: HTMLCanvasElement}} BenchOptions */
// Minimal headless multi-layer benchmark harness.
// Uses only buildingStore, camera, renderer, math, palettes, and fpsCounter — zero UI/storage.

import { createBuildingStore } from '../buildingStore.js';
import { createCamera, panByScreenDelta } from '../camera.js';
import { getRendererCacheStats, renderSkyline, resetRendererCaches } from '../renderer.js';
import { readJsHeapMemoryMB } from '../perf/fpsCounter.js';
import { createSeededRng, roundTo } from '../math.js';
import { DAYTIME_TONES } from '../palettes.js';

export const BENCH_PRESETS = Object.freeze({
  '5x100': Object.freeze({ layers: 5, perLayer: 100 }),
  '10x50': Object.freeze({ layers: 10, perLayer: 50 }),
});

/**
 * Deterministically builds the `index`-th building spec distributed round-robin across `layers`.
 * Keeps world X cleanly inside [0, 5200] so 500 buildings never pile up on LIMITS.MAX_X.
 */
/** @param {number} index */
export function buildNextBenchBuildingSpec(index, { layers = 5, perLayer = 100, rng = Math.random } = {}) {
  const layerIdx = index % layers;
  const slotInLayer = Math.floor(index / layers);
  const corridorWidth = 4800;
  const stepX = perLayer > 1 ? corridorWidth / perLayer : 60;
  const layerJitter = (layerIdx * 17) % 40;
  const x = roundTo(slotInLayer * stepX + layerJitter + rng() * 14, 1);
  const width = roundTo(24 + rng() * 38, 1);
  const height = roundTo(60 + rng() * 340, 1);
  const tone = DAYTIME_TONES[Math.floor(rng() * DAYTIME_TONES.length)].key;

  return {
    name: `Bench L${layerIdx}-${slotInLayer + 1}`,
    x,
    width,
    height,
    floorHeight: roundTo(3.5 + rng() * 0.9, 1),
    lobbyHeight: roundTo(6.5 + rng() * 3.0, 1),
    layer: `layer-${layerIdx}`,
    tone,
  };
}

/** @param {{frameDeltaMs: number, renderMs: number, heapMB: number | null}[]} samples */
export function summarizeBenchSamples(samples) {
  if (!Array.isArray(samples) || samples.length === 0) {
    return {
      frames: 0,
      avgFps: 0,
      onePercentLowFps: 0,
      avgFrameMs: 0,
      avgRenderMs: 0,
      p95RenderMs: 0,
      maxRenderMs: 0,
      startHeapMB: null,
      peakHeapMB: null,
      endHeapMB: null,
    };
  }

  let frameDeltaSum = 0;
  const frameDeltas = [];
  const renderTimes = [];
  const heaps = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (Number.isFinite(s.frameDeltaMs) && s.frameDeltaMs > 0) {
      frameDeltaSum += s.frameDeltaMs;
      frameDeltas.push(s.frameDeltaMs);
    }
    if (Number.isFinite(s.renderMs) && s.renderMs >= 0) {
      renderTimes.push(s.renderMs);
    }
    if (s.heapMB !== null && Number.isFinite(s.heapMB)) {
      heaps.push(s.heapMB);
    }
  }

  const avgFrameMs = frameDeltaSum / Math.max(1, frameDeltas.length);
  const avgFps = avgFrameMs > 0 ? 1000 / avgFrameMs : 0;

  frameDeltas.sort((a, b) => b - a);
  const tailCount = Math.max(1, Math.ceil(frameDeltas.length * 0.01));
  let tailSum = 0;
  for (let i = 0; i < tailCount; i++) tailSum += frameDeltas[i] || 0;
  const onePercentLowFps = tailSum > 0 ? 1000 / (tailSum / tailCount) : 0;

  renderTimes.sort((a, b) => a - b);
  const renderSum = renderTimes.reduce((acc, v) => acc + v, 0);
  const avgRenderMs = renderTimes.length > 0 ? renderSum / renderTimes.length : 0;
  const p95Idx = Math.min(renderTimes.length - 1, Math.floor(renderTimes.length * 0.95));
  const p95RenderMs = renderTimes.length > 0 ? renderTimes[p95Idx] : 0;
  const maxRenderMs = renderTimes.length > 0 ? renderTimes[renderTimes.length - 1] : 0;

  return {
    frames: samples.length,
    avgFps: Number(avgFps.toFixed(1)),
    onePercentLowFps: Number(onePercentLowFps.toFixed(1)),
    avgFrameMs: Number(avgFrameMs.toFixed(2)),
    avgRenderMs: Number(avgRenderMs.toFixed(2)),
    p95RenderMs: Number(p95RenderMs.toFixed(2)),
    maxRenderMs: Number(maxRenderMs.toFixed(2)),
    startHeapMB: heaps.length > 0 ? heaps[0] : null,
    peakHeapMB: heaps.length > 0 ? Math.max(...heaps) : null,
    endHeapMB: heaps.length > 0 ? heaps[heaps.length - 1] : null,
  };
}

/** @returns {Promise<number>} */
function nextAnimationFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

/**
 * Runs a single headless multi-layer benchmark scenario in the browser:
 *  - Phase 1: Incrementally create `layers * perLayer` buildings while panning camera.
 *  - Phase 2: Continue panning across the full skyline for `cruiseFrames`.
 */
/** @param {BenchOptions} [options] */
export async function runHeadlessBenchmark({
  canvas,
  layers = 5,
  perLayer = 100,
  layerCacheMode = 'single',
  createPerFrame = 2,
  cruiseFrames = 180,
  seed = 'skyline-080-bench',
  dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
} = {}) {
  if (!canvas) throw new Error('runHeadlessBenchmark requires a canvas element');

  const totalBuildings = layers * perLayer;
  const cssW = canvas.clientWidth || 1280;
  const cssH = canvas.clientHeight || 720;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  resetRendererCaches();

  const store = createBuildingStore([], { maxBuildings: totalBuildings });
  let camera = createCamera(cssW, cssH);
  const rng = createSeededRng(seed);

  const phase1Samples = [];
  const phase2Samples = [];
  let buildingsVersion = 0;
  let created = 0;
  let panDir = -1; // -1 pans viewport right (offsetX increases)
  const panSpeedPx = 18;
  const maxPanX = 3800;

  const benchStart = performance.now();
  let lastFrameTs = await nextAnimationFrame();

  // Phase 1: Create buildings incrementally while moving camera around
  while (created < totalBuildings) {
    const nowTs = await nextAnimationFrame();
    const frameDeltaMs = nowTs - lastFrameTs;
    lastFrameTs = nowTs;

    const batch = Math.min(createPerFrame, totalBuildings - created);
    for (let i = 0; i < batch; i++) {
      const spec = buildNextBenchBuildingSpec(created, { layers, perLayer, rng });
      store.add(spec, rng);
      created += 1;
      buildingsVersion += 1;
    }

    if (camera.offsetX >= maxPanX) panDir = 1;
    else if (camera.offsetX <= 0) panDir = -1;
    camera = panByScreenDelta(camera, panDir * panSpeedPx, 0);

    const t0 = performance.now();
    renderSkyline(ctx, {
      camera,
      buildings: store.getAll(),
      buildingsVersion,
      layerVersions: store.getLayerVersions(),
      layerCacheMode,
      dpr,
      backdrop: 'daylight',
    });
    const renderMs = performance.now() - t0;

    phase1Samples.push({
      frameDeltaMs,
      renderMs,
      heapMB: readJsHeapMemoryMB(),
    });
  }

  // Phase 2: Continue moving camera around with all 500 buildings active
  for (let f = 0; f < cruiseFrames; f++) {
    const nowTs = await nextAnimationFrame();
    const frameDeltaMs = nowTs - lastFrameTs;
    lastFrameTs = nowTs;

    if (camera.offsetX >= maxPanX) panDir = 1;
    else if (camera.offsetX <= 0) panDir = -1;
    camera = panByScreenDelta(camera, panDir * panSpeedPx, 0);

    const t0 = performance.now();
    renderSkyline(ctx, {
      camera,
      buildings: store.getAll(),
      buildingsVersion,
      layerVersions: store.getLayerVersions(),
      layerCacheMode,
      dpr,
      backdrop: 'daylight',
    });
    const renderMs = performance.now() - t0;

    phase2Samples.push({
      frameDeltaMs,
      renderMs,
      heapMB: readJsHeapMemoryMB(),
    });
  }

  const cacheStats = getRendererCacheStats();
  const totalElapsedMs = Number((performance.now() - benchStart).toFixed(1));

  return {
    scenario: `${layers}x${perLayer}`,
    layers,
    perLayer,
    buildingCount: store.getAll().length,
    layerCacheMode,
    viewport: { cssW, cssH, dpr },
    totalElapsedMs,
    cacheStats: {
      ...cacheStats,
      estimatedBitmapMB: Number((cacheStats.estimatedBitmapBytes / (1024 * 1024)).toFixed(2)),
    },
    phase1CreateAndPan: summarizeBenchSamples(phase1Samples),
    phase2PanCruise: summarizeBenchSamples(phase2Samples),
  };
}

/** @param {HTMLCanvasElement} canvas @param {BenchOptions} [options] */
export async function runBenchMatrix(canvas, options = {}) {
  /** @type {BenchOptions[]} */
  const runs = [
    { ...BENCH_PRESETS['5x100'], layerCacheMode: 'single' },
    { ...BENCH_PRESETS['5x100'], layerCacheMode: 'per-layer' },
    { ...BENCH_PRESETS['10x50'], layerCacheMode: 'single' },
    { ...BENCH_PRESETS['10x50'], layerCacheMode: 'per-layer' },
  ];
  const results = [];
  for (const run of runs) {
    const report = await runHeadlessBenchmark({ canvas, ...options, ...run });
    results.push(report);
    // Brief settle pause between scenarios
    await new Promise((r) => setTimeout(r, 150));
  }
  return results;
}
