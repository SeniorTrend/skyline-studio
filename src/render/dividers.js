// @ts-check
/** @import * as Paint from '../types/render.js' */
import { getZoneSpanAtY } from '../buildingGeometry.js';
import { worldToScreen } from '../camera.js';
import { snapDevicePx, snapHalfDevicePx } from './canvasPrimitives.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} left
 * @param {number} right
 * @param {number} lineY
 * @param {string} strokeStyle
 * @param {number} lineWidth
 */
function drawDividerLine(ctx, left, right, lineY, strokeStyle, lineWidth) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(left, lineY);
  ctx.lineTo(right, lineY);
  ctx.stroke();
  ctx.restore();
}

/**
 * @param {Paint.Tone} tone
 * @param {boolean} mechanical
 * @param {boolean} lobby
 * @param {string} fallback
 */
function dividerColor(tone, mechanical, lobby, fallback) {
  if (mechanical) return tone.mechLine;
  return lobby ? tone.lobbyLine : fallback;
}

/** @param {CanvasRenderingContext2D} ctx @param {Paint.BuildingFrame} frame */
export function drawStructuralDividers(ctx, { building, camera, tone, dpr, top, bottom, hairline, boxes }) {
  // Per-zone structural divider bars + legacy building-level fallback
  const hasPerZoneDividers = building.zoneGeometries.some((z) => z.dividerMode && z.dividerMode !== 'none');
  if (hasPerZoneDividers) {
    for (const zoneGeometry of building.zoneGeometries) {
      const mode = zoneGeometry.dividerMode || 'none';
      if (mode === 'none') continue;
      const edges = [];
      if (mode === 'top' || mode === 'both') edges.push(zoneGeometry.yTop);
      if (mode === 'bottom' || mode === 'both') edges.push(zoneGeometry.yBottom);
      drawDividerEdges(zoneGeometry, edges);
    }
  } else if (building.showZoneDividers) {
    drawLegacyDividers();
  }

  /** @param {import('../types/domain.js').ZoneGeometry} zoneGeometry @param {number[]} edges */
  function drawDividerEdges(zoneGeometry, edges) {
    for (const elevation of edges) {
      if (elevation <= 0.1 || Math.abs(elevation - building.height) < 0.08) continue;
      const screenY = worldToScreen(camera, building.x, elevation).y;
      if (screenY <= top + 1 || screenY >= bottom - 1) continue;
      const span = getZoneSpanAtY(zoneGeometry, elevation);
      const dividerLeft = snapDevicePx(worldToScreen(camera, span.xLeft, elevation).x, dpr);
      const dividerRight = snapDevicePx(worldToScreen(camera, span.xRight, elevation).x, dpr);
      const isMech = zoneGeometry.kind === 'mechanical';
      const isLobby = zoneGeometry.kind === 'lobby';
      drawDividerLine(
        ctx,
        dividerLeft,
        dividerRight,
        snapHalfDevicePx(screenY, dpr),
        dividerColor(tone, isMech, isLobby, 'rgba(42, 60, 80, 0.62)'),
        isMech || isLobby ? Math.max(1.25, 1.2 * camera.zoom * 0.85) : Math.max(1.1, hairline * 1.5)
      );
    }
  }

  function drawLegacyDividers() {
    for (let zoneIndex = 0; zoneIndex < building.zoneGeometries.length - 1; zoneIndex++) {
      const lower = building.zoneGeometries[zoneIndex];
      const upper = building.zoneGeometries[zoneIndex + 1];
      const screenY = worldToScreen(camera, building.x, lower.yTop).y;
      if (screenY <= top + 1 || screenY >= bottom - 1) continue;
      const lowerBox = boxes[zoneIndex];
      const upperBox = boxes[zoneIndex + 1];
      const isMechBorder = lower.kind === 'mechanical' || upper.kind === 'mechanical';
      const isLobbyBorder = lower.kind === 'lobby' || upper.kind === 'lobby';
      drawDividerLine(
        ctx,
        Math.min(lowerBox.topLeft, upperBox.baseLeft),
        Math.max(lowerBox.topRight, upperBox.baseRight),
        snapHalfDevicePx(screenY, dpr),
        dividerColor(tone, isMechBorder, isLobbyBorder, 'rgba(42, 60, 80, 0.56)'),
        isMechBorder || isLobbyBorder
          ? Math.max(1.25, 1.2 * camera.zoom * 0.85)
          : Math.max(1.0, hairline * 1.4)
      );
    }
  }
}
