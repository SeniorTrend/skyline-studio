// @ts-check
// Editor renderer. The reusable scene owns its own cache and imports no editing tools.
import { createSceneRenderer } from './render/scene.js';
import { drawElevationRuler } from './render/environment.js';
import { drawBuildingOutlineOverlay } from './render/buildingOutline.js';
import {
  drawDualResizeBoxes,
  drawHighlightedZoneOverlay,
  drawHoverTag,
  drawSelectionOverlay,
  drawSmartGuides,
  drawTapeMeasureOverlay,
} from './render/overlays.js';

export { getTone } from './palettes.js';
export { getBuildingHandles, hitTestHandles } from './render/handles.js';

const scene = createSceneRenderer();
export const resetRendererCaches = scene.resetCaches;
export const getLastDrawCount = scene.getLastDrawCount;
export const getRendererCacheStats = scene.getCacheStats;

/** @param {CanvasRenderingContext2D} ctx @param {import('./types/render.js').EditorFrame} state */
export function renderSkyline(ctx, state) {
  const {
    camera,
    buildings,
    selectedBuildingKey,
    hoveredBuildingKey,
    highlightedZoneKey = null,
    isResizingWidth = false,
    smartGuides = null,
    measurement = null,
    pointerWorld,
    dpr = 1,
    backdrop = 'daylight',
    hoverCallouts = false,
  } = state;

  const metrics = scene.render(ctx, state);
  const H = camera.viewportHeight;
  const isDusk = backdrop === 'dusk';
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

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
