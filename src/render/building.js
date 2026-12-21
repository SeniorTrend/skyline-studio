// @ts-check
/** @typedef {import('../types/view.js').Camera} Camera */
/** @typedef {import('../types/domain.js').Building} Building */
/** @typedef {import('../types/render.js').BuildingPaintOptions} BuildingPaintOptions */
// Static building pass shared by the editor, read-only scenes and PNG export.
import { getTone, resolveHighContrastTone } from '../palettes.js';
import { getBulkheadRect } from '../buildingGeometry.js';
import { worldToScreen } from '../camera.js';
import { snapDevicePx, strokeSnappedRect } from './canvasPrimitives.js';
import { getMassingBoxes, getZoneBoxesForBuilding, hasSteppedMassing, drawMassing, strokeSteppedSilhouette } from './massing.js';
import { drawFacade } from './facade.js';
import { drawStructuralDividers } from './dividers.js';
import { drawRoofBulkhead } from './crown.js';

/**
 * @param {string} toneKey
 * @param {BuildingPaintOptions} flags
 */
function resolveBuildingTone(toneKey, flags) {
  if (!flags?.highContrast) return getTone(toneKey);
  return resolveHighContrastTone(toneKey, { isDusk: Boolean(flags.isDusk) });
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Building} building
 * @param {Camera} camera
 * @param {number} dpr
 * @param {number} hairline
 * @param {BuildingPaintOptions} flags
 */
export function drawBuilding(ctx, building, camera, dpr, hairline, flags) {
  const tone = resolveBuildingTone(building.tone, flags);
  const bl = worldToScreen(camera, building.x, 0);
  const tr = worldToScreen(camera, building.x + building.width, building.height);

  const left = snapDevicePx(bl.x, dpr);
  const right = snapDevicePx(tr.x, dpr);
  const bottom = snapDevicePx(bl.y, dpr);
  const top = snapDevicePx(tr.y, dpr);
  const widthPx = Math.max(2, right - left);
  const heightPx = Math.max(2, bottom - top);
  const stepped = hasSteppedMassing(building);
  const bulkhead = getBulkheadRect(building);
  // Project the envelopes once for every paint pass.
  const boxes = getZoneBoxesForBuilding(building, camera, dpr, bulkhead);
  const frame = {
    building, tone, camera, dpr, hairline, flags, bulkhead, stepped, boxes,
    left, right, top, bottom, widthPx, heightPx,
  };

  const massing = stepped ? getMassingBoxes(building, boxes) : boxes;
  drawMassing(ctx, massing === boxes ? frame : { ...frame, boxes: massing });
  drawFacade(ctx, frame);
  drawStructuralDividers(ctx, frame);
  drawRoofBulkhead(ctx, building, tone, camera, dpr, flags);

  // Crisp outer architectural silhouette border (exterior perimeter only — no compulsory interior zone dividers)
  ctx.save();
  ctx.strokeStyle = tone.stroke;
  ctx.lineWidth = 1;
  if (stepped) {
    strokeSteppedSilhouette(ctx, massing, dpr, {
      omitTopEdge: bulkhead.isIntegrated && bulkhead.integratedFloors > 0,
    });
  } else {
    strokeSnappedRect(ctx, left, top, widthPx, heightPx, dpr);
  }
  ctx.restore();
}
