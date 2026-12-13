// @ts-check
/** @import * as Paint from '../types/render.js' */
import { getZoneSpanAtY } from '../buildingGeometry.js';
import { computeSteppedSilhouetteSegments } from '../geometry/silhouette.js';
import { worldToScreen } from '../camera.js';
import { snapDevicePx, snapHalfDevicePx } from './canvasPrimitives.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Paint.ScreenProfile & Pick<Paint.ScreenBounds, "top" | "bottom">} poly
 */
export function traceTrapezoidPath(ctx, poly) {
  ctx.beginPath();
  ctx.moveTo(poly.baseLeft, poly.bottom);
  ctx.lineTo(poly.baseRight, poly.bottom);
  ctx.lineTo(poly.topRight, poly.top);
  ctx.lineTo(poly.topLeft, poly.top);
  ctx.closePath();
}

/**
 * @param {import('../types/domain.js').ZoneGeometry} zoneGeometry
 * @param {import('../types/domain.js').Building} building
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 * @param {number | null} [clipTopY]
 */
function getZoneScreenPoly(zoneGeometry, building, camera, dpr, clipTopY = null) {
  const fallbackLeft = Number.isFinite(zoneGeometry?.xLeft) ? zoneGeometry.xLeft : building.x;
  const fallbackRight = Number.isFinite(zoneGeometry?.xRight) ? zoneGeometry.xRight : building.x + building.width;
  const baseLeftWorld = Number.isFinite(zoneGeometry?.baseLeft) ? zoneGeometry.baseLeft : fallbackLeft;
  const baseRightWorld = Number.isFinite(zoneGeometry?.baseRight) ? zoneGeometry.baseRight : fallbackRight;
  let topLeftWorld = Number.isFinite(zoneGeometry?.topLeft) ? zoneGeometry.topLeft : baseLeftWorld;
  let topRightWorld = Number.isFinite(zoneGeometry?.topRight) ? zoneGeometry.topRight : baseRightWorld;
  let yTopWorld = zoneGeometry.yTop;
  if (clipTopY !== null && clipTopY < zoneGeometry.yTop && clipTopY >= zoneGeometry.yBottom) {
    const span = getZoneSpanAtY(zoneGeometry, clipTopY);
    topLeftWorld = span.xLeft;
    topRightWorld = span.xRight;
    yTopWorld = clipTopY;
  }

  const blPt = worldToScreen(camera, baseLeftWorld, zoneGeometry.yBottom);
  const brPt = worldToScreen(camera, baseRightWorld, zoneGeometry.yBottom);
  const tlPt = worldToScreen(camera, topLeftWorld, yTopWorld);
  const trPt = worldToScreen(camera, topRightWorld, yTopWorld);

  const baseLeft = snapDevicePx(blPt.x, dpr);
  const baseRight = snapDevicePx(brPt.x, dpr);
  const topLeft = snapDevicePx(tlPt.x, dpr);
  const topRight = snapDevicePx(trPt.x, dpr);
  const bottom = snapDevicePx(blPt.y, dpr);
  const top = snapDevicePx(tlPt.y, dpr);
  const left = Math.min(baseLeft, topLeft);
  const right = Math.max(baseRight, topRight);
  return {
    baseLeft,
    baseRight,
    topLeft,
    topRight,
    left,
    right,
    top,
    bottom,
    widthPx: Math.max(2, right - left),
    heightPx: Math.max(1, bottom - top),
    isTapered: Math.abs(topLeft - baseLeft) > 0.5 || Math.abs(topRight - baseRight) > 0.5,
  };
}

/** @param {import('../types/domain.js').Building} building */
export function hasSteppedMassing(building) {
  if (
    building.bulkhead?.integrateEquilateral ||
    building.bulkhead?.apexTriangle ||
    Math.abs(building.bulkhead?.taperLeftDeg || 0) > 0.05 ||
    Math.abs(building.bulkhead?.taperRightDeg || 0) > 0.05
  ) {
    return true;
  }
  const zoneGeometries = building.zoneGeometries;
  if (!Array.isArray(zoneGeometries) || zoneGeometries.length === 0) return false;
  for (let i = 0; i < zoneGeometries.length; i++) {
    const zoneGeometry = zoneGeometries[i];
    if (
      Math.abs(zoneGeometry.xLeft - building.x) > 0.05 ||
      Math.abs(zoneGeometry.width - building.width) > 0.05 ||
      Math.abs(zoneGeometry.taperLeftDeg || 0) > 0.05 ||
      Math.abs(zoneGeometry.taperRightDeg || 0) > 0.05
    ) {
      return true;
    }
  }
  return false;
}

