// @ts-check
/**
 * Pure helper: computes exterior perimeter line segments for stacked zone rectangles or trapezoids
 * (ordered bottom-to-top) so adjacent zones of equal or overlapping width never get
 * an unwanted compulsory horizontal divider line.
 */
/** @param {Array<import('../types/render.js').ScreenBounds & Partial<import('../types/render.js').ScreenProfile>>} boxes */
export function computeSteppedSilhouetteSegments(boxes, { omitTopEdge = false } = {}) {
  /** @type {{x1: number, x2: number, y1: number, y2: number}[]} */
  const segments = [];
  const n = boxes.length;
  for (let i = 0; i < n; i++) {
    appendExteriorEdges(i);
  }

  /** @param {number} i */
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
