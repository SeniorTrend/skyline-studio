// @ts-check
/** @import * as Paint from '../types/render.js' */
// Canvas 2D selection overlays, hover tags, dimension brackets, and interactive drag handles.

import { CAMERA_LIMITS } from '../constants.js';
import { computeStructureMetrics } from '../buildingGeometry.js';
import { worldToScreen } from '../camera.js';
import { drawRoundedRect, snapDevicePx, snapHalfDevicePx, strokeSnappedRect } from './canvasPrimitives.js';
import { formatBuildingSummary, getBuildingHandles } from './handles.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} w
 * @param {number} h
 * @param {string} strokeColor
 * @param {string} fillColor
 */
function drawHandlePill(ctx, cx, cy, w, h, strokeColor, fillColor) {
  drawRoundedRect(ctx, cx - w / 2, cy - h / 2, w, h, 3.5);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.75;
  ctx.stroke();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} r
 * @param {string} strokeColor
 * @param {string} fillColor
 */
function drawHandleDiamond(ctx, cx, cy, r, strokeColor, fillColor) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.75;
  ctx.stroke();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types/domain.js').Building} building
 * @param {import('../types/view.js').Camera} camera
 */
export function drawHoverTag(ctx, building, camera) {
  const topCenter = worldToScreen(camera, building.x + building.width / 2, building.totalHeight);
  const text = `${building.name} · ${building.height} m (+${building.bulkhead.height} m bulkhead) · ${formatBuildingSummary(building)}`;

  ctx.save();
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 8;
  const pillW = metrics.width + padX * 2;
  const pillH = 22;
  const x = Math.max(
    CAMERA_LIMITS.RULER_WIDTH_PX + 8,
    Math.min(camera.viewportWidth - pillW - 8, topCenter.x - pillW / 2)
  );
  const y = Math.max(66, topCenter.y - pillH - 10);

  drawRoundedRect(ctx, x, y, pillW, pillH, 6);
  ctx.fillStyle = 'rgba(20, 32, 48, 0.88)';
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + pillW / 2, y + pillH / 2 + 0.5);
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx @param {import('../types/domain.js').Building} building @param {import('../types/view.js').Camera} camera @param {number} dpr */
export function drawSelectionOverlay(ctx, building, camera, dpr, { showHandles = true } = {}) {
  const bl = worldToScreen(camera, building.x, 0);
  const tr = worldToScreen(camera, building.x + building.width, building.height);
  const tipY = worldToScreen(camera, building.x, building.totalHeight).y;
  const handles = getBuildingHandles(building, camera);

  const placeOnRight = tr.x + 150 < camera.viewportWidth;
  const dimX = snapHalfDevicePx(placeOnRight ? tr.x + 12 : bl.x - 12, dpr);
  const tickDir = placeOnRight ? 1 : -1;

  ctx.save();

  // Main structural roof bracket (0 m -> roofHeight)
  ctx.strokeStyle = 'rgba(29, 78, 216, 0.72)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(dimX, tr.y);
  ctx.lineTo(dimX, bl.y);
  ctx.moveTo(dimX - 4 * tickDir, tr.y);
  ctx.lineTo(dimX + 4 * tickDir, tr.y);
  ctx.moveTo(dimX - 4 * tickDir, bl.y);
  ctx.lineTo(dimX + 4 * tickDir, bl.y);
  ctx.stroke();

  // Dashed bulkhead extension (roofHeight -> totalHeight)
  ctx.save();
  ctx.setLineDash([2, 2]);
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.75)';
  ctx.beginPath();
  ctx.moveTo(dimX, tipY);
  ctx.lineTo(dimX, tr.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(dimX - 3 * tickDir, tipY);
  ctx.lineTo(dimX + 3 * tickDir, tipY);
  ctx.stroke();
  ctx.restore();

  // Highlight mechanical zone bands on bracket when present
  for (const zoneGeometry of building.zoneGeometries) {
    if (zoneGeometry.kind !== 'mechanical') continue;
    const zoneTop = worldToScreen(camera, building.x, zoneGeometry.yTop).y;
    const zBot = worldToScreen(camera, building.x, zoneGeometry.yBottom).y;
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(dimX, zoneTop);
    ctx.lineTo(dimX, zBot);
    ctx.stroke();
  }

  // Height + zone summary pill
  const heightLabel = `${building.height} m (+${building.bulkhead.height} m bulkhead)`;
  const subLabel = formatBuildingSummary(building);

  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const w1 = ctx.measureText(heightLabel).width;
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const w2 = ctx.measureText(subLabel).width;

  const labelW = Math.max(w1, w2) + 16;
  const labelH = 34;
  const labelX = placeOnRight ? dimX + 7 : dimX - 7 - labelW;
  const labelY = Math.max(66, Math.min(bl.y - labelH - 4, (tr.y + bl.y) / 2 - labelH / 2));

  drawRoundedRect(ctx, labelX, labelY, labelW, labelH, 6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(29, 78, 216, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = '#1e3a8a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(heightLabel, labelX + 8, labelY + 5);

  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = '#475569';
  ctx.fillText(subLabel, labelX + 8, labelY + 19);

  if (showHandles) {
    if (handles.lobby) {
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bl.x - 4, snapHalfDevicePx(handles.lobby.y, dpr));
      ctx.lineTo(tr.x + 4, snapHalfDevicePx(handles.lobby.y, dpr));
      ctx.stroke();
    }

    drawHandlePill(ctx, handles.roof.x, handles.roof.y, 18, 7, '#1d4ed8', '#ffffff');
    drawHandlePill(ctx, handles.left.x, handles.left.y, 7, 16, '#1d4ed8', '#ffffff');
    drawHandlePill(ctx, handles.right.x, handles.right.y, 7, 16, '#1d4ed8', '#ffffff');
    if (handles.lobby) {
      drawHandleDiamond(ctx, handles.lobby.x, handles.lobby.y, 5.5, '#d97706', '#ffffff');
    }
  }

  ctx.restore();
}

/**
 * Highlights a specific floor zone on the canvas when selected in the Structure tab (#27).
 */
/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types/domain.js').Building} building
 * @param {string} zoneKey
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 */
export function drawHighlightedZoneOverlay(ctx, building, zoneKey, camera, dpr) {
  if (!building || !zoneKey) return;
  const zoneGeometry = building.zoneGeometries?.find((z) => z.key === zoneKey);
  if (!zoneGeometry) return;
  const baseLeft = worldToScreen(camera, zoneGeometry.baseLeft ?? zoneGeometry.xLeft, zoneGeometry.yBottom);
  const baseRight = worldToScreen(camera, zoneGeometry.baseRight ?? zoneGeometry.xRight, zoneGeometry.yBottom);
  const topLeft = worldToScreen(camera, zoneGeometry.topLeft ?? zoneGeometry.xLeft, zoneGeometry.yTop);
  const topRight = worldToScreen(camera, zoneGeometry.topRight ?? zoneGeometry.xRight, zoneGeometry.yTop);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(snapDevicePx(baseLeft.x, dpr), snapDevicePx(baseLeft.y, dpr));
  ctx.lineTo(snapDevicePx(baseRight.x, dpr), snapDevicePx(baseRight.y, dpr));
  ctx.lineTo(snapDevicePx(topRight.x, dpr), snapDevicePx(topRight.y, dpr));
  ctx.lineTo(snapDevicePx(topLeft.x, dpr), snapDevicePx(topLeft.y, dpr));
  ctx.closePath();
  ctx.fillStyle = 'rgba(37, 99, 235, 0.16)';
  ctx.fill();
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws live dual bounding boxes around BOTH the Site boundary and Building Bulk
 * while expanding or shrinking width on the canvas (#20).
 */
/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types/domain.js').Building} building
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 */
export function drawDualResizeBoxes(ctx, building, camera, dpr) {
  if (!building) return;
  const struct = computeStructureMetrics(building);
  const siteBl = worldToScreen(camera, building.x, 0);
  const siteTr = worldToScreen(camera, building.x + building.width, building.height);
  const bulkBl = worldToScreen(camera, struct.bulkLeft, 0);
  const bulkTr = worldToScreen(camera, struct.bulkRight, building.height);

  ctx.save();
  // 1. Site Bounding Box (dashed amber)
  const siteLeft = snapDevicePx(siteBl.x, dpr);
  const siteRight = snapDevicePx(siteTr.x, dpr);
  const siteTop = snapDevicePx(siteTr.y, dpr);
  const siteBottom = snapDevicePx(siteBl.y, dpr);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 3]);
  strokeSnappedRect(ctx, siteLeft, siteTop, Math.max(1, siteRight - siteLeft), Math.max(1, siteBottom - siteTop), dpr);

  // 2. Building Bulk Bounding Box (solid blue)
  const baseLeft = snapDevicePx(bulkBl.x, dpr);
  const baseRight = snapDevicePx(bulkTr.x, dpr);
  const bT = snapDevicePx(bulkTr.y, dpr);
  const bB = snapDevicePx(bulkBl.y, dpr);
  ctx.setLineDash([]);
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 1.75;
  strokeSnappedRect(ctx, baseLeft, bT, Math.max(1, baseRight - baseLeft), Math.max(1, bB - bT), dpr);

  // Compact Site & Bulk readout pill above the roof
  const label = `Site: ${struct.siteWidth.toFixed(0)} m  ·  Bulk: ${struct.largestStructuralWidth.toFixed(0)} m`;
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const tw = ctx.measureText(label).width;
  const pillW = tw + 16;
  const pillH = 22;
  const cx = (siteLeft + siteRight) / 2;
  const px = Math.max(CAMERA_LIMITS.RULER_WIDTH_PX + 8, Math.min(camera.viewportWidth - pillW - 8, cx - pillW / 2));
  const py = Math.max(66, siteTop - 30);
  drawRoundedRect(ctx, px, py, pillW, pillH, 5);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + pillW / 2, py + pillH / 2 + 0.5);
  ctx.restore();
}

