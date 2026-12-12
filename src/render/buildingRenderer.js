// Canvas 2D building massing, mechanical zones, dividers, roof bulkheads, and outline overlays.

import { getTone, resolveHighContrastTone } from '../palettes.js';
import { getBulkheadRect, getZoneSpanAtY } from '../buildingGeometry.js';
import { worldToScreen } from '../camera.js';
import { snapDevicePx, snapHalfDevicePx, strokeSnappedRect } from './canvasPrimitives.js';

function drawMechanicalZone(ctx, building, zm, tone, camera, dpr, left, widthPx, zTop, zBottom) {
  const zHeightPx = Math.max(2, zBottom - zTop);
  const style = zm.mechStyle || 'barcode';

  if (style === 'barcode') {
    const facadePx = Math.max(1 / dpr, (zm.barcodeFacadeWidth ?? 3.0) * camera.zoom);
    const louverPx = Math.max(1 / dpr, (zm.barcodeLouverWidth ?? 2.0) * camera.zoom);
    const cyclePx = facadePx + louverPx;
    const spanRatio = zm.barcodeSpanRatio ?? 1.0;

    const centerX = left + widthPx / 2;
    const spanW = Math.max(2, widthPx * spanRatio);
    const spanLeft = snapDevicePx(centerX - spanW / 2, dpr);
    const spanRight = snapDevicePx(centerX + spanW / 2, dpr);
    const spanWAligned = Math.max(2, spanRight - spanLeft);

    const halfCycles = Math.ceil((spanWAligned / 2) / cyclePx) + 1;
    const startX = centerX - halfCycles * cyclePx - louverPx / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(spanLeft, zTop, spanWAligned, zHeightPx);
    ctx.clip();

    ctx.fillStyle = tone.mechFill;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(spanLeft, zTop, spanWAligned, zHeightPx);

    const slatStep = Math.max(2.0, 1.7 * camera.zoom);
    const zoneCenterY = (zTop + zBottom) / 2;
    const slatCount = zHeightPx >= 4 ? Math.max(1, Math.floor((zHeightPx - 2) / slatStep)) : 0;

    for (let x = startX; x < spanRight + cyclePx; x += cyclePx) {
      const lStart = Math.max(spanLeft, x);
      const lEnd = Math.min(spanRight, x + louverPx);
      const lW = lEnd - lStart;
      if (lW <= 0.25) continue;

      const lx = snapDevicePx(lStart, dpr);
      const lw = Math.max(1 / dpr, snapDevicePx(lEnd, dpr) - lx);

      ctx.globalAlpha = 0.72;
      ctx.fillStyle = tone.mechBarFill;
      ctx.fillRect(lx, zTop, lw, zHeightPx);

      if (slatCount >= 1 && lw >= 1.5) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1 / dpr;
        ctx.beginPath();
        for (let i = 0; i < slatCount; i++) {
          const offset = (i - (slatCount - 1) / 2) * slatStep;
          const sy = snapHalfDevicePx(zoneCenterY + offset, dpr);
          ctx.moveTo(lx, sy);
          ctx.lineTo(lx + lw, sy);
        }
        ctx.stroke();
      }
    }

    ctx.restore();
    return;
  }

  if (style === 'bar') {
    const zoneCenterX = left + widthPx / 2;
    const barW = Math.max(4, widthPx * (zm.barWidthRatio ?? 0.58));
    const barLeft = snapDevicePx(zoneCenterX - barW / 2, dpr);
    const barRight = snapDevicePx(zoneCenterX + barW / 2, dpr);
    const barWAligned = Math.max(2, barRight - barLeft);

    ctx.save();
    ctx.fillStyle = tone.sideShade;
    ctx.globalAlpha = 0.2;
    ctx.fillRect(left, zTop, widthPx, zHeightPx);

    for (let fi = 0; fi < zm.floors; fi++) {
      const flWorldBottom = zm.yBottom + fi * zm.floorHeight;
      const flWorldTop = flWorldBottom + zm.floorHeight;
      const flBottom = snapDevicePx(worldToScreen(camera, building.x, flWorldBottom).y, dpr);
      const flTop = snapDevicePx(worldToScreen(camera, building.x, flWorldTop).y, dpr);
      const flHeightPx = Math.max(2, flBottom - flTop);
      const flCenterY = (flTop + flBottom) / 2;

      const barH = Math.max(2, flHeightPx * (zm.barHeightRatio ?? 0.68));
      const barTop = snapDevicePx(flCenterY - barH / 2, dpr);
      const barBottom = snapDevicePx(flCenterY + barH / 2, dpr);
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
          const sy = snapHalfDevicePx(barCenterY + offset, dpr);
          if (sy > barTop + 0.5 && sy < barBottom - 0.5) {
            ctx.moveTo(barLeft + 1, sy);
            ctx.lineTo(barLeft + barWAligned - 1, sy);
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
    return;
  }

  // Default 'louver': full-width recessed mechanical intake louver band
  ctx.save();
  ctx.fillStyle = tone.mechFill;
  ctx.globalAlpha = 0.62;
  ctx.fillRect(left, zTop, widthPx, zHeightPx);
  ctx.restore();

  const louverStepM = camera.zoom >= 1.5 ? 2.2 : 3.2;
  const louverCount = Math.floor(building.width / louverStepM);
  if (louverCount >= 3 && widthPx >= 12 && zHeightPx >= 3) {
    ctx.save();
    ctx.strokeStyle = 'rgba(26, 39, 54, 0.36)';
    ctx.lineWidth = 1 / dpr;
    ctx.beginPath();
    for (let i = 1; i < louverCount; i++) {
      const lx = snapHalfDevicePx(left + (widthPx * i) / louverCount, dpr);
      ctx.moveTo(lx, zTop + 1);
      ctx.lineTo(lx, zBottom - 1);
    }
    ctx.stroke();
    ctx.restore();
  }
}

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

function traceTrapezoidPath(ctx, poly) {
  ctx.beginPath();
  ctx.moveTo(poly.baseLeft, poly.bottom);
  ctx.lineTo(poly.baseRight, poly.bottom);
  ctx.lineTo(poly.topRight, poly.top);
  ctx.lineTo(poly.topLeft, poly.top);
  ctx.closePath();
}

function getBulkheadScreenPoly(bh, camera, dpr) {
  const baseLeftW = Number.isFinite(bh.baseLeft) ? bh.baseLeft : bh.x;
  const baseRightW = Number.isFinite(bh.baseRight) ? bh.baseRight : bh.x + bh.width;
  const topLeftW = Number.isFinite(bh.topLeft) ? bh.topLeft : baseLeftW;
  const topRightW = Number.isFinite(bh.topRight) ? bh.topRight : baseRightW;
  const blPt = worldToScreen(camera, baseLeftW, bh.yBottom);
  const brPt = worldToScreen(camera, baseRightW, bh.yBottom);
  const tlPt = worldToScreen(camera, topLeftW, bh.yTop);
  const trPt = worldToScreen(camera, topRightW, bh.yTop);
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
      Boolean(bh.isTriangle) ||
      Math.abs(topLeft - baseLeft) > 0.5 ||
      Math.abs(topRight - baseRight) > 0.5,
  };
}