/**
 * @param {import('../types/domain.js').Building} building
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 * @param {Paint.RoofBounds} bulkhead
 */
export function getZoneBoxesForBuilding(building, camera, dpr, bulkhead) {
  const zoneGeometries = building.zoneGeometries || [];
  return zoneGeometries.map((zoneGeometry, zoneIndex) => {
    const clipTop =
      bulkhead?.isIntegrated && zoneIndex === zoneGeometries.length - 1 && bulkhead.yBottom < zoneGeometry.yTop
        ? bulkhead.yBottom
        : null;
    return getZoneScreenPoly(zoneGeometry, building, camera, dpr, clipTop);
  });
}

/** @param {CanvasRenderingContext2D} ctx @param {Paint.BuildingFrame} frame */
export function drawMassing(ctx, { camera, dpr, tone, flags, left, right, top, bottom, widthPx, heightPx, stepped, boxes }) {
  const groundBox = boxes[0] ?? { baseLeft: left, baseRight: right };
  ctx.fillStyle = 'rgba(35, 52, 72, 0.12)';
  ctx.fillRect(
    groundBox.baseLeft + 1,
    bottom + 1,
    Math.max(2, groundBox.baseRight - groundBox.baseLeft),
    Math.min(4, 2.5 * camera.zoom)
  );

  // Main architectural massing box (per-zone polygon when stepped/tapered, single rect otherwise)
  /** @param {Paint.ZoneBox | (Paint.ScreenBox & {isTapered: false})} poly */
  const drawMassingPoly = (poly) => {
    ctx.save();
    if (poly.isTapered) {
      traceTrapezoidPath(ctx, poly);
      ctx.clip();
    }
    if (flags.fastMode) {
      ctx.fillStyle = tone.fill;
      ctx.fillRect(poly.left, poly.top, poly.widthPx, poly.heightPx);
      ctx.fillStyle = tone.sideShade;
      ctx.fillRect(poly.left + poly.widthPx * 0.74, poly.top, poly.widthPx * 0.26, poly.heightPx);
    } else {
      const bodyGrad = ctx.createLinearGradient(poly.left, poly.top, poly.right, poly.top);
      bodyGrad.addColorStop(0, tone.fill);
      bodyGrad.addColorStop(0.72, tone.fill);
      bodyGrad.addColorStop(1, tone.sideShade);
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(poly.left, poly.top, poly.widthPx, poly.heightPx);
    }
    if (!poly.isTapered) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(
        poly.left + 1 / dpr,
        poly.top + 1 / dpr,
        Math.max(1, poly.widthPx * 0.06),
        Math.max(1, poly.heightPx - 2 / dpr)
      );
    }
    ctx.restore();
  };

  if (stepped) {
    for (const poly of boxes) drawMassingPoly(poly);
  } else {
    drawMassingPoly({ left, right, top, bottom, widthPx, heightPx, isTapered: false });
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Paint.ZoneBox[]} boxes
 * @param {number} dpr
 * @param {{omitTopEdge?: boolean}} [options]
 */
export function strokeSteppedSilhouette(ctx, boxes, dpr, options = {}) {
  const segments = computeSteppedSilhouetteSegments(boxes, options);
  if (segments.length === 0) return;
  ctx.beginPath();
  for (const s of segments) {
    if (s.x1 === s.x2) {
      const screenX = snapHalfDevicePx(s.x1, dpr);
      ctx.moveTo(screenX, s.y1);
      ctx.lineTo(screenX, s.y2);
    } else if (s.y1 === s.y2) {
      const screenY = snapHalfDevicePx(s.y1, dpr);
      ctx.moveTo(s.x1, screenY);
      ctx.lineTo(s.x2, screenY);
    } else {
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
    }
  }
  ctx.stroke();
}