/**
 * Draws vertical Smart Guide alignment/gap lines while dragging a building.
 */
/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types/interaction.js').SmartGuide[]} guides
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 */
export function drawSmartGuides(ctx, guides, camera, dpr) {
  if (!Array.isArray(guides) || guides.length === 0) return;
  const groundY = worldToScreen(camera, 0, 0).y;
  ctx.save();
  ctx.strokeStyle = '#db2777';
  ctx.lineWidth = 1.25;
  ctx.setLineDash([4, 3]);
  for (const g of guides) {
    const screenX = snapHalfDevicePx(worldToScreen(camera, g.x, 0).x, dpr);
    ctx.beginPath();
    ctx.moveTo(screenX, 54);
    ctx.lineTo(screenX, groundY + 14);
    ctx.stroke();

    if (g.label) {
      ctx.save();
      ctx.setLineDash([]);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      const w = ctx.measureText(g.label).width + 10;
      const h = 18;
      const lx = Math.max(CAMERA_LIMITS.RULER_WIDTH_PX + 4, screenX - w / 2);
      const ly = Math.min(camera.viewportHeight - 24, groundY + 18);
      drawRoundedRect(ctx, lx, ly, w, h, 4);
      ctx.fillStyle = '#db2777';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(g.label, lx + w / 2, ly + h / 2 + 0.5);
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * Draws active Tape-Measure / Dimension drafting vector & callout pill.
 */
/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {Paint.Measurement} measurement
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 * @param {boolean} [isDusk]
 */
export function drawTapeMeasureOverlay(ctx, measurement, camera, dpr, isDusk = false) {
  if (!measurement || !measurement.start || !measurement.end) return;
  const p1 = worldToScreen(camera, measurement.start.x, measurement.start.y);
  const p2 = worldToScreen(camera, measurement.end.x, measurement.end.y);
  const x1 = snapHalfDevicePx(p1.x, dpr);
  const y1 = snapHalfDevicePx(p1.y, dpr);
  const x2 = snapHalfDevicePx(p2.x, dpr);
  const y2 = snapHalfDevicePx(p2.y, dpr);

  ctx.save();
  // Faint orthographic ΔX / ΔY legs
  ctx.strokeStyle = isDusk ? 'rgba(148, 163, 184, 0.5)' : 'rgba(71, 85, 105, 0.45)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Primary diagonal vector
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = isDusk ? '#facc15' : '#d97706';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Endpoint crosshairs
  ctx.setLineDash([]);
  ctx.lineWidth = 1.5;
  for (const [cx, cy] of [
    [x1, y1],
    [x2, y2],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx + 5, cy);
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx, cy + 5);
    ctx.stroke();
  }

  // Callout pill at midpoint
  const text = `${measurement.distance.toFixed(1)} m · ΔX ${measurement.absDx.toFixed(1)} m · ΔY ${measurement.absDy.toFixed(1)} m · ${measurement.angleDeg.toFixed(1)}°`;
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const tw = ctx.measureText(text).width;
  const pillW = tw + 16;
  const pillH = 22;
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2 - 28;
  const px = Math.max(CAMERA_LIMITS.RULER_WIDTH_PX + 8, Math.min(camera.viewportWidth - pillW - 8, midX - pillW / 2));
  const py = Math.max(66, Math.min(camera.viewportHeight - pillH - 8, midY));
  drawRoundedRect(ctx, px, py, pillW, pillH, 5);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.strokeStyle = isDusk ? '#facc15' : '#f59e0b';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + pillW / 2, py + pillH / 2 + 0.5);
  ctx.restore();
}
