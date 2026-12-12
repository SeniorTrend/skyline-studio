// Visual Export module:
// - Building-only Export: PNG and Vector SVG at 1:1 metric scale (1 user unit / pixel = 1 meter)
// - Skyline Map Export: PNG-only full skyline elevation at 1:1 metric scale

import { getTone, resolveHighContrastTone } from '../palettes.js';
import {
  computeStructureMetrics,
  getBulkheadRect,
  getOrderedActiveLayers,
  getZoneSpanAtY,
} from '../buildingGeometry.js';
import { getLayerOrder } from '../buildingSchema.js';
import { getVisibleWorldMetrics, worldToScreen } from '../camera.js';
import { drawBuilding, computeSteppedSilhouetteSegments } from '../render/buildingRenderer.js';
import { drawElevationGrid, drawGroundPlane, drawSkyBackdrop } from '../render/environment.js';

function resolveTone(toneId, { highContrast = false, isDusk = false } = {}) {
  return highContrast ? resolveHighContrastTone(toneId, { isDusk }) : getTone(toneId);
}

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(n) {
  return Number(n).toFixed(2);
}

/**
 * Exports a single isolated building to crisp vector SVG at exact 1:1 metric scale (1 px/unit = 1 m).
 * Pure DOM-free builder (Node-testable).
 */
