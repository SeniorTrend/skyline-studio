// @ts-check
/** @typedef {import('../types/render.js').SceneState} SceneState */
/** @typedef {import('../types/render.js').SceneOptions} SceneOptions */
/** @typedef {import('../types/render.js').ReferenceUnderlay} ReferenceUnderlay */
/** @typedef {import('../types/view.js').Camera} Camera */
/** @typedef {ReturnType<typeof describeFrame>} Frame */
/** @typedef {ReturnType<typeof createSceneCache>} SceneCache */
/** @typedef {ReturnType<typeof createLayerCachePool>} CachePool */
// Static, read-only scene pass. Each consumer owns its caches and supplies a drawing context.
import { getVisibleWorldMetrics, worldToScreen } from '../camera.js';
import { getOrderedActiveLayers } from '../buildingGeometry.js';
import { getLayerOrder } from '../buildingSchema.js';
import { createLayerCachePool, createSceneCache } from './canvasPrimitives.js';
import { drawElevationGrid, drawGroundPlane, drawSkyBackdrop } from './environment.js';
import { drawBuilding } from './building.js';
import { computeUnderlayWorldRect } from '../drafting/draftingTools.js';

const BACKDROP_LAYER_KEY = '__backdrop__';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReferenceUnderlay | null} underlay
 * @param {Camera} camera
 */
function drawReferenceUnderlay(ctx, underlay, camera) {
  if (!underlay || !underlay.visible || !underlay.image) return;
  const rect = computeUnderlayWorldRect(underlay);
  const bl = worldToScreen(camera, rect.x, rect.yBottom);
  const tr = worldToScreen(camera, rect.x + rect.width, rect.yBottom + rect.height);
  const w = tr.x - bl.x;
  const h = bl.y - tr.y;
  if (w <= 1 || h <= 1) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(0.95, Number(underlay.opacity ?? 0.35)));
  ctx.drawImage(underlay.image, bl.x, tr.y, w, h);
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Frame} frame
 */
function renderBackdrop(ctx, { camera, metrics, groundY, W, H, dpr, isDusk, referenceUnderlay }) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSkyBackdrop(ctx, W, H, camera, groundY, isDusk);
  drawReferenceUnderlay(ctx, referenceUnderlay, camera);
  drawElevationGrid(ctx, W, H, camera, metrics, dpr, isDusk);
  drawGroundPlane(ctx, W, H, camera, metrics, groundY, dpr, isDusk);
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} passLayer
 * @param {Frame} frame
 */
