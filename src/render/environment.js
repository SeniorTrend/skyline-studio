// @ts-check
// Canvas 2D environment rendering: sky backdrop, elevation grid, ground datum, and elevation ruler.

import { CAMERA_LIMITS } from '../constants.js';
import { worldToScreen } from '../camera.js';
import { drawRoundedRect, snapHalfDevicePx } from './canvasPrimitives.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W
 * @param {number} H
 * @param {import('../types/view.js').Camera} camera
 * @param {number} groundY
 * @param {boolean} isDusk
 */
export function drawSkyBackdrop(ctx, W, H, camera, groundY, isDusk) {
  const skyTopY = worldToScreen(camera, 0, 1150).y;
  const gradTop = Math.min(0, skyTopY);
  const gradBottom = Math.max(H, groundY);

  const skyGrad = ctx.createLinearGradient(0, gradTop, 0, gradBottom);
  if (isDusk) {
    skyGrad.addColorStop(0, '#1e2634');
    skyGrad.addColorStop(0.38, '#263143');
    skyGrad.addColorStop(0.76, '#303e52');
    skyGrad.addColorStop(1, '#3b4a60');
  } else {
    skyGrad.addColorStop(0, '#adcce8');
    skyGrad.addColorStop(0.32, '#c8dff2');
    skyGrad.addColorStop(0.68, '#e3eff8');
    skyGrad.addColorStop(0.92, '#f1f5f7');
    skyGrad.addColorStop(1, '#f6f3eb');
  }

  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, H);

  if (isDusk) {
    const horizonGlow = ctx.createRadialGradient(
      W * 0.35,
      Math.min(H, groundY),
      20,
      W * 0.35,
      Math.min(H, groundY),
      Math.max(W, H) * 0.65
    );
    horizonGlow.addColorStop(0, 'rgba(148, 180, 218, 0.12)');
    horizonGlow.addColorStop(0.55, 'rgba(148, 180, 218, 0.04)');
    horizonGlow.addColorStop(1, 'rgba(148, 180, 218, 0)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, 0, W, Math.max(0, Math.min(H, groundY)));
  } else {
    const sunGlow = ctx.createRadialGradient(
      W * 0.22,
      Math.min(H * 0.16, groundY - 260 * camera.zoom),
      10,
      W * 0.22,
      Math.min(H * 0.16, groundY - 260 * camera.zoom),
      Math.max(W, H) * 0.55
    );
    sunGlow.addColorStop(0, 'rgba(255, 252, 240, 0.34)');
    sunGlow.addColorStop(0.5, 'rgba(255, 250, 236, 0.10)');
    sunGlow.addColorStop(1, 'rgba(255, 250, 236, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, W, Math.max(0, Math.min(H, groundY)));
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W
 * @param {number} H
 * @param {import('../types/view.js').Camera} camera
 * @param {ReturnType<typeof import('../camera.js').getVisibleWorldMetrics>} metrics
 * @param {number} dpr
 * @param {boolean} isDusk
 */
export function drawElevationGrid(ctx, W, H, camera, metrics, dpr, isDusk) {
  const minElev = Math.max(50, Math.floor(metrics.minWorldY / 50) * 50);
  const maxElev = Math.ceil(metrics.maxWorldY / 50) * 50;
  const startX = CAMERA_LIMITS.RULER_WIDTH_PX;

  ctx.save();
  ctx.lineWidth = 1 / dpr;

  for (let elevation = minElev; elevation <= maxElev; elevation += 50) {
    if (elevation <= 0) continue;
    const screenY = worldToScreen(camera, 0, elevation).y;
    if (screenY < -2 || screenY > H + 2) continue;

    const y = snapHalfDevicePx(screenY, dpr);
    const isMajor = elevation % 100 === 0;
    const isEnvelopeCap = elevation === 300 || elevation === 1000;

    ctx.beginPath();
    if (isEnvelopeCap) {
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = isDusk ? 'rgba(147, 197, 253, 0.32)' : 'rgba(37, 99, 235, 0.22)';
    } else {
      ctx.setLineDash([]);
      const major = isDusk ? 'rgba(203, 213, 225, 0.14)' : 'rgba(42, 68, 98, 0.12)';
      const minor = isDusk ? 'rgba(203, 213, 225, 0.06)' : 'rgba(42, 68, 98, 0.055)';
      ctx.strokeStyle = isMajor ? major : minor;
    }
    ctx.moveTo(startX, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W
 * @param {number} H
 * @param {import('../types/view.js').Camera} camera
 * @param {ReturnType<typeof import('../camera.js').getVisibleWorldMetrics>} metrics
 * @param {number} groundY
 * @param {number} dpr
 * @param {boolean} isDusk
 */
export function drawGroundPlane(ctx, W, H, camera, metrics, groundY, dpr, isDusk) {
  if (groundY >= H + 4) return;

  const clampedGroundTop = Math.max(0, groundY);
  const groundGrad = ctx.createLinearGradient(0, clampedGroundTop, 0, H);
  if (isDusk) {
    groundGrad.addColorStop(0, '#1e2531');
    groundGrad.addColorStop(0.4, '#191f2a');
    groundGrad.addColorStop(1, '#141922');
  } else {
    groundGrad.addColorStop(0, '#dde3e9');
    groundGrad.addColorStop(0.35, '#d4dce4');
    groundGrad.addColorStop(1, '#c8d2dc');
  }

  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, clampedGroundTop, W, H - clampedGroundTop);

  const datumY = snapHalfDevicePx(groundY, dpr);
  ctx.strokeStyle = isDusk ? '#556780' : '#526273';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(CAMERA_LIMITS.RULER_WIDTH_PX, datumY);
  ctx.lineTo(W, datumY);
  ctx.stroke();

  const step = 50;
  const firstTick = Math.floor(metrics.minWorldX / step) * step;
  const lastTick = Math.ceil(metrics.maxWorldX / step) * step;

  ctx.save();
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineWidth = 1 / dpr;

  for (let worldX = firstTick; worldX <= lastTick; worldX += step) {
    const screenX = worldToScreen(camera, worldX, 0).x;
    if (screenX < CAMERA_LIMITS.RULER_WIDTH_PX + 8 || screenX > W - 8) continue;

    const isMajor = worldX % 100 === 0;
    const x = snapHalfDevicePx(screenX, dpr);
    const tickLength = isMajor ? 8 : 4;

    const major = isDusk ? 'rgba(148, 163, 184, 0.55)' : 'rgba(56, 73, 92, 0.55)';
    const minor = isDusk ? 'rgba(148, 163, 184, 0.25)' : 'rgba(56, 73, 92, 0.28)';
    ctx.strokeStyle = isMajor ? major : minor;
    ctx.beginPath();
    ctx.moveTo(x, groundY + 1);
    ctx.lineTo(x, groundY + 1 + tickLength);
    ctx.stroke();

    drawGroundLabel(worldX, screenX, isMajor);
  }
  ctx.restore();

  /** @param {number} worldX @param {number} screenX @param {boolean} isMajor */
  function drawGroundLabel(worldX, screenX, isMajor) {
    if (isMajor || camera.zoom >= 1.65) {
      const majorLabel = isDusk ? '#9aaec4' : '#47596b';
      const minorLabel = isDusk ? '#71849a' : '#6b7c8f';
      ctx.fillStyle = isMajor ? majorLabel : minorLabel;
      ctx.fillText(`${worldX}m`, screenX, groundY + 11);
    }
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} H
 * @param {import('../types/view.js').Camera} camera
 * @param {ReturnType<typeof import('../camera.js').getVisibleWorldMetrics>} metrics
 * @param {import('../types/interaction.js').Point | null | undefined} pointerWorld
 * @param {number} dpr
 * @param {boolean} [isDusk]
 */
export function drawElevationRuler(ctx, H, camera, metrics, pointerWorld, dpr, isDusk = false) {
  const rulerW = CAMERA_LIMITS.RULER_WIDTH_PX;

  ctx.save();
  ctx.fillStyle = isDusk ? 'rgba(24, 29, 38, 0.92)' : 'rgba(246, 249, 252, 0.88)';
  ctx.fillRect(0, 0, rulerW, H);

  ctx.strokeStyle = isDusk ? '#2f3949' : '#c4d0dd';
  ctx.lineWidth = 1;
  const edgeX = snapHalfDevicePx(rulerW, dpr);
  ctx.beginPath();
  ctx.moveTo(edgeX, 0);
  ctx.lineTo(edgeX, H);
  ctx.stroke();

  const minorStep = 10;
  const minElev = Math.max(0, Math.floor(metrics.minWorldY / minorStep) * minorStep);
  const maxElev = Math.ceil(metrics.maxWorldY / minorStep) * minorStep;

  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  drawElevationTicks();

  // Live cursor elevation indicator on ruler
  if (pointerWorld && pointerWorld.y >= 0 && pointerWorld.y <= 1500) {
    const py = worldToScreen(camera, 0, pointerWorld.y).y;
    if (py >= 56 && py <= H - 10) {
      drawRoundedRect(ctx, 4, py - 9, rulerW - 8, 18, 4);
      ctx.fillStyle = isDusk ? '#3b82f6' : '#1e293b';
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(pointerWorld.y)}m`, rulerW / 2, py + 0.5);
    }
  }

  ctx.restore();

  /** @param {number} elevation @param {boolean} is100 @param {boolean} is50 @param {boolean} is25 */
  function getTickLength(elevation, is100, is50, is25) {
    let tickLength = 4;
    if (is100) tickLength = 11;
    else if (is50) tickLength = 8;
    else if (is25 && camera.zoom >= 1.35) tickLength = 6;
    else if (camera.zoom < 1.35 && elevation % 20 !== 0) return 0;
    return tickLength;
  }

  /** @param {boolean} is100 @param {boolean} is50 */
  function setTickStroke(is100, is50) {
    if (is100) ctx.strokeStyle = isDusk ? '#8a9db5' : '#3f5368';
    else if (is50) ctx.strokeStyle = isDusk ? '#5c6f85' : '#64798f';
    else ctx.strokeStyle = isDusk ? '#3d4c5e' : '#96a8ba';
  }

  /** @param {number} elevation @param {number} screenY @param {boolean} is100 @param {boolean} is50 */
  function drawElevationLabel(elevation, screenY, is100, is50) {
    if (is100 || (is50 && (camera.zoom >= 1.15 || elevation <= 300))) {
      if (elevation === 300 || elevation === 1000) ctx.fillStyle = isDusk ? '#60a5fa' : '#1d4ed8';
      else if (is100) ctx.fillStyle = isDusk ? '#cbd5e1' : '#2f4154';
      else ctx.fillStyle = isDusk ? '#8596ab' : '#64768a';
      ctx.fillText(elevation === 1000 ? '1km' : `${elevation}m`, rulerW - 14, screenY);
    }
  }

  function drawElevationTicks() {
    for (let elevation = minElev; elevation <= maxElev; elevation += minorStep) {
      const screenY = worldToScreen(camera, 0, elevation).y;
      if (screenY < 54 || screenY > H - 6) continue;

      const is100 = elevation % 100 === 0;
      const is50 = elevation % 50 === 0;
      const is25 = elevation % 25 === 0;
      const y = snapHalfDevicePx(screenY, dpr);

      const tickLength = getTickLength(elevation, is100, is50, is25);
      if (!tickLength) continue;

      setTickStroke(is100, is50);
      ctx.lineWidth = 1 / dpr;
      ctx.beginPath();
      ctx.moveTo(rulerW - tickLength, y);
      ctx.lineTo(rulerW, y);
      ctx.stroke();

      drawElevationLabel(elevation, screenY, is100, is50);
    }
  }
}
