// Canvas 2D building massing, mechanical zones, dividers, roof bulkheads, and outline overlays.

import { getTone, resolveHighContrastTone } from '../palettes.js';
import { getBulkheadRect, getZoneSpanAtY } from '../buildingGeometry.js';
import { worldToScreen } from '../camera.js';
import { snapDevicePx, snapHalfDevicePx, strokeSnappedRect } from './canvasPrimitives.js';

function drawMechanicalZone(ctx, building, zoneGeometry, tone, camera, dpr, left, widthPx, zoneTop, zoneBottom) {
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

function getBulkheadScreenPoly(bulkhead, camera, dpr) {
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

function drawRoofBulkhead(ctx, building, tone, camera, dpr, flags) {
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
  ctx.fillStyle = bhGrad;
  ctx.fillRect(left, top, w, h);

  drawBulkheadVents();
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

function resolveBuildingTone(toneKey, flags) {
  if (!flags?.highContrast) return getTone(toneKey);
  return resolveHighContrastTone(toneKey, { isDusk: Boolean(flags.isDusk) });
}

function dividerColor(tone, mechanical, lobby, fallback) {
  if (mechanical) return tone.mechLine;
  return lobby ? tone.lobbyLine : fallback;
}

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

function hasSteppedMassing(building) {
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

function getZoneBoxesForBuilding(building, camera, dpr, bulkhead) {
  const zoneGeometries = building.zoneGeometries || [];
  return zoneGeometries.map((zoneGeometry, zoneIndex) => {
    const clipTop =
      bulkhead?.isIntegrated && zoneIndex === zoneGeometries.length - 1 && bulkhead.yBottom < zoneGeometry.yTop
        ? bulkhead.yBottom
        : null;
    return getZoneScreenPoly(zoneGeometry, building, camera, dpr, clipTop);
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
  const bulkhead = getBulkheadRect(building);

  // Subtle ground-contact shadow directly below 0 m datum (anchored to ground-floor zone)
  const groundZoneGeometry = building.zoneGeometries[0];
  const groundBox = groundZoneGeometry
    ? getZoneScreenPoly(groundZoneGeometry, building, camera, dpr)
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
    const polys = getZoneBoxesForBuilding(building, camera, dpr, bulkhead);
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

  drawIlluminatedFloors();

  drawZoneBands();

  drawFloorLines();

  drawStructuralDividers();

  // Compulsory Roof Bulkhead (or Integrated Equilateral Crown)
  drawRoofBulkhead(ctx, building, tone, camera, dpr, flags);

  // Crisp outer architectural silhouette border (exterior perimeter only — no compulsory interior zone dividers)
  ctx.save();
  ctx.strokeStyle = tone.stroke;
  ctx.lineWidth = 1;
  if (stepped) {
    const boxes = getZoneBoxesForBuilding(building, camera, dpr, bulkhead);
    strokeSteppedSilhouette(ctx, boxes, dpr, {
      omitTopEdge: bulkhead.isIntegrated && bulkhead.integratedFloors > 0,
    });
  } else {
    strokeSnappedRect(ctx, left, top, widthPx, heightPx, dpr);
  }
  ctx.restore();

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
      const clipTop =
        bulkhead.isIntegrated && zoneIndex === building.zoneGeometries.length - 1 && bulkhead.yBottom < zoneGeometry.yTop
          ? bulkhead.yBottom
          : null;
      const zoneBox = getZoneScreenPoly(zoneGeometry, building, camera, dpr, clipTop);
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

      if (zoneGeometry.kind === 'lobby') {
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
      const lb = getZoneScreenPoly(lower, building, camera, dpr);
      const ub = getZoneScreenPoly(upper, building, camera, dpr);
      const isMechBorder = lower.kind === 'mechanical' || upper.kind === 'mechanical';
      const isLobbyBorder = lower.kind === 'lobby' || upper.kind === 'lobby';
      drawDividerLine(
        ctx,
        Math.min(lb.topLeft, ub.baseLeft),
        Math.max(lb.topRight, ub.baseRight),
        snapHalfDevicePx(screenY, dpr),
        dividerColor(tone, isMechBorder, isLobbyBorder, 'rgba(42, 60, 80, 0.56)'),
        isMechBorder || isLobbyBorder
          ? Math.max(1.25, 1.2 * camera.zoom * 0.85)
          : Math.max(1.0, hairline * 1.4)
      );
    }
  }

  function drawStructuralDividers() {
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
  }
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
    appendExteriorEdges(i);
  }

  function appendExteriorEdges(i) {
    const cur = boxes[i];
    const baseLeft = cur.baseLeft ?? cur.left;
    const baseRight = cur.baseRight ?? cur.right;
    const topLeft = cur.topLeft ?? cur.left;
    const topRight = cur.topRight ?? cur.right;

    const below = boxes[i - 1];
    const above = boxes[i + 1];
    const belowTopLeft = below?.topLeft ?? below?.left;
    const belowTopRight = below?.topRight ?? below?.right;
    const aboveBaseLeft = above?.baseLeft ?? above?.left;
    const aboveBaseRight = above?.baseRight ?? above?.right;

    // Left & right side edges (vertical or sloped) are always exterior
    segments.push({ x1: baseLeft, y1: cur.bottom, x2: topLeft, y2: cur.top });
    segments.push({ x1: baseRight, y1: cur.bottom, x2: topRight, y2: cur.top });

    // Bottom horizontal edge: full ground base if i === 0, otherwise only exposed overhangs
    if (!below) {
      segments.push({ x1: baseLeft, y1: cur.bottom, x2: baseRight, y2: cur.bottom });
    } else {
      if (baseLeft < belowTopLeft) {
        segments.push({ x1: baseLeft, y1: cur.bottom, x2: Math.min(baseRight, belowTopLeft), y2: cur.bottom });
      }
      if (baseRight > belowTopRight) {
        segments.push({ x1: Math.max(baseLeft, belowTopRight), y1: cur.bottom, x2: baseRight, y2: cur.bottom });
      }
    }

    // Top horizontal edge: full roof if top zone (unless seamlessly integrated crown), else exposed setback ledges
    if (!above) {
      if (!omitTopEdge && topRight - topLeft > 0.5) {
        segments.push({ x1: topLeft, y1: cur.top, x2: topRight, y2: cur.top });
      }
    } else {
      if (topLeft < aboveBaseLeft) {
        segments.push({ x1: topLeft, y1: cur.top, x2: Math.min(topRight, aboveBaseLeft), y2: cur.top });
      }
      if (topRight > aboveBaseRight) {
        segments.push({ x1: Math.max(topLeft, aboveBaseRight), y1: cur.top, x2: topRight, y2: cur.top });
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
    strokeSteppedSilhouette(ctx, boxes, dpr, {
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
