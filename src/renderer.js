// High-DPI Canvas 2D architectural elevation renderer orchestrator and facade.
// Delegates primitives, environment, building massing, handles, and overlays to src/render/*.

import { getTone } from './palettes.js';
import { getVisibleWorldMetrics, worldToScreen } from './camera.js';
import { getOrderedActiveLayers } from './buildingGeometry.js';
import { getLayerOrder } from './buildingSchema.js';
import { createLayerCachePool, createSceneCache } from './render/canvasPrimitives.js';
import { getBuildingHandles, hitTestHandles } from './render/handles.js';
import {
  drawElevationGrid,
  drawElevationRuler,
  drawGroundPlane,
  drawSkyBackdrop,
} from './render/environment.js';
import { drawBuilding, drawBuildingOutlineOverlay } from './render/buildingRenderer.js';
import { computeUnderlayWorldRect } from './drafting/draftingTools.js';
import {
  drawDualResizeBoxes,
  drawHighlightedZoneOverlay,
  drawHoverTag,
  drawSelectionOverlay,
  drawSmartGuides,
  drawTapeMeasureOverlay,
} from './render/overlays.js';

export { getTone, getBuildingHandles, hitTestHandles };

const BACKDROP_LAYER_KEY = '__backdrop__';
const defaultSceneCache = createSceneCache();
const defaultLayerCachePool = createLayerCachePool();
let lastCacheMode = 'single';

export function resetRendererCaches() {
  defaultSceneCache.clear();
  defaultLayerCachePool.clear();
}

export function getRendererCacheStats() {
  const stats =
    lastCacheMode === 'per-layer'
      ? defaultLayerCachePool.getStats()
      : defaultSceneCache.getStats();
  return {
    mode: lastCacheMode,
    canvasCount: stats.canvasCount,
    estimatedBitmapBytes: stats.estimatedBitmapBytes,
  };
}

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

function renderBackdrop(ctx, { camera, metrics, groundY, W, H, dpr, isDusk, referenceUnderlay }) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSkyBackdrop(ctx, W, H, camera, groundY, isDusk);
  drawReferenceUnderlay(ctx, referenceUnderlay, camera);
  drawElevationGrid(ctx, W, H, camera, metrics, dpr, isDusk);
  drawGroundPlane(ctx, W, H, camera, metrics, groundY, dpr, isDusk);
  ctx.restore();
}

function renderBuildingsPass(
  ctx,
  passLayer,
  { camera, buildings, metrics, H, zoom, dpr, isDusk, crispFloorLines, highContrast }
) {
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

function renderStaticScene(
  ctx,
  {
    camera,
    buildings,
    orderedLayers,
    metrics,
    groundY,
    W,
    H,
    zoom,
    dpr,
    isDusk,
    crispFloorLines,
    highContrast,
    referenceUnderlay,
  }
) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  drawSkyBackdrop(ctx, W, H, camera, groundY, isDusk);
  drawReferenceUnderlay(ctx, referenceUnderlay, camera);
  drawElevationGrid(ctx, W, H, camera, metrics, dpr, isDusk);
  drawGroundPlane(ctx, W, H, camera, metrics, groundY, dpr, isDusk);

  for (let li = 0; li < orderedLayers.length; li++) {
    renderBuildingsPass(ctx, orderedLayers[li], {
      camera,
      buildings,
      metrics,
      H,
      zoom,
      dpr,
      isDusk,
      crispFloorLines,
      highContrast,
    });
  }

  ctx.restore();
}