function drawRoofBulkhead(ctx, building, tone, camera, dpr, flags) {
  const bh = getBulkheadRect(building);
  const poly = getBulkheadScreenPoly(bh, camera, dpr);
  const { left, right, top, bottom, w, h } = poly;

  ctx.save();
  if (poly.isTapered) {
    traceTrapezoidPath(ctx, poly);
    ctx.clip();
  }

  if (bh.isIntegrated) {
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

    // Draw individually lit absorbed floor fills & floor slab lines inside the integrated triangle
    for (const fl of building.floors) {
      if (!fl.inIntegratedCrown) continue;
      if (fl.lit && !fl.isMechanical) {
        const flBotY = snapDevicePx(worldToScreen(camera, building.x, fl.yBottom).y, dpr);
        const flTopY = snapDevicePx(worldToScreen(camera, building.x, fl.yTop).y, dpr);
        ctx.fillStyle = 'rgba(255, 234, 168, 0.62)';
        ctx.fillRect(left, flTopY, w, Math.max(1, flBotY - flTopY));
      }
    }

    if (building.floors.length > 1) {
      ctx.save();
      ctx.strokeStyle = flags.crispFloorLines ? tone.stroke : tone.floorLine;
      ctx.globalAlpha = flags.crispFloorLines ? 0.62 : 1;
      ctx.lineWidth = flags.crispFloorLines ? Math.max(1, 1.1) : 1 / dpr;
      ctx.beginPath();
      for (const fl of building.floors) {
        if (!fl.inIntegratedCrown) continue;
        const sy = snapHalfDevicePx(worldToScreen(camera, building.x, fl.yTop).y, dpr);
        const flL = snapDevicePx(worldToScreen(camera, fl.topLeft ?? fl.xLeft, 0).x, dpr);
        const flR = snapDevicePx(worldToScreen(camera, fl.topRight ?? fl.xRight, 0).x, dpr);
        if (flR > flL) {
          ctx.moveTo(flL, sy);
          ctx.lineTo(flR, sy);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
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
  ctx.fillStyle = bhGrad;
  ctx.fillRect(left, top, w, h);

  if (w >= 12 && h >= 5 && !bh.isTriangle) {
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
}

function resolveBuildingTone(toneId, flags) {
  if (!flags?.highContrast) return getTone(toneId);
  return resolveHighContrastTone(toneId, { isDusk: Boolean(flags.isDusk) });
}

function getZoneScreenPoly(zm, building, camera, dpr, clipTopY = null) {
  const bL = Number.isFinite(zm?.baseLeft)
    ? zm.baseLeft
    : Number.isFinite(zm?.xLeft)
      ? zm.xLeft
      : building.x;
  const bR = Number.isFinite(zm?.baseRight)
    ? zm.baseRight
    : Number.isFinite(zm?.xRight)
      ? zm.xRight
      : building.x + building.width;
  let tL = Number.isFinite(zm?.topLeft) ? zm.topLeft : bL;
  let tR = Number.isFinite(zm?.topRight) ? zm.topRight : bR;
  let yTopWorld = zm.yTop;
  if (clipTopY !== null && clipTopY < zm.yTop && clipTopY >= zm.yBottom) {
    const span = getZoneSpanAtY(zm, clipTopY);
    tL = span.xLeft;
    tR = span.xRight;
    yTopWorld = clipTopY;
  }

  const blPt = worldToScreen(camera, bL, zm.yBottom);
  const brPt = worldToScreen(camera, bR, zm.yBottom);
  const tlPt = worldToScreen(camera, tL, yTopWorld);
  const trPt = worldToScreen(camera, tR, yTopWorld);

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

function hasSteppedMassing(building) {
  if (
    building.bulkhead?.integrateEquilateral ||
    building.bulkhead?.apexTriangle ||
    Math.abs(building.bulkhead?.taperLeftDeg || 0) > 0.05 ||
    Math.abs(building.bulkhead?.taperRightDeg || 0) > 0.05
  ) {
    return true;
  }
  const zms = building.zoneMetrics;
  if (!Array.isArray(zms) || zms.length === 0) return false;
  for (let i = 0; i < zms.length; i++) {
    const zm = zms[i];
    if (
      Math.abs(zm.xLeft - building.x) > 0.05 ||
      Math.abs(zm.width - building.width) > 0.05 ||
      Math.abs(zm.taperLeftDeg || 0) > 0.05 ||
      Math.abs(zm.taperRightDeg || 0) > 0.05
    ) {
      return true;
    }
  }
  return false;
}

function getZoneBoxesForBuilding(building, camera, dpr, bh) {
  const zms = building.zoneMetrics || [];
  return zms.map((zm, zi) => {
    const clipTop =
      bh?.isIntegrated && zi === zms.length - 1 && bh.yBottom < zm.yTop
        ? bh.yBottom
        : null;
    return getZoneScreenPoly(zm, building, camera, dpr, clipTop);
  });
}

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
  const bh = getBulkheadRect(building);

  // Subtle ground-contact shadow directly below 0 m datum (anchored to ground-floor zone)
  const groundZm = building.zoneMetrics[0];
  const groundBox = groundZm
    ? getZoneScreenPoly(groundZm, building, camera, dpr)
    : { baseLeft: left, widthPx, bottom };
  ctx.fillStyle = 'rgba(35, 52, 72, 0.12)';
  ctx.fillRect(
    groundBox.baseLeft + 1,
    bottom + 1,
    Math.max(2, (groundBox.baseRight ?? (groundBox.baseLeft + groundBox.widthPx)) - groundBox.baseLeft),
    Math.min(4, 2.5 * camera.zoom)
  );

  // Main architectural massing box (per-zone polygon when stepped/tapered, single rect otherwise)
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
    const polys = getZoneBoxesForBuilding(building, camera, dpr, bh);
    for (const poly of polys) {
      drawMassingPoly(poly);
    }
  } else {
    drawMassingPoly({
      baseLeft: left,
      baseRight: right,
      topLeft: left,
      topRight: right,
      left,
      right,
      top,
      bottom,
      widthPx,
      heightPx,
      isTapered: false,
    });
  }

  // Individually lit floor fills (non-crown floors; crown floors render inside drawRoofBulkhead)
  for (const fl of building.floors) {
    if (!fl.lit || fl.isMechanical || fl.inIntegratedCrown) continue;
    const flLeft = snapDevicePx(worldToScreen(camera, fl.xLeft ?? building.x, 0).x, dpr);
    const flRight = snapDevicePx(worldToScreen(camera, fl.xRight ?? (building.x + building.width), 0).x, dpr);
    const flW = Math.max(1, flRight - flLeft - 2);
    const flBottom = snapDevicePx(worldToScreen(camera, building.x, fl.yBottom).y, dpr);
    const flTop = snapDevicePx(worldToScreen(camera, building.x, fl.yTop).y, dpr);
    ctx.fillStyle = fl.isLobby ? 'rgba(255, 226, 150, 0.72)' : 'rgba(255, 234, 168, 0.62)';
    ctx.fillRect(flLeft + 1, flTop, flW, Math.max(1, flBottom - flTop));
  }

  // Zone-specific architectural bands (clipped cleanly to zone polygon when tapered)
  for (let zi = 0; zi < building.zoneMetrics.length; zi++) {
    const zm = building.zoneMetrics[zi];
    const clipTop =
      bh.isIntegrated && zi === building.zoneMetrics.length - 1 && bh.yBottom < zm.yTop
        ? bh.yBottom
        : null;
    const zb = getZoneScreenPoly(zm, building, camera, dpr, clipTop);
    const zLeft = zb.left;
    const zWidthPx = zb.widthPx;
    const zTop = zb.top;
    const zBottom = zb.bottom;
    const zHeightPx = zb.heightPx;

    ctx.save();
    if (zb.isTapered) {
      traceTrapezoidPath(ctx, zb);
      ctx.clip();
    }

    if (zm.kind === 'lobby') {
      const lobbyGrad = ctx.createLinearGradient(zLeft, zTop, zLeft, zBottom);
      lobbyGrad.addColorStop(0, tone.lobbyFill);
      lobbyGrad.addColorStop(1, 'rgba(67, 86, 108, 0.56)');
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = lobbyGrad;
      ctx.fillRect(zLeft, zTop, zWidthPx, zHeightPx);
      ctx.restore();

      const lobbyMeters = zm.width || building.width;
      const baySpacingM = lobbyMeters >= 48 ? 6.5 : 5.0;
      const bayCount = Math.floor(lobbyMeters / baySpacingM);
      if (bayCount >= 2 && zWidthPx >= 18) {
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 251, 255, 0.44)';
        ctx.lineWidth = 1 / dpr;
        ctx.beginPath();
        for (let i = 1; i < bayCount; i++) {
          const mx = snapHalfDevicePx(zLeft + (zWidthPx * i) / bayCount, dpr);
          ctx.moveTo(mx, zTop + 1);
          ctx.lineTo(mx, zBottom - 1);
        }
        ctx.stroke();
        ctx.restore();
      }
    } else if (zm.kind === 'mechanical') {
      drawMechanicalZone(ctx, building, zm, tone, camera, dpr, zLeft, zWidthPx, zTop, zBottom);
    }
    ctx.restore();
  }

  // Horizontal floor-to-floor slab / transom lines (interpolated accurately to sloped edges)
  const lineInset = Math.max(0.5, 1 / dpr);
  if (building.floors.length > 1) {
    ctx.save();
    ctx.strokeStyle = flags.crispFloorLines ? tone.stroke : tone.floorLine;
    ctx.globalAlpha = flags.crispFloorLines ? 0.62 : 1;
    ctx.lineWidth = flags.crispFloorLines ? Math.max(1, hairline * 1.2) : hairline;
    ctx.beginPath();

    for (let i = 0; i < building.floors.length; i++) {
      const fl = building.floors[i];
      if (fl.inIntegratedCrown) continue;
      if (!bh.isIntegrated && Math.abs(fl.yTop - building.height) < 0.08) continue;
      const sy = snapHalfDevicePx(worldToScreen(camera, building.x, fl.yTop).y, dpr);
      if (sy <= top + 1 || sy >= bottom - 1 || sy < -2 || sy > (flags.viewportH || 2000) + 2) continue;
      const flLeftWorld = fl.topLeft ?? fl.xLeft ?? building.x;
      const flRightWorld = fl.topRight ?? fl.xRight ?? (building.x + building.width);
      const flL = stepped
        ? snapDevicePx(worldToScreen(camera, flLeftWorld, 0).x, dpr) + lineInset
        : left + lineInset;
      const flR = stepped
        ? snapDevicePx(worldToScreen(camera, flRightWorld, 0).x, dpr) - lineInset
        : right - lineInset;
      if (flR <= flL) continue;
      ctx.moveTo(flL, sy);
      ctx.lineTo(flR, sy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Per-zone structural divider bars + legacy building-level fallback
  const hasPerZoneDividers = building.zoneMetrics.some((z) => z.dividerMode && z.dividerMode !== 'none');
  if (hasPerZoneDividers) {
    for (const zm of building.zoneMetrics) {
      const mode = zm.dividerMode || 'none';
      if (mode === 'none') continue;
      const edges = [];
      if (mode === 'top' || mode === 'both') edges.push(zm.yTop);
      if (mode === 'bottom' || mode === 'both') edges.push(zm.yBottom);
      for (const elev of edges) {
        if (elev <= 0.1 || Math.abs(elev - building.height) < 0.08) continue;
        const sy = worldToScreen(camera, building.x, elev).y;
        if (sy <= top + 1 || sy >= bottom - 1) continue;
        const span = getZoneSpanAtY(zm, elev);
        const divL = snapDevicePx(worldToScreen(camera, span.xLeft, elev).x, dpr);
        const divR = snapDevicePx(worldToScreen(camera, span.xRight, elev).x, dpr);
        const isMech = zm.kind === 'mechanical';
        const isLobby = zm.kind === 'lobby';
        drawDividerLine(
          ctx,
          divL,
          divR,
          snapHalfDevicePx(sy, dpr),
          isMech ? tone.mechLine : isLobby ? tone.lobbyLine : 'rgba(42, 60, 80, 0.62)',
          isMech || isLobby ? Math.max(1.25, 1.2 * camera.zoom * 0.85) : Math.max(1.1, hairline * 1.5)
        );
      }
    }
  } else if (building.showZoneDividers) {
    for (let zi = 0; zi < building.zoneMetrics.length - 1; zi++) {
      const lower = building.zoneMetrics[zi];
      const upper = building.zoneMetrics[zi + 1];
      const sy = worldToScreen(camera, building.x, lower.yTop).y;
      if (sy <= top + 1 || sy >= bottom - 1) continue;
      const lb = getZoneScreenPoly(lower, building, camera, dpr);
      const ub = getZoneScreenPoly(upper, building, camera, dpr);
      const isMechBorder = lower.kind === 'mechanical' || upper.kind === 'mechanical';
      const isLobbyBorder = lower.kind === 'lobby' || upper.kind === 'lobby';
      drawDividerLine(
        ctx,
        Math.min(lb.topLeft, ub.baseLeft),
        Math.max(lb.topRight, ub.baseRight),
        snapHalfDevicePx(sy, dpr),
        isMechBorder ? tone.mechLine : isLobbyBorder ? tone.lobbyLine : 'rgba(42, 60, 80, 0.56)',
        isMechBorder || isLobbyBorder
          ? Math.max(1.25, 1.2 * camera.zoom * 0.85)
          : Math.max(1.0, hairline * 1.4)
      );
    }
  }

  // Compulsory Roof Bulkhead (or Integrated Equilateral Crown)
  drawRoofBulkhead(ctx, building, tone, camera, dpr, flags);

  // Crisp outer architectural silhouette border (exterior perimeter only — no compulsory interior zone dividers)
  ctx.save();
  ctx.strokeStyle = tone.stroke;
  ctx.lineWidth = 1;
  if (stepped) {
    const boxes = getZoneBoxesForBuilding(building, camera, dpr, bh);
    strokeSteppedSilhouette(ctx, boxes, dpr, {
      omitTopEdge: bh.isIntegrated && bh.integratedFloors > 0,
    });
  } else {
    strokeSnappedRect(ctx, left, top, widthPx, heightPx, dpr);
  }
  ctx.restore();
}

/**
 * Pure helper: computes exterior perimeter line segments for stacked zone rectangles or trapezoids
 * (ordered bottom-to-top) so adjacent zones of equal or overlapping width never get
 * an unwanted compulsory horizontal divider line.
 */
export function computeSteppedSilhouetteSegments(boxes, { omitTopEdge = false } = {}) {
  const segments = [];
  const n = boxes.length;
  for (let i = 0; i < n; i++) {
    const cur = boxes[i];
    const bL = cur.baseLeft ?? cur.left;
    const bR = cur.baseRight ?? cur.right;
    const tL = cur.topLeft ?? cur.left;
    const tR = cur.topRight ?? cur.right;

    const below = i > 0 ? boxes[i - 1] : null;
    const above = i < n - 1 ? boxes[i + 1] : null;
    const belowTL = below ? (below.topLeft ?? below.left) : bL;
    const belowTR = below ? (below.topRight ?? below.right) : bR;
    const aboveBL = above ? (above.baseLeft ?? above.left) : tL;
    const aboveBR = above ? (above.baseRight ?? above.right) : tR;

    // Left & right side edges (vertical or sloped) are always exterior
    segments.push({ x1: bL, y1: cur.bottom, x2: tL, y2: cur.top });
    segments.push({ x1: bR, y1: cur.bottom, x2: tR, y2: cur.top });

    // Bottom horizontal edge: full ground base if i === 0, otherwise only exposed overhangs
    if (!below) {
      segments.push({ x1: bL, y1: cur.bottom, x2: bR, y2: cur.bottom });
    } else {
      if (bL < belowTL) {
        segments.push({ x1: bL, y1: cur.bottom, x2: Math.min(bR, belowTL), y2: cur.bottom });
      }
      if (bR > belowTR) {
        segments.push({ x1: Math.max(bL, belowTR), y1: cur.bottom, x2: bR, y2: cur.bottom });
      }
    }

    // Top horizontal edge: full roof if top zone (unless seamlessly integrated crown), else exposed setback ledges
    if (!above) {
      if (!omitTopEdge && tR - tL > 0.5) {
        segments.push({ x1: tL, y1: cur.top, x2: tR, y2: cur.top });
      }
    } else {
      if (tL < aboveBL) {
        segments.push({ x1: tL, y1: cur.top, x2: Math.min(tR, aboveBL), y2: cur.top });
      }
      if (tR > aboveBR) {
        segments.push({ x1: Math.max(tL, aboveBR), y1: cur.top, x2: tR, y2: cur.top });
      }
    }
  }
  return segments;
}

function strokeSteppedSilhouette(ctx, boxes, dpr, options = {}) {
  const segments = computeSteppedSilhouetteSegments(boxes, options);
  if (segments.length === 0) return;
  ctx.beginPath();
  for (const s of segments) {
    if (s.x1 === s.x2) {
      const sx = snapHalfDevicePx(s.x1, dpr);
      ctx.moveTo(sx, s.y1);
      ctx.lineTo(sx, s.y2);
    } else if (s.y1 === s.y2) {
      const sy = snapHalfDevicePx(s.y1, dpr);
      ctx.moveTo(s.x1, sy);
      ctx.lineTo(s.x2, sy);
    } else {
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
    }
  }
  ctx.stroke();
}

export function drawBuildingOutlineOverlay(ctx, building, camera, dpr, color, lineWidth) {
  const bl = worldToScreen(camera, building.x, 0);
  const tr = worldToScreen(camera, building.x + building.width, building.height);
  const left = snapDevicePx(bl.x, dpr);
  const right = snapDevicePx(tr.x, dpr);
  const bottom = snapDevicePx(bl.y, dpr);
  const top = snapDevicePx(tr.y, dpr);
  const stepped = hasSteppedMassing(building);
  const bh = getBulkheadRect(building);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  if (stepped) {
    const boxes = getZoneBoxesForBuilding(building, camera, dpr, bh);
    strokeSteppedSilhouette(ctx, boxes, dpr, {
      omitTopEdge: bh.isIntegrated && bh.integratedFloors > 0,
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

  const bhPoly = getBulkheadScreenPoly(bh, camera, dpr);
  ctx.lineWidth = Math.max(1.35, lineWidth - 0.25);
  if (bh.isIntegrated) {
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
