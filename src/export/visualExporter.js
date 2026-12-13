// @ts-check
/** @import {Building} from '../types/domain.js' */
// Visual Export module:
// - Building-only Export: PNG and Vector SVG at 1:1 metric scale (1 user unit / pixel = 1 meter)
// - Skyline Map Export: PNG-only full skyline elevation at 1:1 metric scale

import {
  computeStructureMetrics,
  getBulkheadRect,
  getOrderedActiveLayers,
} from '../buildingGeometry.js';
import { getLayerOrder } from '../buildingSchema.js';
import { getVisibleWorldMetrics, worldToScreen } from '../camera.js';
import { drawBuilding } from '../render/building.js';
import { drawElevationGrid, drawGroundPlane, drawSkyBackdrop } from '../render/environment.js';

export { exportBuildingToSvg } from './buildingSvg.js';

/**
 * Renders a single isolated building at exact 1:1 metric scale onto a transparent PNG Blob.
 */
/** @param {Building} building @returns {Promise<Blob | null>} */
export function exportBuildingToPngBlob(
  building,
  { highContrast = false, isDusk = false, crispFloorLines = false, paddingM = 16 } = {}
) {
  if (!building || typeof document === 'undefined') return Promise.resolve(null);
  const struct = computeStructureMetrics(building);
  const bulkhead = getBulkheadRect(building);

  const minX = Math.min(struct.bulkLeft, bulkhead.baseLeft ?? bulkhead.x, bulkhead.topLeft ?? bulkhead.x);
  const maxX = Math.max(struct.bulkRight, bulkhead.baseRight ?? (bulkhead.x + bulkhead.width), bulkhead.topRight ?? (bulkhead.x + bulkhead.width));
  const maxY = Math.max(building.totalHeight, building.height, bulkhead.yTop || 0);

  const width = Math.min(16384, Math.max(16, Math.ceil(maxX - minX + paddingM * 2)));
  const height = Math.min(16384, Math.max(16, Math.ceil(maxY + paddingM * 2)));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  const cam = {
    zoom: 1,
    offsetX: minX - paddingM,
    offsetY: -paddingM,
    viewportWidth: width,
    viewportHeight: height,
  };

  drawBuilding(ctx, building, cam, 1, 1, {
    isBackground: getLayerOrder(building.layer) === 0,
    fastMode: false,
    viewportH: height,
    isDusk,
    crispFloorLines,
    highContrast,
  });

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

/**
 * Exports the full skyline map at exact 1:1 metric scale as PNG only.
 */
/** @param {Building[]} buildings @returns {Promise<{blob: Blob | null, width: number, height: number, clamped: boolean} | null>} */
export function exportSkylineMapToPngBlob(
  buildings,
  {
    backdrop = 'daylight',
    highContrast = false,
    crispFloorLines = false,
    paddingX = 40,
    paddingTop = 60,
    groundBand = 24,
  } = {}
) {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const visible = (Array.isArray(buildings) ? buildings : []).filter((b) => !b.hidden);
  let minX = 0;
  let maxX = 800;
  let maxH = 300;
  if (visible.length > 0) {
    minX = Math.min(...visible.map((b) => b.x));
    maxX = Math.max(...visible.map((b) => b.x + b.width));
    maxH = Math.max(...visible.map((b) => b.totalHeight));
  }

  const rawW = Math.ceil(maxX - minX + paddingX * 2);
  const rawH = Math.ceil(maxH + paddingTop + groundBand);
  const MAX_DIM = 16384;
  const width = Math.max(320, Math.min(MAX_DIM, rawW));
  const height = Math.max(240, Math.min(MAX_DIM, rawH));
  const clamped = rawW > MAX_DIM || rawH > MAX_DIM;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  const cam = {
    zoom: 1,
    offsetX: minX - paddingX,
    offsetY: -groundBand,
    viewportWidth: width,
    viewportHeight: height,
  };
  const isDusk = backdrop === 'dusk';
  const metrics = getVisibleWorldMetrics(cam);
  const groundY = worldToScreen(cam, 0, 0).y;

  drawSkyBackdrop(ctx, width, height, cam, groundY, isDusk);
  drawElevationGrid(ctx, width, height, cam, metrics, 1, isDusk);
  drawGroundPlane(ctx, width, height, cam, metrics, groundY, 1, isDusk);

  const orderedLayers = getOrderedActiveLayers(visible);
  for (const passLayer of orderedLayers) {
    const isBackground = getLayerOrder(passLayer) === 0;
    for (const b of visible) {
      if (b.layer !== passLayer) continue;
      drawBuilding(ctx, b, cam, 1, 1, {
        isBackground,
        fastMode: visible.length >= 35,
        viewportH: height,
        isDusk,
        crispFloorLines,
        highContrast,
      });
    }
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve({ blob, width, height, clamped }), 'image/png');
  });
}