export function exportBuildingToSvg(building, { highContrast = false, isDusk = false, paddingM = 16 } = {}) {
  if (!building) return '';
  const tone = resolveTone(building.tone, { highContrast, isDusk });
  const struct = computeStructureMetrics(building);
  const bh = getBulkheadRect(building);

  const minX = Math.min(struct.bulkLeft, bh.baseLeft ?? bh.x, bh.topLeft ?? bh.x);
  const maxX = Math.max(struct.bulkRight, bh.baseRight ?? (bh.x + bh.width), bh.topRight ?? (bh.x + bh.width));
  const maxY = Math.max(building.totalHeight, building.height, bh.yTop || 0);

  const originX = minX - paddingM;
  const svgW = Math.max(10, Math.ceil(maxX - minX + paddingM * 2));
  const svgH = Math.max(10, Math.ceil(maxY + paddingM * 2));
  const groundY = svgH - paddingM;

  const toSvgX = (wx) => wx - originX;
  const toSvgY = (wy) => groundY - wy;

  const zms = Array.isArray(building.zoneMetrics) ? building.zoneMetrics : [];
  const defs = [
    `<linearGradient id="bodyGrad" x1="0" y1="0" x2="1" y2="0">` +
      `<stop offset="0%" stop-color="${escXml(tone.fill)}"/>` +
      `<stop offset="72%" stop-color="${escXml(tone.fill)}"/>` +
      `<stop offset="100%" stop-color="${escXml(tone.sideShade)}"/>` +
      `</linearGradient>`,
    `<linearGradient id="bhGrad" x1="0" y1="0" x2="1" y2="0">` +
      `<stop offset="0%" stop-color="${escXml(tone.sideShade)}"/>` +
      `<stop offset="68%" stop-color="${escXml(tone.sideShade)}"/>` +
      `<stop offset="100%" stop-color="${escXml(tone.mechFill)}"/>` +
      `</linearGradient>`,
  ];

  const zonePolys = zms.map((zm, zi) => {
    const clipTopY = bh.isIntegrated && zi === zms.length - 1 && bh.yBottom < zm.yTop ? bh.yBottom : zm.yTop;
    const topSpan = clipTopY < zm.yTop ? getZoneSpanAtY(zm, clipTopY) : { xLeft: zm.topLeft ?? zm.xLeft, xRight: zm.topRight ?? zm.xRight };
    const bL = toSvgX(zm.baseLeft ?? zm.xLeft);
    const bR = toSvgX(zm.baseRight ?? zm.xRight);
    const tL = toSvgX(topSpan.xLeft);
    const tR = toSvgX(topSpan.xRight);
    const bot = toSvgY(zm.yBottom);
    const top = toSvgY(clipTopY);
    defs.push(
      `<clipPath id="zoneClip-${zi}"><polygon points="${fmt(bL)},${fmt(bot)} ${fmt(bR)},${fmt(bot)} ${fmt(tR)},${fmt(top)} ${fmt(tL)},${fmt(top)}"/></clipPath>`
    );
    return { zm, zi, baseLeft: bL, baseRight: bR, topLeft: tL, topRight: tR, bottom: bot, top };
  });

  const parts = [];
  // Ground contact shadow
  if (zonePolys.length > 0) {
    const g0 = zonePolys[0];
    parts.push(
      `<rect x="${fmt(g0.baseLeft + 1)}" y="${fmt(groundY + 1)}" width="${fmt(Math.max(2, g0.baseRight - g0.baseLeft))}" height="2.5" fill="rgba(35,52,72,0.14)"/>`
    );
  }

  // Zone masses
  for (const p of zonePolys) {
    parts.push(
      `<polygon points="${fmt(p.baseLeft)},${fmt(p.bottom)} ${fmt(p.baseRight)},${fmt(p.bottom)} ${fmt(p.topRight)},${fmt(p.top)} ${fmt(p.topLeft)},${fmt(p.top)}" fill="url(#bodyGrad)"/>`
    );
  }

  // Lobby bays & mechanical zones inside clipped polygons
  for (const p of zonePolys) {
    const { zm } = p;
    if (zm.kind === 'lobby') {
      const zL = Math.min(p.baseLeft, p.topLeft);
      const zR = Math.max(p.baseRight, p.topRight);
      const zW = Math.max(2, zR - zL);
      const lobbyMeters = zm.width || building.width;
      const bayCount = Math.floor(lobbyMeters / (lobbyMeters >= 48 ? 6.5 : 5.0));
      let mullions = '';
      if (bayCount >= 2) {
        for (let i = 1; i < bayCount; i++) {
          const mx = zL + (zW * i) / bayCount;
          mullions += `<line x1="${fmt(mx)}" y1="${fmt(p.top + 1)}" x2="${fmt(mx)}" y2="${fmt(p.bottom - 1)}" stroke="rgba(248,251,255,0.44)" stroke-width="0.9"/>`;
        }
      }
      parts.push(
        `<g clip-path="url(#zoneClip-${p.zi})">` +
          `<rect x="${fmt(zL)}" y="${fmt(p.top)}" width="${fmt(zW)}" height="${fmt(p.bottom - p.top)}" fill="${escXml(tone.lobbyFill)}" opacity="0.55"/>` +
          mullions +
          `</g>`
      );
    } else if (zm.kind === 'mechanical') {
      const zL = Math.min(p.baseLeft, p.topLeft);
      const zR = Math.max(p.baseRight, p.topRight);
      const zW = Math.max(2, zR - zL);
      const zH = Math.max(2, p.bottom - p.top);
      const style = zm.mechStyle || 'barcode';
      let inner = `<rect x="${fmt(zL)}" y="${fmt(p.top)}" width="${fmt(zW)}" height="${fmt(zH)}" fill="${escXml(tone.mechFill)}" opacity="0.55"/>`;
      if (style === 'barcode') {
        const fw = zm.barcodeFacadeWidth ?? 3.0;
        const lw = zm.barcodeLouverWidth ?? 2.0;
        const cyc = fw + lw;
        const spanW = zW * (zm.barcodeSpanRatio ?? 1.0);
        const sL = zL + (zW - spanW) / 2;
        const sR = sL + spanW;
        for (let x = sL; x < sR; x += cyc) {
          const w = Math.min(lw, sR - x);
          if (w > 0.2) {
            inner += `<rect x="${fmt(x)}" y="${fmt(p.top)}" width="${fmt(w)}" height="${fmt(zH)}" fill="${escXml(tone.mechBarFill)}" opacity="0.72"/>`;
          }
        }
      } else if (style === 'bar') {
        const bw = Math.max(4, zW * (zm.barWidthRatio ?? 0.58));
        const bx = zL + (zW - bw) / 2;
        const bhH = Math.max(2, zH * (zm.barHeightRatio ?? 0.68));
        const by = p.top + (zH - bhH) / 2;
        inner += `<rect x="${fmt(bx)}" y="${fmt(by)}" width="${fmt(bw)}" height="${fmt(bhH)}" fill="${escXml(tone.mechBarFill)}" stroke="${escXml(tone.mechLine)}" stroke-width="0.9" opacity="0.85"/>`;
      }
      parts.push(`<g clip-path="url(#zoneClip-${p.zi})">${inner}</g>`);
    }
  }

  // Floor slab lines (outside integrated crown)
  const floorLines = [];
  for (const fl of building.floors || []) {
    if (fl.inIntegratedCrown) continue;
    if (!bh.isIntegrated && Math.abs(fl.yTop - building.height) < 0.08) continue;
    const y = toSvgY(fl.yTop);
    const x1 = toSvgX(fl.topLeft ?? fl.xLeft ?? building.x) + 0.5;
    const x2 = toSvgX(fl.topRight ?? fl.xRight ?? building.x + building.width) - 0.5;
    if (x2 > x1) {
      floorLines.push(`<line x1="${fmt(x1)}" y1="${fmt(y)}" x2="${fmt(x2)}" y2="${fmt(y)}"/>`);
    }
  }
  if (floorLines.length > 0) {
    parts.push(`<g stroke="${escXml(tone.floorLine)}" stroke-width="0.8">${floorLines.join('')}</g>`);
  }

  // Bulkhead / Integrated Equilateral Crown
  const bhBL = toSvgX(bh.baseLeft ?? bh.x);
  const bhBR = toSvgX(bh.baseRight ?? bh.x + bh.width);
  const bhTL = toSvgX(bh.topLeft ?? bh.baseLeft ?? bh.x);
  const bhTR = toSvgX(bh.topRight ?? bh.baseRight ?? bh.x + bh.width);
  const bhBot = toSvgY(bh.yBottom);
  const bhTop = toSvgY(bh.yTop);
  const bhPts = `${fmt(bhBL)},${fmt(bhBot)} ${fmt(bhBR)},${fmt(bhBot)} ${fmt(bhTR)},${fmt(bhTop)} ${fmt(bhTL)},${fmt(bhTop)}`;
  if (bh.isIntegrated) {
    defs.push(`<clipPath id="bhCrownClip"><polygon points="${bhPts}"/></clipPath>`);
    let crownFloors = '';
    for (const fl of building.floors || []) {
      if (!fl.inIntegratedCrown) continue;
      const fy = toSvgY(fl.yTop);
      const fx1 = toSvgX(fl.topLeft ?? fl.xLeft);
      const fx2 = toSvgX(fl.topRight ?? fl.xRight);
      if (fx2 > fx1) {
        crownFloors += `<line x1="${fmt(fx1)}" y1="${fmt(fy)}" x2="${fmt(fx2)}" y2="${fmt(fy)}" stroke="${escXml(tone.floorLine)}" stroke-width="0.8"/>`;
      }
    }
    parts.push(
      `<polygon points="${bhPts}" fill="url(#bodyGrad)"/>` +
        `<g clip-path="url(#bhCrownClip)">${crownFloors}</g>` +
        `<polyline points="${fmt(bhBL)},${fmt(bhBot)} ${fmt(bhTL)},${fmt(bhTop)} ${fmt(bhBR)},${fmt(bhBot)}" fill="none" stroke="${escXml(tone.stroke)}" stroke-width="1"/>`
    );
  } else {
    parts.push(
      `<polygon points="${bhPts}" fill="url(#bhGrad)" stroke="${escXml(tone.stroke)}" stroke-width="1"/>`
    );
  }

  // Exterior silhouette border
  const segments = computeSteppedSilhouetteSegments(zonePolys, {
    omitTopEdge: bh.isIntegrated && bh.integratedFloors > 0,
  });
  const pathD = segments.map((s) => `M${fmt(s.x1)} ${fmt(s.y1)} L${fmt(s.x2)} ${fmt(s.y2)}`).join(' ');
  if (pathD) {
    parts.push(`<path d="${pathD}" fill="none" stroke="${escXml(tone.stroke)}" stroke-width="1"/>`);
  }

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="${escXml(building.name)} 1:1 metric architectural elevation">\n` +
    `  <defs>${defs.join('')}</defs>\n` +
    `  ${parts.join('\n  ')}\n` +
    `</svg>\n`
  );
}

/**
 * Renders a single isolated building at exact 1:1 metric scale onto a transparent PNG Blob.
 */
export function exportBuildingToPngBlob(
  building,
  { highContrast = false, isDusk = false, crispFloorLines = false, paddingM = 16 } = {}
) {
  if (!building || typeof document === 'undefined') return Promise.resolve(null);
  const struct = computeStructureMetrics(building);
  const bh = getBulkheadRect(building);

  const minX = Math.min(struct.bulkLeft, bh.baseLeft ?? bh.x, bh.topLeft ?? bh.x);
  const maxX = Math.max(struct.bulkRight, bh.baseRight ?? (bh.x + bh.width), bh.topRight ?? (bh.x + bh.width));
  const maxY = Math.max(building.totalHeight, building.height, bh.yTop || 0);

  const width = Math.min(16384, Math.max(16, Math.ceil(maxX - minX + paddingM * 2)));
  const height = Math.min(16384, Math.max(16, Math.ceil(maxY + paddingM * 2)));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  const cam = {
    zoom: 1,
    offsetX: minX - paddingM,
    offsetY: -paddingM,
    viewportWidth: width,
    viewportHeight: height,
  };

  drawBuilding(ctx, building, cam, 1, 1, {
    isBackground: getLayerOrder(building.layer) === 0,
    fastMode: false,
    viewportH: height,
    isDusk,
    crispFloorLines,
    highContrast,
  });

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

/**
 * Exports the full skyline map at exact 1:1 metric scale as PNG only.
 */
export function exportSkylineMapToPngBlob(
  buildings,
  {
    backdrop = 'daylight',
    highContrast = false,
    crispFloorLines = false,
    paddingX = 40,
    paddingTop = 60,
    groundBand = 24,
  } = {}
) {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const visible = (Array.isArray(buildings) ? buildings : []).filter((b) => !b.hidden);
  let minX = 0;
  let maxX = 800;
  let maxH = 300;
  if (visible.length > 0) {
    minX = Math.min(...visible.map((b) => b.x));
    maxX = Math.max(...visible.map((b) => b.x + b.width));
    maxH = Math.max(...visible.map((b) => b.totalHeight));
  }

  const rawW = Math.ceil(maxX - minX + paddingX * 2);
  const rawH = Math.ceil(maxH + paddingTop + groundBand);
  const MAX_DIM = 16384;
  const width = Math.max(320, Math.min(MAX_DIM, rawW));
  const height = Math.max(240, Math.min(MAX_DIM, rawH));
  const clamped = rawW > MAX_DIM || rawH > MAX_DIM;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  const cam = {
    zoom: 1,
    offsetX: minX - paddingX,
    offsetY: -groundBand,
    viewportWidth: width,
    viewportHeight: height,
  };
  const isDusk = backdrop === 'dusk';
  const metrics = getVisibleWorldMetrics(cam);
  const groundY = worldToScreen(cam, 0, 0).y;

  drawSkyBackdrop(ctx, width, height, cam, groundY, isDusk);
  drawElevationGrid(ctx, width, height, cam, metrics, 1, isDusk);
  drawGroundPlane(ctx, width, height, cam, metrics, groundY, 1, isDusk);

  const orderedLayers = getOrderedActiveLayers(visible);
  for (const passLayer of orderedLayers) {
    const isBackground = getLayerOrder(passLayer) === 0;
    for (const b of visible) {
      if (b.layer !== passLayer) continue;
      drawBuilding(ctx, b, cam, 1, 1, {
        isBackground,
        fastMode: visible.length >= 35,
        viewportH: height,
        isDusk,
        crispFloorLines,
        highContrast,
      });
    }
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve({ blob, width, height, clamped }), 'image/png');
  });
}