export function renderSkyline(ctx, state) {
  const {
    camera,
    buildings,
    buildingsVersion = 0,
    layerVersions = null,
    layerCacheMode = 'single',
    selectedBuildingKey,
    hoveredBuildingKey,
    highlightedZoneKey = null,
    isResizingWidth = false,
    smartGuides = null,
    measurement = null,
    referenceUnderlay = null,
    pointerWorld,
    dpr = 1,
    backdrop = 'daylight',
    crispFloorLines = false,
    hoverCallouts = false,
    highContrast = false,
  } = state;

  const activeMode = layerCacheMode === 'per-layer' ? 'per-layer' : 'single';
  if (activeMode !== lastCacheMode) {
    if (activeMode === 'per-layer') {
      defaultSceneCache.clear();
    } else {
      defaultLayerCachePool.clear();
    }
    lastCacheMode = activeMode;
  }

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

  if (activeMode === 'per-layer') {
    drawLayeredScene();
  } else {
    drawCachedScene();
  }

  // Dynamic overlay pass: hover highlight/tag, selected border/handles/callout, sticky ruler
  drawHover();
  drawSelection();

  if (smartGuides && smartGuides.length > 0) {
    drawSmartGuides(ctx, smartGuides, camera, dpr);
  }

  if (measurement) {
    drawTapeMeasureOverlay(ctx, measurement, camera, dpr, isDusk);
  }

  drawElevationRuler(ctx, H, camera, metrics, pointerWorld, dpr, isDusk);

  ctx.restore();

  function drawCachedLayers() {
    for (let li = 0; li < orderedLayers.length; li++) {
      const layerKey = orderedLayers[li];
      const lVer =
        layerVersions && layerVersions[layerKey] !== undefined
          ? layerVersions[layerKey]
          : buildingsVersion;
      const cacheKey = `${lVer}|${viewKey}`;
      const layerCtx = defaultLayerCachePool.getContext(layerKey, pixelW, pixelH);
      if (!layerCtx) continue;
      if (!defaultLayerCachePool.isHit(layerKey, cacheKey)) {
        defaultLayerCachePool.markKey(layerKey, cacheKey);
        layerCtx.save();
        layerCtx.setTransform(1, 0, 0, 1, 0, 0);
        layerCtx.clearRect(0, 0, pixelW, pixelH);
        layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderBuildingsPass(layerCtx, layerKey, {
          camera,
          buildings,
          metrics,
          H,
          zoom,
          dpr,
          isDusk,
          crispFloorLines,
          highContrast,
        });
        layerCtx.restore();
      }
      ctx.drawImage(defaultLayerCachePool.getCanvas(layerKey), 0, 0, W, H);
    }
  }

  function drawLayeredScene() {
    const backdropCtx = defaultLayerCachePool.getContext(BACKDROP_LAYER_KEY, pixelW, pixelH);
    if (backdropCtx) {
      const activeKeys = new Set([BACKDROP_LAYER_KEY, ...orderedLayers]);
      defaultLayerCachePool.pruneExcept(activeKeys);

      if (!defaultLayerCachePool.isHit(BACKDROP_LAYER_KEY, viewKey)) {
        defaultLayerCachePool.markKey(BACKDROP_LAYER_KEY, viewKey);
        renderBackdrop(backdropCtx, {
          camera,
          metrics,
          groundY,
          W,
          H,
          dpr,
          isDusk,
          referenceUnderlay,
        });
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(defaultLayerCachePool.getCanvas(BACKDROP_LAYER_KEY), 0, 0, W, H);

      drawCachedLayers();
    } else {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderStaticScene(ctx, {
        camera,
        buildings,
        orderedLayers,
        metrics,
        groundY,
        W,
        H,
        zoom,
        dpr,
        isDusk,
        crispFloorLines,
        highContrast,
        referenceUnderlay,
      });
    }
  }

  function drawCachedScene() {
    const sceneKey = `${buildingsVersion}|${viewKey}`;
    const cacheCtx = defaultSceneCache.getContext(pixelW, pixelH);

    if (cacheCtx) {
      if (!defaultSceneCache.isHit(sceneKey)) {
        defaultSceneCache.markKey(sceneKey);
        renderStaticScene(cacheCtx, {
          camera,
          buildings,
          orderedLayers,
          metrics,
          groundY,
          W,
          H,
          zoom,
          dpr,
          isDusk,
          crispFloorLines,
          highContrast,
          referenceUnderlay,
        });
      }
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(defaultSceneCache.getCanvas(), 0, 0, W, H);
    } else {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderStaticScene(ctx, {
        camera,
        buildings,
        orderedLayers,
        metrics,
        groundY,
        W,
        H,
        zoom,
        dpr,
        isDusk,
        crispFloorLines,
        highContrast,
        referenceUnderlay,
      });
    }
  }

  function drawHover() {
    if (hoveredBuildingKey && hoveredBuildingKey !== selectedBuildingKey) {
      const hovered = buildings.find((b) => b.key === hoveredBuildingKey);
      if (hovered) {
        drawBuildingOutlineOverlay(ctx, hovered, camera, dpr, isDusk ? '#60a5fa' : '#2563eb', 1.5);
        if (hoverCallouts) {
          drawSelectionOverlay(ctx, hovered, camera, dpr, { showHandles: false });
        } else {
          drawHoverTag(ctx, hovered, camera);
        }
      }
    }
  }

  function drawSelection() {
    if (selectedBuildingKey) {
      const selected = buildings.find((b) => b.key === selectedBuildingKey);
      if (selected) {
        drawBuildingOutlineOverlay(ctx, selected, camera, dpr, isDusk ? '#60a5fa' : '#1d4ed8', 2);
        if (highlightedZoneKey) {
          drawHighlightedZoneOverlay(ctx, selected, highlightedZoneKey, camera, dpr);
        }
        if (isResizingWidth) {
          drawDualResizeBoxes(ctx, selected, camera, dpr);
        }
        drawSelectionOverlay(ctx, selected, camera, dpr, { showHandles: true });
      }
    }
  }
}
