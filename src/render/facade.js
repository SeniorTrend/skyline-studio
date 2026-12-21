// @ts-check
/** @import * as Paint from '../types/render.js' */
import { getFacadeScreens } from '../geometry/facadeScreens.js';
import { worldToScreen } from '../camera.js';
import { snapDevicePx, snapHalfDevicePx } from './canvasPrimitives.js';
import { traceTrapezoidPath } from './massing.js';
import { drawMechanicalZone } from './mechanical.js';

/** @param {CanvasRenderingContext2D} ctx @param {Paint.BuildingFrame} frame */
export function drawFacade(ctx, {
  building, tone, camera, dpr, flags, hairline, stepped, bulkhead, left, right, top, bottom, boxes,
}) {
  drawIlluminatedFloors();
  drawZoneBands();
  drawFloorLines();

  function drawIlluminatedFloors() {
    // Individually lit floor fills (non-crown floors; crown floors render inside drawRoofBulkhead)
    for (const floor of building.floors) {
      if (!floor.lit || floor.isMechanical || floor.inIntegratedCrown) continue;
      const floorLeft = snapDevicePx(worldToScreen(camera, floor.xLeft ?? building.x, 0).x, dpr);
      const floorRight = snapDevicePx(worldToScreen(camera, floor.xRight ?? (building.x + building.width), 0).x, dpr);
      const flW = Math.max(1, floorRight - floorLeft - 2);
      const floorBottom = snapDevicePx(worldToScreen(camera, building.x, floor.yBottom).y, dpr);
      const floorTop = snapDevicePx(worldToScreen(camera, building.x, floor.yTop).y, dpr);
      ctx.fillStyle = floor.isLobby ? 'rgba(255, 226, 150, 0.72)' : 'rgba(255, 234, 168, 0.62)';
      ctx.fillRect(floorLeft + 1, floorTop, flW, Math.max(1, floorBottom - floorTop));
    }
  }

  /**
   * @param {import('../types/domain.js').ZoneGeometry} zoneGeometry
   * @param {number} zoneLeft
   * @param {number} zoneTop
   * @param {number} zoneBottom
   * @param {number} zoneWidthPx
   * @param {number} zoneHeightPx
   */
  function drawLobbyBays(zoneGeometry, zoneLeft, zoneTop, zoneBottom, zoneWidthPx, zoneHeightPx) {
    const lobbyGrad = ctx.createLinearGradient(zoneLeft, zoneTop, zoneLeft, zoneBottom);
    lobbyGrad.addColorStop(0, tone.lobbyFill);
    lobbyGrad.addColorStop(1, 'rgba(67, 86, 108, 0.56)');
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = lobbyGrad;
    ctx.fillRect(zoneLeft, zoneTop, zoneWidthPx, zoneHeightPx);
    ctx.restore();

    const lobbyMeters = zoneGeometry.width || building.width;
    const baySpacingM = lobbyMeters >= 48 ? 6.5 : 5.0;
    const bayCount = Math.floor(lobbyMeters / baySpacingM);
    if (bayCount >= 2 && zoneWidthPx >= 18) {
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 251, 255, 0.44)';
      ctx.lineWidth = 1 / dpr;
      ctx.beginPath();
      for (let i = 1; i < bayCount; i++) {
        const mx = snapHalfDevicePx(zoneLeft + (zoneWidthPx * i) / bayCount, dpr);
        ctx.moveTo(mx, zoneTop + 1);
        ctx.lineTo(mx, zoneBottom - 1);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawZoneBands() {
    // Zone-specific architectural bands (clipped cleanly to zone polygon when tapered)
    for (let zoneIndex = 0; zoneIndex < building.zoneGeometries.length; zoneIndex++) {
      const zoneGeometry = building.zoneGeometries[zoneIndex];
      const zoneBox = boxes[zoneIndex];
      const zoneLeft = zoneBox.left;
      const zoneWidthPx = zoneBox.widthPx;
      const zoneTop = zoneBox.top;
      const zoneBottom = zoneBox.bottom;
      const zoneHeightPx = zoneBox.heightPx;

      ctx.save();
      if (zoneBox.isTapered) {
        traceTrapezoidPath(ctx, zoneBox);
        ctx.clip();
      }

      if (zoneGeometry.facadeScreen) {
        for (const row of getFacadeScreens(zoneGeometry)) {
          const point = worldToScreen(camera, row.x, row.yTop);
          ctx.fillStyle = row.opening ? tone.stroke : tone.mechBarFill;
          ctx.globalAlpha = row.opening ? 1 : 0.68;
          ctx.fillRect(point.x, point.y, row.width * camera.zoom, row.height * camera.zoom);
        }
      } else if (zoneGeometry.kind === 'lobby') {
        drawLobbyBays(zoneGeometry, zoneLeft, zoneTop, zoneBottom, zoneWidthPx, zoneHeightPx);
      } else if (zoneGeometry.kind === 'mechanical') {
        drawMechanicalZone(ctx, building, zoneGeometry, tone, camera, dpr, zoneLeft, zoneWidthPx, zoneTop, zoneBottom);
      }
      ctx.restore();
    }
  }

  function drawFloorLines() {
    // Horizontal floor-to-floor slab / transom lines (interpolated accurately to sloped edges)
    const lineInset = Math.max(0.5, 1 / dpr);
    if (building.floors.length <= 1) return;
    ctx.save();
    ctx.strokeStyle = flags.crispFloorLines ? tone.stroke : tone.floorLine;
    ctx.globalAlpha = flags.crispFloorLines ? 0.62 : 1;
    ctx.lineWidth = flags.crispFloorLines ? Math.max(1, hairline * 1.2) : hairline;
    ctx.beginPath();

    for (let i = 0; i < building.floors.length; i++) {
      const floor = building.floors[i];
      if (floor.inIntegratedCrown) continue;
      if (!bulkhead.isIntegrated && Math.abs(floor.yTop - building.height) < 0.08) continue;
      const screenY = snapHalfDevicePx(worldToScreen(camera, building.x, floor.yTop).y, dpr);
      if (screenY <= top + 1 || screenY >= bottom - 1 || screenY < -2 || screenY > (flags.viewportH || 2000) + 2) continue;
      const floorLeftWorld = floor.topLeft ?? floor.xLeft ?? building.x;
      const floorRightWorld = floor.topRight ?? floor.xRight ?? (building.x + building.width);
      const floorLeft = stepped
        ? snapDevicePx(worldToScreen(camera, floorLeftWorld, 0).x, dpr) + lineInset
        : left + lineInset;
      const floorRight = stepped
        ? snapDevicePx(worldToScreen(camera, floorRightWorld, 0).x, dpr) - lineInset
        : right - lineInset;
      if (floorRight <= floorLeft) continue;
      ctx.moveTo(floorLeft, screenY);
      ctx.lineTo(floorRight, screenY);
    }
    ctx.stroke();
    ctx.restore();
  }
}
