import type { ZoneGeometry } from '../types/domain.js';
import type { ScreenBounds, ScreenProfile, ZoneBox } from '../types/render.js';

type SilhouetteBox = ScreenBounds & Partial<ScreenProfile>;
type Edge = { x1: number, x2: number, y1: number, y2: number };

type ProjectedSpan = ScreenProfile & Pick<ScreenBounds, 'top' | 'bottom'>;

export function zoneBox(span: ProjectedSpan): ZoneBox {
  const left = Math.min(span.baseLeft, span.topLeft);
  const right = Math.max(span.baseRight, span.topRight);
  return {
    ...span, left, right,
    widthPx: Math.max(2, right - left),
    heightPx: Math.max(1, span.bottom - span.top),
    isTapered: span.topLeft !== span.baseLeft || span.topRight !== span.baseRight,
  };
}

// Paint a continuous wall once. Keep the individual boxes for the floor
// details, mechanical bands and editing overlays.
export function mergeTaperProfiles(zones: readonly ZoneGeometry[], boxes: readonly ProjectedSpan[]) {
  const profiles: ZoneBox[] = [];
  for (let i = 0; i < boxes.length; i++) {
    const first = boxes[i];
    const start = zones[i].taperStartIndex;
    if (start != null) {
      while (i + 1 < boxes.length && zones[i + 1].taperStartIndex === start) i++;
    }
    const last = boxes[i];
    profiles.push(zoneBox({
      baseLeft: first.baseLeft, baseRight: first.baseRight, bottom: first.bottom,
      topLeft: last.topLeft, topRight: last.topRight, top: last.top,
    }));
  }
  return profiles;
}

/**
 * Pure helper: computes exterior perimeter line segments for stacked zone rectangles or trapezoids
 * (ordered bottom-to-top) so adjacent zones of equal or overlapping width never get
 * an unwanted compulsory horizontal divider line.
 */
export function computeSteppedSilhouetteSegments(
  boxes: readonly SilhouetteBox[], { omitTopEdge = false } = {}
): Edge[] {
  const segments: Edge[] = [];
  const n = boxes.length;
  for (let i = 0; i < n; i++) {
    appendExteriorEdges(i);
  }

  function appendExteriorEdges(i: number) {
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
