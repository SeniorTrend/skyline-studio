// @ts-check
/** @import * as Paint from '../types/render.js' */
import { getBulkheadRect } from '../buildingGeometry.js';
import { traceTrapezoidPath } from './massing.js';
import { worldToScreen } from '../camera.js';
import { snapDevicePx, snapHalfDevicePx, strokeSnappedRect } from './canvasPrimitives.js';

/**
 * @param {Paint.RoofBounds} bulkhead
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 */
export function getBulkheadScreenPoly(bulkhead, camera, dpr) {
  const baseLeftW = Number.isFinite(bulkhead.baseLeft) ? bulkhead.baseLeft : bulkhead.x;
  const baseRightW = Number.isFinite(bulkhead.baseRight) ? bulkhead.baseRight : bulkhead.x + bulkhead.width;
  const topLeftW = Number.isFinite(bulkhead.topLeft) ? bulkhead.topLeft : baseLeftW;
  const topRightW = Number.isFinite(bulkhead.topRight) ? bulkhead.topRight : baseRightW;
  const blPt = worldToScreen(camera, baseLeftW, bulkhead.yBottom);
  const brPt = worldToScreen(camera, baseRightW, bulkhead.yBottom);
  const tlPt = worldToScreen(camera, topLeftW, bulkhead.yTop);
  const trPt = worldToScreen(camera, topRightW, bulkhead.yTop);
  const baseLeft = snapDevicePx(blPt.x, dpr);
  const baseRight = snapDevicePx(brPt.x, dpr);
  const topLeft = snapDevicePx(tlPt.x, dpr);
  const topRight = snapDevicePx(trPt.x, dpr);
  const bottom = snapDevicePx(blPt.y, dpr);
  const top = snapDevicePx(trPt.y, dpr);
  const left = Math.min(baseLeft, topLeft);
  const right = Math.max(baseRight, topRight);
  return {
    baseLeft,
    baseRight,
    topLeft,
    topRight,
    left,
    right,
    bottom,
    top,
    w: Math.max(2, right - left),
    h: Math.max(2, bottom - top),
    isTapered:
      Boolean(bulkhead.isTriangle) ||
      Math.abs(topLeft - baseLeft) > 0.5 ||
      Math.abs(topRight - baseRight) > 0.5,
  };
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types/domain.js').Building} building
 * @param {Paint.Tone} tone
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 * @param {Paint.BuildingPaintOptions} flags
 */
export function drawRoofBulkhead(ctx, building, tone, camera, dpr, flags) {
  const bulkhead = getBulkheadRect(building);
  const poly = getBulkheadScreenPoly(bulkhead, camera, dpr);
  const { left, right, top, bottom, w, h } = poly;

  ctx.save();
  if (poly.isTapered) {
    traceTrapezoidPath(ctx, poly);
    ctx.clip();
  }

  if (bulkhead.isIntegrated) {
    if (flags.fastMode) {
      ctx.fillStyle = tone.fill;
      ctx.fillRect(left, top, w, h);
      ctx.fillStyle = tone.sideShade;
      ctx.fillRect(left + w * 0.74, top, w * 0.26, h);
    } else {
      const crownGrad = ctx.createLinearGradient(left, top, right, top);
      crownGrad.addColorStop(0, tone.fill);
      crownGrad.addColorStop(0.72, tone.fill);
      crownGrad.addColorStop(1, tone.sideShade);
      ctx.fillStyle = crownGrad;
      ctx.fillRect(left, top, w, h);
    }

    drawCrownLights();

    drawCrownFloorLines();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = tone.stroke;
    ctx.globalAlpha = flags.isBackground ? 0.65 : 1;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(poly.baseLeft, poly.bottom);
    ctx.lineTo(poly.topLeft, poly.top);
    if (Math.abs(poly.topRight - poly.topLeft) > 0.5) {
      ctx.lineTo(poly.topRight, poly.top);
    }
    ctx.lineTo(poly.baseRight, poly.bottom);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const bhGrad = ctx.createLinearGradient(left, top, right, top);
  bhGrad.addColorStop(0, tone.sideShade);
  bhGrad.addColorStop(0.68, tone.sideShade);
  bhGrad.addColorStop(1, tone.mechFill);
  ctx.fillStyle = building.bulkhead.parapet ? tone.fill : bhGrad;
  ctx.fillRect(left, top, w, h);

  if (!building.bulkhead.parapet) drawBulkheadVents();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = tone.stroke;
  ctx.globalAlpha = flags.isBackground ? 0.65 : 1;
  ctx.lineWidth = 1;
  if (poly.isTapered) {
    traceTrapezoidPath(ctx, poly);
    ctx.stroke();
  } else {
    strokeSnappedRect(ctx, left, top, w, h, dpr);
  }
  ctx.restore();

  function drawCrownLights() {
    // Draw individually lit absorbed floor fills & floor slab lines inside the integrated triangle
    for (const floor of building.floors) {
      if (!floor.inIntegratedCrown) continue;
      if (floor.lit && !floor.isMechanical) {
        const floorBotY = snapDevicePx(worldToScreen(camera, building.x, floor.yBottom).y, dpr);
        const floorTopY = snapDevicePx(worldToScreen(camera, building.x, floor.yTop).y, dpr);
        ctx.fillStyle = 'rgba(255, 234, 168, 0.62)';
        ctx.fillRect(left, floorTopY, w, Math.max(1, floorBotY - floorTopY));
      }
    }
  }

  function drawCrownFloorLines() {
    if (building.floors.length > 1) {
      ctx.save();
      ctx.strokeStyle = flags.crispFloorLines ? tone.stroke : tone.floorLine;
      ctx.globalAlpha = flags.crispFloorLines ? 0.62 : 1;
      ctx.lineWidth = flags.crispFloorLines ? Math.max(1, 1.1) : 1 / dpr;
      ctx.beginPath();
      for (const floor of building.floors) {
        if (!floor.inIntegratedCrown) continue;
        const screenY = snapHalfDevicePx(worldToScreen(camera, building.x, floor.yTop).y, dpr);
        const floorLeft = snapDevicePx(worldToScreen(camera, floor.topLeft ?? floor.xLeft, 0).x, dpr);
        const floorRight = snapDevicePx(worldToScreen(camera, floor.topRight ?? floor.xRight, 0).x, dpr);
        if (floorRight > floorLeft) {
          ctx.moveTo(floorLeft, screenY);
          ctx.lineTo(floorRight, screenY);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBulkheadVents() {
    if (w >= 12 && h >= 5 && !bulkhead.isTriangle) {
      const padX = Math.max(2, w * 0.16);
      const padY = Math.max(1.5, h * 0.28);
      const ventTop = top + padY;
      const ventBottom = bottom - padY;
      const ventLeft = left + padX;
      const ventRight = right - padX;

      if (ventRight - ventLeft >= 4 && ventBottom - ventTop >= 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(42, 56, 72, 0.32)';
        ctx.lineWidth = 1 / dpr;
        const lines = Math.min(4, Math.max(1, Math.floor((ventBottom - ventTop) / 2.2)));
        ctx.beginPath();
        for (let i = 0; i < lines; i++) {
          const t = lines === 1 ? 0.5 : i / (lines - 1);
          const ly = snapHalfDevicePx(ventTop + t * (ventBottom - ventTop), dpr);
          ctx.moveTo(ventLeft, ly);
          ctx.lineTo(ventRight, ly);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}
