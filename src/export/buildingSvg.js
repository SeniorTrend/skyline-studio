// @ts-check
/** @import {Building, ZoneGeometry} from '../types/domain.js' */
import { getFacadeScreens } from '../geometry/facadeScreens.js';
import { getTone, resolveHighContrastTone } from '../palettes.js';
import {
  computeStructureMetrics,
  getBulkheadRect,
  getZoneSpanAtY,
} from '../buildingGeometry.js';
import { computeSteppedSilhouetteSegments, mergeTaperProfiles } from '../geometry/silhouette.js';

/** @param {string} toneKey */
function resolveTone(toneKey, { highContrast = false, isDusk = false } = {}) {
  return highContrast ? resolveHighContrastTone(toneKey, { isDusk }) : getTone(toneKey);
}

/** @param {unknown} str */
function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** @param {number} n */
function fmt(n) {
  return Number(n).toFixed(2);
}

/**
 * Exports a single isolated building to crisp vector SVG at exact 1:1 metric scale (1 px/unit = 1 m).
 * Pure DOM-free builder (Node-testable).
 */
/** @param {Building} building */
export function exportBuildingToSvg(building, { highContrast = false, isDusk = false, paddingM = 16 } = {}) {
  if (!building) return '';
  const tone = resolveTone(building.tone, { highContrast, isDusk });
  const struct = computeStructureMetrics(building);
  const bulkhead = getBulkheadRect(building);

  const minX = Math.min(struct.bulkLeft, bulkhead.baseLeft ?? bulkhead.x, bulkhead.topLeft ?? bulkhead.x);
  const maxX = Math.max(struct.bulkRight, bulkhead.baseRight ?? (bulkhead.x + bulkhead.width), bulkhead.topRight ?? (bulkhead.x + bulkhead.width));
  const maxY = Math.max(building.totalHeight, building.height, bulkhead.yTop || 0);

  const originX = minX - paddingM;
  const svgW = Math.max(10, Math.ceil(maxX - minX + paddingM * 2));
  const svgH = Math.max(10, Math.ceil(maxY + paddingM * 2));
  const groundY = svgH - paddingM;

  /** @param {number} worldX */
  const toSvgX = (worldX) => worldX - originX;
  /** @param {number} wy */
  const toSvgY = (wy) => groundY - wy;

  const zoneGeometries = Array.isArray(building.zoneGeometries) ? building.zoneGeometries : [];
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

  const zonePolys = zoneGeometries.map((zoneGeometry, zoneIndex) => {
    const clipTopY = bulkhead.isIntegrated && zoneIndex === zoneGeometries.length - 1 && bulkhead.yBottom < zoneGeometry.yTop ? bulkhead.yBottom : zoneGeometry.yTop;
    const topSpan = clipTopY < zoneGeometry.yTop ? getZoneSpanAtY(zoneGeometry, clipTopY) : { xLeft: zoneGeometry.topLeft ?? zoneGeometry.xLeft, xRight: zoneGeometry.topRight ?? zoneGeometry.xRight };
    const baseLeft = toSvgX(zoneGeometry.baseLeft ?? zoneGeometry.xLeft);
    const baseRight = toSvgX(zoneGeometry.baseRight ?? zoneGeometry.xRight);
    const topLeft = toSvgX(topSpan.xLeft);
    const topRight = toSvgX(topSpan.xRight);
    const bot = toSvgY(zoneGeometry.yBottom);
    const top = toSvgY(clipTopY);
    defs.push(
      `<clipPath id="zoneClip-${zoneIndex}"><polygon points="${fmt(baseLeft)},${fmt(bot)} ${fmt(baseRight)},${fmt(bot)} ${fmt(topRight)},${fmt(top)} ${fmt(topLeft)},${fmt(top)}"/></clipPath>`
    );
    return {
      zoneGeometry, zoneIndex, baseLeft, baseRight, topLeft, topRight, bottom: bot, top,
      left: Math.min(baseLeft, topLeft), right: Math.max(baseRight, topRight),
    };
  });

  const parts = [];
  // Ground contact shadow
  if (zonePolys.length > 0) {
    const g0 = zonePolys[0];
    parts.push(
      `<rect x="${fmt(g0.baseLeft + 1)}" y="${fmt(groundY + 1)}" width="${fmt(Math.max(2, g0.baseRight - g0.baseLeft))}" height="2.5" fill="rgba(35,52,72,0.14)"/>`
    );
  }

  // Joined walls share a single fill and exterior edge across storeys.
  const masses = mergeTaperProfiles(zoneGeometries, zonePolys);
  for (const p of masses) {
    parts.push(
      `<polygon points="${fmt(p.baseLeft)},${fmt(p.bottom)} ${fmt(p.baseRight)},${fmt(p.bottom)} ${fmt(p.topRight)},${fmt(p.top)} ${fmt(p.topLeft)},${fmt(p.top)}" fill="url(#bodyGrad)"/>`
    );
  }

  // Lobby bays & mechanical zones inside clipped polygons
  for (const p of zonePolys) {
    const { zoneGeometry } = p;
    if (zoneGeometry.facadeScreen) {
      const rows = getFacadeScreens(zoneGeometry).map(row => {
        const color = row.opening ? tone.stroke : tone.mechBarFill;
        return `<rect x="${fmt(toSvgX(row.x))}" y="${fmt(toSvgY(row.yTop))}" width="${fmt(row.width)}" height="${fmt(row.height)}" fill="${escXml(color)}" opacity="${row.opening ? 1 : 0.68}"/>`;
      });
      parts.push(`<g clip-path="url(#zoneClip-${p.zoneIndex})">${rows.join('')}</g>`);
    } else if (zoneGeometry.kind === 'lobby') {
      appendLobby(p, zoneGeometry);
    } else if (zoneGeometry.kind === 'mechanical') {
      appendMechanicalBand(p, zoneGeometry);
    }
  }

  appendSlabs();

  appendBulkhead();

  // Exterior silhouette border
  const segments = computeSteppedSilhouetteSegments(masses, {
    omitTopEdge: bulkhead.isIntegrated && bulkhead.integratedFloors > 0,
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

  /** @param {typeof zonePolys[number]} p @param {ZoneGeometry} zoneGeometry */
  function appendLobby(p, zoneGeometry) {
    const zoneLeft = p.left;
    const zoneRight = p.right;
    const zoneWidth = Math.max(2, zoneRight - zoneLeft);
    const lobbyMeters = zoneGeometry.width || building.width;
    const bayCount = Math.floor(lobbyMeters / (lobbyMeters >= 48 ? 6.5 : 5.0));
    let mullions = '';
    if (bayCount >= 2) {
      for (let i = 1; i < bayCount; i++) {
        const mx = zoneLeft + (zoneWidth * i) / bayCount;
        mullions += `<line x1="${fmt(mx)}" y1="${fmt(p.top + 1)}" x2="${fmt(mx)}" y2="${fmt(p.bottom - 1)}" stroke="rgba(248,251,255,0.44)" stroke-width="0.9"/>`;
      }
    }
    parts.push(
      `<g clip-path="url(#zoneClip-${p.zoneIndex})">` +
        `<rect x="${fmt(zoneLeft)}" y="${fmt(p.top)}" width="${fmt(zoneWidth)}" height="${fmt(p.bottom - p.top)}" fill="${escXml(tone.lobbyFill)}" opacity="0.55"/>` +
        mullions +
        `</g>`
    );
  }

  /** @param {typeof zonePolys[number]} p @param {Extract<ZoneGeometry, {kind: 'mechanical'}>} zoneGeometry */
  function appendMechanicalBand(p, zoneGeometry) {
    const zoneLeft = p.left;
    const zoneRight = p.right;
    const zoneWidth = Math.max(2, zoneRight - zoneLeft);
    const zoneHeight = Math.max(2, p.bottom - p.top);
    const style = zoneGeometry.mechStyle || 'barcode';
    let inner = `<rect x="${fmt(zoneLeft)}" y="${fmt(p.top)}" width="${fmt(zoneWidth)}" height="${fmt(zoneHeight)}" fill="${escXml(tone.mechFill)}" opacity="0.55"/>`;
    if (style === 'barcode') {
      const facadeWidth = zoneGeometry.barcodeFacadeWidth ?? 3.0;
      const louverWidth = zoneGeometry.barcodeLouverWidth ?? 2.0;
      const cycleWidth = facadeWidth + louverWidth;
      const spanW = zoneWidth * (zoneGeometry.barcodeSpanRatio ?? 1.0);
      const spanLeft = zoneLeft + (zoneWidth - spanW) / 2;
      const spanRight = spanLeft + spanW;
      for (let x = spanLeft; x < spanRight; x += cycleWidth) {
        const w = Math.min(louverWidth, spanRight - x);
        if (w > 0.2) {
          inner += `<rect x="${fmt(x)}" y="${fmt(p.top)}" width="${fmt(w)}" height="${fmt(zoneHeight)}" fill="${escXml(tone.mechBarFill)}" opacity="0.72"/>`;
        }
      }
    } else if (style === 'bar') {
      const bw = Math.max(4, zoneWidth * (zoneGeometry.barWidthRatio ?? 0.58));
      const bx = zoneLeft + (zoneWidth - bw) / 2;
      const bhH = Math.max(2, zoneHeight * (zoneGeometry.barHeightRatio ?? 0.68));
      const by = p.top + (zoneHeight - bhH) / 2;
      inner += `<rect x="${fmt(bx)}" y="${fmt(by)}" width="${fmt(bw)}" height="${fmt(bhH)}" fill="${escXml(tone.mechBarFill)}" stroke="${escXml(tone.mechLine)}" stroke-width="0.9" opacity="0.85"/>`;
    }
    parts.push(`<g clip-path="url(#zoneClip-${p.zoneIndex})">${inner}</g>`);
  }

  function appendSlabs() {
    // Floor slab lines (outside integrated crown)
    const floorLines = [];
    for (const floor of building.floors || []) {
      if (floor.inIntegratedCrown) continue;
      if (!bulkhead.isIntegrated && Math.abs(floor.yTop - building.height) < 0.08) continue;
      const y = toSvgY(floor.yTop);
      const x1 = toSvgX(floor.topLeft ?? floor.xLeft ?? building.x) + 0.5;
      const x2 = toSvgX(floor.topRight ?? floor.xRight ?? building.x + building.width) - 0.5;
      if (x2 > x1) {
        floorLines.push(`<line x1="${fmt(x1)}" y1="${fmt(y)}" x2="${fmt(x2)}" y2="${fmt(y)}"/>`);
      }
    }
    if (floorLines.length > 0) {
      parts.push(`<g stroke="${escXml(tone.floorLine)}" stroke-width="0.8">${floorLines.join('')}</g>`);
    }
  }

  function appendBulkhead() {
    // Bulkhead / Integrated Equilateral Crown
    const bhBL = toSvgX(bulkhead.baseLeft ?? bulkhead.x);
    const bhBR = toSvgX(bulkhead.baseRight ?? bulkhead.x + bulkhead.width);
    const bhTL = toSvgX(bulkhead.topLeft ?? bulkhead.baseLeft ?? bulkhead.x);
    const bhTR = toSvgX(bulkhead.topRight ?? bulkhead.baseRight ?? bulkhead.x + bulkhead.width);
    const bhBot = toSvgY(bulkhead.yBottom);
    const bhTop = toSvgY(bulkhead.yTop);
    const bhPts = `${fmt(bhBL)},${fmt(bhBot)} ${fmt(bhBR)},${fmt(bhBot)} ${fmt(bhTR)},${fmt(bhTop)} ${fmt(bhTL)},${fmt(bhTop)}`;
    if (bulkhead.isIntegrated) {
      defs.push(`<clipPath id="bhCrownClip"><polygon points="${bhPts}"/></clipPath>`);
      let crownFloors = '';
      for (const floor of building.floors || []) {
        if (!floor.inIntegratedCrown) continue;
        const fy = toSvgY(floor.yTop);
        const fx1 = toSvgX(floor.topLeft ?? floor.xLeft);
        const fx2 = toSvgX(floor.topRight ?? floor.xRight);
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
        `<polygon points="${bhPts}" fill="${building.bulkhead.parapet ? escXml(tone.fill) : 'url(#bhGrad)'}" stroke="${escXml(tone.stroke)}" stroke-width="1"/>`
      );
    }
  }
}
