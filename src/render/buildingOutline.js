// @ts-check
import { getBulkheadRect } from '../buildingGeometry.js';
import { getBulkheadScreenPoly } from './crown.js';
import { getMassingBoxes, getZoneBoxesForBuilding, hasSteppedMassing, strokeSteppedSilhouette, traceTrapezoidPath } from './massing.js';
import { worldToScreen } from '../camera.js';
import { snapDevicePx, snapHalfDevicePx, strokeSnappedRect } from './canvasPrimitives.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types/domain.js').Building} building
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 * @param {string} color
 * @param {number} lineWidth
 */
export function drawBuildingOutlineOverlay(ctx, building, camera, dpr, color, lineWidth) {
  const bl = worldToScreen(camera, building.x, 0);
  const tr = worldToScreen(camera, building.x + building.width, building.height);
  const left = snapDevicePx(bl.x, dpr);
  const right = snapDevicePx(tr.x, dpr);
  const bottom = snapDevicePx(bl.y, dpr);
  const top = snapDevicePx(tr.y, dpr);
  const stepped = hasSteppedMassing(building);
  const bulkhead = getBulkheadRect(building);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  if (stepped) {
    const boxes = getZoneBoxesForBuilding(building, camera, dpr, bulkhead);
    strokeSteppedSilhouette(ctx, getMassingBoxes(building, boxes), dpr, {
      omitTopEdge: bulkhead.isIntegrated && bulkhead.integratedFloors > 0,
    });
    // Subtle dashed site-boundary bracket along ground datum showing full Site Width
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    const yTick = snapHalfDevicePx(bottom + 5, dpr);
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    ctx.lineTo(left, yTick);
    ctx.lineTo(right, yTick);
    ctx.lineTo(right, bottom);
    ctx.stroke();
    ctx.restore();
  } else {
    strokeSnappedRect(ctx, left, top, right - left, bottom - top, dpr);
  }

  const bhPoly = getBulkheadScreenPoly(bulkhead, camera, dpr);
  ctx.lineWidth = Math.max(1.35, lineWidth - 0.25);
  if (bulkhead.isIntegrated) {
    ctx.beginPath();
    ctx.moveTo(bhPoly.baseLeft, bhPoly.bottom);
    ctx.lineTo(bhPoly.topLeft, bhPoly.top);
    ctx.lineTo(bhPoly.baseRight, bhPoly.bottom);
    ctx.stroke();
  } else if (bhPoly.isTapered) {
    traceTrapezoidPath(ctx, bhPoly);
    ctx.stroke();
  } else {
    strokeSnappedRect(ctx, bhPoly.left, bhPoly.top, bhPoly.w, bhPoly.h, dpr);
  }
  ctx.restore();
}