function renderBuildingsPass(
  ctx,
  passLayer,
  frame
) {
  const { camera, buildings, metrics, H, zoom, dpr, isDusk, crispFloorLines, highContrast } = frame;
  const hairline = Math.max(1 / dpr, zoom >= 1.6 ? 0.85 : 1 / dpr);
  const fastMode = buildings.length >= 35;
  const isBackground = getLayerOrder(passLayer) === 0;

  for (let i = 0; i < buildings.length; i++) {
    const building = buildings[i];
    if (building.hidden || building.layer !== passLayer) continue;
    if (
      building.x + building.width < metrics.minWorldX - 40 ||
      building.x > metrics.maxWorldX + 40
    ) {
      continue;
    }
    frame.drawn += 1;
    drawBuilding(ctx, building, camera, dpr, hairline, {
      isBackground,
      fastMode,
      viewportH: H,
      isDusk,
      crispFloorLines,
      highContrast,
    });
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Frame} frame
 */
function paintScene(ctx, frame) {
  renderBackdrop(ctx, frame);
  for (const layer of frame.orderedLayers) renderBuildingsPass(ctx, layer, frame);
}

/**
 * @param {SceneState} state
 */
function describeFrame(state) {
  const {
    camera,
    buildings,
    buildingsVersion,
    layerVersions = null,
    layerCacheMode = 'single',
    referenceUnderlay = null,
    dpr = 1,
    backdrop = 'daylight',
    crispFloorLines = false,
    highContrast = false,
  } = state;

  const isDusk = backdrop === 'dusk';
  const { viewportWidth: W, viewportHeight: H, zoom } = camera;
  const metrics = getVisibleWorldMetrics(camera);
  const groundY = worldToScreen(camera, 0, 0).y;
  const pixelW = Math.max(1, Math.round(W * dpr));
  const pixelH = Math.max(1, Math.round(H * dpr));
  const orderedLayers = getOrderedActiveLayers(buildings);

  const underlayKey =
    referenceUnderlay && referenceUnderlay.visible && referenceUnderlay.image
      ? `${referenceUnderlay.rev}|${referenceUnderlay.opacity}|${referenceUnderlay.heightMeters}|${referenceUnderlay.offsetX}|${referenceUnderlay.offsetY}`
      : '0';
  const viewKey = `${backdrop}|${crispFloorLines ? 1 : 0}|${highContrast ? 1 : 0}|${underlayKey}|${camera.zoom.toFixed(4)}|${camera.offsetX.toFixed(2)}|${camera.offsetY.toFixed(2)}|${pixelW}x${pixelH}|${dpr}`;

  return {
    drawn: 0, camera, buildings, buildingsVersion, layerVersions, layerCacheMode,
    referenceUnderlay, dpr, isDusk, crispFloorLines, highContrast,
    W, H, zoom, metrics, groundY, pixelW, pixelH, orderedLayers, viewKey,
  };
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {SceneCache} cache
 * @param {Frame} frame
 */
function drawCachedScene(ctx, cache, frame) {
  const { buildingsVersion, viewKey, pixelW, pixelH, W, H, dpr } = frame;
  const buffer = cache.getContext(pixelW, pixelH);
  const surface = cache.getCanvas();
  if (!buffer || !surface) {
    paintScene(ctx, frame);
    return;
  }

  const sceneKey = `${buildingsVersion}|${viewKey}`;
  if (!cache.isHit(sceneKey)) {
    buffer.save();
    buffer.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintScene(buffer, frame);
    buffer.restore();
    cache.markKey(sceneKey);
  }
  ctx.drawImage(surface, 0, 0, W, H);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {CachePool} pool
 * @param {Frame} frame
 */
function drawLayeredScene(ctx, pool, frame) {
  const { pixelW, pixelH, viewKey, orderedLayers, W, H, dpr } = frame;
  const backdrop = pool.getContext(BACKDROP_LAYER_KEY, pixelW, pixelH);
  const sky = pool.getCanvas(BACKDROP_LAYER_KEY);
  if (!backdrop || !sky) {
    paintScene(ctx, frame);
    return;
  }

  pool.pruneExcept(new Set([BACKDROP_LAYER_KEY, ...orderedLayers]));
  if (!pool.isHit(BACKDROP_LAYER_KEY, viewKey)) {
    renderBackdrop(backdrop, frame);
    pool.markKey(BACKDROP_LAYER_KEY, viewKey);
  }
  ctx.drawImage(sky, 0, 0, W, H);

  for (const layer of orderedLayers) {
    const version = frame.layerVersions?.[layer] ?? frame.buildingsVersion;
    const key = `${version}|${viewKey}`;
    const buffer = pool.getContext(layer, pixelW, pixelH);
    const layerCanvas = pool.getCanvas(layer);
    if (!buffer || !layerCanvas) {
      renderBuildingsPass(ctx, layer, frame);
      continue;
    }
    if (!pool.isHit(layer, key)) {
      buffer.save();
      buffer.setTransform(1, 0, 0, 1, 0, 0);
      buffer.clearRect(0, 0, pixelW, pixelH);
      buffer.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderBuildingsPass(buffer, layer, frame);
      buffer.restore();
      pool.markKey(layer, key);
    }
    ctx.drawImage(layerCanvas, 0, 0, W, H);
  }
}

/**
 * Supply buildingsVersion to cache repeated draws, incrementing it on each mutation.
 * A caller without a revision counter draws directly and never sees stale buildings.
 * Call resetCaches when replacing the document or releasing the view.
 * @param {SceneOptions} [options]
 */
export function createSceneRenderer(options = {}) {
  const cache = createSceneCache(options);
  const pool = createLayerCachePool(options);
  let mode = 'single';
  let lastDrawCount = 0;

  function resetCaches() {
    lastDrawCount = 0;
    cache.clear();
    pool.clear();
  }

  function getCacheStats() {
    const stats = mode === 'per-layer' ? pool.getStats() : cache.getStats();
    return { mode, ...stats };
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {SceneState} state
   */
  function render(ctx, state) {
    const frame = describeFrame(state);
    const nextMode = frame.layerCacheMode === 'per-layer' ? 'per-layer' : 'single';
    if (mode !== nextMode) {
      resetCaches();
      mode = nextMode;
    }

    ctx.save();
    ctx.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0);
    if (frame.buildingsVersion === undefined) {
      paintScene(ctx, frame);
    } else if (mode === 'per-layer') {
      drawLayeredScene(ctx, pool, frame);
    } else {
      drawCachedScene(ctx, cache, frame);
    }
    ctx.restore();
    lastDrawCount = frame.drawn;
    return frame.metrics;
  }

  return { render, resetCaches, getCacheStats, getLastDrawCount: () => lastDrawCount };
}
