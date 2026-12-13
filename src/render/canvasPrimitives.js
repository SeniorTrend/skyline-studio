// @ts-check
// Low-level Canvas 2D pixel-snapping primitives, rounded rect helper, and offscreen scene cache.

/** @param {number} cssCoord @param {number} dpr */
export function snapHalfDevicePx(cssCoord, dpr) {
  return (Math.round(cssCoord * dpr) + 0.5) / dpr;
}

/** @param {number} cssCoord @param {number} dpr */
export function snapDevicePx(cssCoord, dpr) {
  return Math.round(cssCoord * dpr) / dpr;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
export function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} left
 * @param {number} top
 * @param {number} widthPx
 * @param {number} heightPx
 * @param {number} dpr
 */
export function strokeSnappedRect(ctx, left, top, widthPx, heightPx, dpr) {
  ctx.strokeRect(
    snapHalfDevicePx(left, dpr),
    snapHalfDevicePx(top, dpr),
    Math.max(1, snapDevicePx(widthPx, dpr) - 1 / dpr),
    Math.max(1, snapDevicePx(heightPx, dpr) - 1 / dpr)
  );
}

function createBrowserCanvas() {
  return typeof document === 'undefined' ? null : document.createElement('canvas');
}

/**
 * Encapsulated offscreen static scene cache so hover / ruler / FPS updates blit in <1ms
 * without re-stroking thousands of floor lines.
 */
export function createSceneCache({ createCanvas = createBrowserCanvas } = {}) {
  /** @type {HTMLCanvasElement | null} */
  let canvas = null;
  /** @type {CanvasRenderingContext2D | null} */
  let ctx = null;
  let lastKey = '';

  /** @param {number} pixelW @param {number} pixelH */
  function ensure(pixelW, pixelH) {
    if (!canvas) {
      canvas = createCanvas();
      if (!canvas) return null;
      ctx = canvas.getContext('2d');
    }
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
      lastKey = '';
    }
    return ctx;
  }

  return {
    getContext: ensure,
    getCanvas: () => canvas,
    isHit: /** @param {string} key */ (key) => key === lastKey,
    markKey: /** @param {string} key */ (key) => {
      lastKey = key;
    },
    invalidate: () => {
      lastKey = '';
    },
    clear: () => {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      canvas = null;
      ctx = null;
      lastKey = '';
    },
    getStats: () => {
      if (!canvas || !canvas.width || !canvas.height) {
        return { canvasCount: 0, estimatedBitmapBytes: 0 };
      }
      return {
        canvasCount: 1,
        estimatedBitmapBytes: canvas.width * canvas.height * 4,
      };
    },
  };
}

/**
 * Pool of offscreen canvases indexed by layer key (plus backdrop) for per-layer caching.
 */
export function createLayerCachePool({ createCanvas = createBrowserCanvas } = {}) {
  /** @type {Map<string, {canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, lastKey: string}>} */
  const entries = new Map();

  /** @param {string} layerKey @param {number} pixelW @param {number} pixelH */
  function getContext(layerKey, pixelW, pixelH) {
    let entry = entries.get(layerKey);
    if (!entry) {
      const canvas = createCanvas();
      if (!canvas) return null;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      entry = { canvas, ctx, lastKey: '' };
      entries.set(layerKey, entry);
    }
    if (entry.canvas.width !== pixelW || entry.canvas.height !== pixelH) {
      entry.canvas.width = pixelW;
      entry.canvas.height = pixelH;
      entry.lastKey = '';
    }
    return entry.ctx;
  }

  /** @param {string} layerKey */
  function getCanvas(layerKey) {
    return entries.get(layerKey)?.canvas || null;
  }

  /** @param {string} layerKey @param {string} key */
  function isHit(layerKey, key) {
    const entry = entries.get(layerKey);
    return Boolean(entry && entry.lastKey === key);
  }

  /** @param {string} layerKey @param {string} key */
  function markKey(layerKey, key) {
    const entry = entries.get(layerKey);
    if (entry) entry.lastKey = key;
  }

  /** @param {Set<string>} activeKeys */
  function pruneExcept(activeKeys) {
    for (const [layerKey, entry] of entries.entries()) {
      if (!activeKeys.has(layerKey)) {
        entry.canvas.width = 0;
        entry.canvas.height = 0;
        entries.delete(layerKey);
      }
    }
  }

  function clear() {
    for (const entry of entries.values()) {
      entry.canvas.width = 0;
      entry.canvas.height = 0;
    }
    entries.clear();
  }

  function getStats() {
    let canvasCount = 0;
    let estimatedBitmapBytes = 0;
    for (const entry of entries.values()) {
      if (entry.canvas && entry.canvas.width > 0 && entry.canvas.height > 0) {
        canvasCount += 1;
        estimatedBitmapBytes += entry.canvas.width * entry.canvas.height * 4;
      }
    }
    return { canvasCount, estimatedBitmapBytes };
  }

  return {
    getContext,
    getCanvas,
    isHit,
    markKey,
    pruneExcept,
    clear,
    getStats,
  };
}
