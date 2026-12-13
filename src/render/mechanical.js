// @ts-check
/** @import * as Paint from '../types/render.js' */
import { worldToScreen } from '../camera.js';
import { snapDevicePx, snapHalfDevicePx, strokeSnappedRect } from './canvasPrimitives.js';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../types/domain.js').Building} building
 * @param {Extract<import('../types/domain.js').ZoneGeometry, {kind: 'mechanical'}>} zoneGeometry
 * @param {Paint.Tone} tone
 * @param {import('../types/view.js').Camera} camera
 * @param {number} dpr
 * @param {number} left
 * @param {number} widthPx
 * @param {number} zoneTop
 * @param {number} zoneBottom
 */
export function drawMechanicalZone(ctx, building, zoneGeometry, tone, camera, dpr, left, widthPx, zoneTop, zoneBottom) {
  const zoneHeightPx = Math.max(2, zoneBottom - zoneTop);
  const style = zoneGeometry.mechStyle || 'barcode';

  if (style === 'barcode') {
    drawBarcodeBand();
    return;
  }

  if (style === 'bar') {
    drawBarFloors();
    return;
  }

  // Default 'louver': full-width recessed mechanical intake louver band
  ctx.save();
  ctx.fillStyle = tone.mechFill;
  ctx.globalAlpha = 0.62;
  ctx.fillRect(left, zoneTop, widthPx, zoneHeightPx);
  ctx.restore();

  const louverStepM = camera.zoom >= 1.5 ? 2.2 : 3.2;
  const louverCount = Math.floor(building.width / louverStepM);
  if (louverCount >= 3 && widthPx >= 12 && zoneHeightPx >= 3) {
    ctx.save();
    ctx.strokeStyle = 'rgba(26, 39, 54, 0.36)';
    ctx.lineWidth = 1 / dpr;
    ctx.beginPath();
    for (let i = 1; i < louverCount; i++) {
      const lx = snapHalfDevicePx(left + (widthPx * i) / louverCount, dpr);
      ctx.moveTo(lx, zoneTop + 1);
      ctx.lineTo(lx, zoneBottom - 1);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawBarcodeBand() {
    const facadePx = Math.max(1 / dpr, (zoneGeometry.barcodeFacadeWidth ?? 3.0) * camera.zoom);
    const louverPx = Math.max(1 / dpr, (zoneGeometry.barcodeLouverWidth ?? 2.0) * camera.zoom);
    const cyclePx = facadePx + louverPx;
    const spanRatio = zoneGeometry.barcodeSpanRatio ?? 1.0;

    const centerX = left + widthPx / 2;
    const spanW = Math.max(2, widthPx * spanRatio);
    const spanLeft = snapDevicePx(centerX - spanW / 2, dpr);
    const spanRight = snapDevicePx(centerX + spanW / 2, dpr);
    const spanWAligned = Math.max(2, spanRight - spanLeft);

    const halfCycles = Math.ceil((spanWAligned / 2) / cyclePx) + 1;
    const startX = centerX - halfCycles * cyclePx - louverPx / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(spanLeft, zoneTop, spanWAligned, zoneHeightPx);
    ctx.clip();

    ctx.fillStyle = tone.mechFill;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(spanLeft, zoneTop, spanWAligned, zoneHeightPx);

    const slatStep = Math.max(2.0, 1.7 * camera.zoom);
    const zoneCenterY = (zoneTop + zoneBottom) / 2;
    const slatCount = zoneHeightPx >= 4 ? Math.max(1, Math.floor((zoneHeightPx - 2) / slatStep)) : 0;

    for (let x = startX; x < spanRight + cyclePx; x += cyclePx) {
      const lStart = Math.max(spanLeft, x);
      const lEnd = Math.min(spanRight, x + louverPx);
      const lW = lEnd - lStart;
      if (lW <= 0.25) continue;

      const lx = snapDevicePx(lStart, dpr);
      const louverWidth = Math.max(1 / dpr, snapDevicePx(lEnd, dpr) - lx);

      ctx.globalAlpha = 0.72;
      ctx.fillStyle = tone.mechBarFill;
      ctx.fillRect(lx, zoneTop, louverWidth, zoneHeightPx);

      if (slatCount >= 1 && louverWidth >= 1.5) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1 / dpr;
        ctx.beginPath();
        for (let i = 0; i < slatCount; i++) {
          const offset = (i - (slatCount - 1) / 2) * slatStep;
          const screenY = snapHalfDevicePx(zoneCenterY + offset, dpr);
          ctx.moveTo(lx, screenY);
          ctx.lineTo(lx + louverWidth, screenY);
        }
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawBarFloors() {
    const zoneCenterX = left + widthPx / 2;
    const barW = Math.max(4, widthPx * (zoneGeometry.barWidthRatio ?? 0.58));
    const barLeft = snapDevicePx(zoneCenterX - barW / 2, dpr);
    const barRight = snapDevicePx(zoneCenterX + barW / 2, dpr);
    const barWAligned = Math.max(2, barRight - barLeft);

    ctx.save();
    ctx.fillStyle = tone.sideShade;
    ctx.globalAlpha = 0.2;
    ctx.fillRect(left, zoneTop, widthPx, zoneHeightPx);

    for (let floorIndex = 0; floorIndex < zoneGeometry.floors; floorIndex++) {
      const floorWorldBottom = zoneGeometry.yBottom + floorIndex * zoneGeometry.floorHeight;
      const floorWorldTop = floorWorldBottom + zoneGeometry.floorHeight;
      const floorBottom = snapDevicePx(worldToScreen(camera, building.x, floorWorldBottom).y, dpr);
      const floorTop = snapDevicePx(worldToScreen(camera, building.x, floorWorldTop).y, dpr);
      const floorHeightPx = Math.max(2, floorBottom - floorTop);
      const floorCenterY = (floorTop + floorBottom) / 2;

      const barH = Math.max(2, floorHeightPx * (zoneGeometry.barHeightRatio ?? 0.68));
      const barTop = snapDevicePx(floorCenterY - barH / 2, dpr);
      const barBottom = snapDevicePx(floorCenterY + barH / 2, dpr);
      const barHAligned = Math.max(2, barBottom - barTop);
      const barCenterY = (barTop + barBottom) / 2;

      const barGrad = ctx.createLinearGradient(barLeft, barTop, barLeft, barBottom);
      barGrad.addColorStop(0, tone.mechLine);
      barGrad.addColorStop(0.28, tone.mechBarFill);
      barGrad.addColorStop(1, tone.mechBarFill);
      ctx.globalAlpha = 0.84;
      ctx.fillStyle = barGrad;
      ctx.fillRect(barLeft, barTop, barWAligned, barHAligned);

      if (barHAligned >= 4) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
        ctx.lineWidth = 1 / dpr;
        const slatSpacing = Math.max(2.2, 1.9 * camera.zoom);
        const maxUsableH = Math.max(0, barHAligned - 3);
        const slatCount = Math.min(8, Math.max(1, Math.floor(maxUsableH / slatSpacing) + 1));
        ctx.beginPath();
        for (let i = 0; i < slatCount; i++) {
          const offset = (i - (slatCount - 1) / 2) * slatSpacing;
          const screenY = snapHalfDevicePx(barCenterY + offset, dpr);
          if (screenY > barTop + 0.5 && screenY < barBottom - 0.5) {
            ctx.moveTo(barLeft + 1, screenY);
            ctx.lineTo(barLeft + barWAligned - 1, screenY);
          }
        }
        ctx.stroke();
      }

      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = tone.mechLine;
      ctx.lineWidth = Math.max(1 / dpr, 0.9);
      strokeSnappedRect(ctx, barLeft, barTop, barWAligned, barHAligned, dpr);
    }

    ctx.restore();
  }
}
