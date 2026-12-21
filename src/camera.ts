// Camera & 1:1 metric scale math.
// Default zoom = 1.0 => strictly 1 meter = 1 CSS pixel regardless of viewport aspect ratio.
// Supports smooth zoom from 1.0x up to 2.0x (1 m = 2 CSS px) anchored on cursor, plus panning.

import type { Camera } from './types/view.js';
import { CAMERA_LIMITS } from './constants.js';
import { clamp } from './math.js';

export { CAMERA_LIMITS };

export function createCamera(viewportWidth = 1280, viewportHeight = 720): Camera {
  return {
    zoom: CAMERA_LIMITS.DEFAULT_ZOOM, // CSS pixels per world meter
    // World meter coordinates shown at the canvas left (x = 0 px) and bottom (y = viewportHeight px)
    offsetX: 0,
    offsetY: -CAMERA_LIMITS.DEFAULT_GROUND_MARGIN_PX,
    viewportWidth,
    viewportHeight,
  };
}

export function setViewport(camera: Camera, width: number, height: number): Camera {
  return {
    ...camera,
    viewportWidth: Math.max(1, width),
    viewportHeight: Math.max(1, height),
  };
}

/**
 * Centers a building skyline horizontally at 1:1 scale (1 m = 1 CSS px),
 * accounting for left/right panels and any mobile bottom sheet.
 */
export function frameSkylineDefault(
  camera: Camera,
  bounds: { minX: number, maxX: number },
  rightInsetPx = 0,
  bottomInsetPx = 0,
  leftInsetPx = 0
): Camera {
  const zoom = CAMERA_LIMITS.DEFAULT_ZOOM;
  const totalLeft = CAMERA_LIMITS.RULER_WIDTH_PX + Math.max(0, leftInsetPx);
  const usableWidth = Math.max(180, camera.viewportWidth - totalLeft - Math.max(0, rightInsetPx));
  const skylineCenterWorldX = (bounds.minX + bounds.maxX) / 2;
  const targetScreenCenterX = totalLeft + usableWidth / 2;
  const offsetX = skylineCenterWorldX - targetScreenCenterX / zoom;
  const groundMargin = CAMERA_LIMITS.DEFAULT_GROUND_MARGIN_PX + Math.max(0, bottomInsetPx);
  const offsetY = -groundMargin / zoom;

  return {
    ...camera,
    zoom,
    offsetX,
    offsetY,
  };
}

export function worldToScreen(camera: Camera, worldX: number, worldY: number) {
  return {
    x: (worldX - camera.offsetX) * camera.zoom,
    y: camera.viewportHeight - (worldY - camera.offsetY) * camera.zoom,
  };
}

export function screenToWorld(camera: Camera, screenX: number, screenY: number) {
  return {
    x: camera.offsetX + screenX / camera.zoom,
    y: camera.offsetY + (camera.viewportHeight - screenY) / camera.zoom,
  };
}

/**
 * Clamps camera pan so the ground datum and horizontal corridor never vanish completely off-screen.
 */
export function clampCameraPan(camera: Camera, bottomInsetPx = 0): Camera {
  // Restrict lowest Y so users cannot drag endlessly below ground datum (0 m),
  // while still allowing enough margin for the scale bar (or mobile bottom sheet).
  const maxBelowGroundPx = Math.max(
    CAMERA_LIMITS.MIN_BELOW_GROUND_PX,
    CAMERA_LIMITS.DEFAULT_GROUND_MARGIN_PX + Math.max(0, bottomInsetPx) + CAMERA_LIMITS.BELOW_GROUND_SLACK_PX
  );
  const minOffsetY = -maxBelowGroundPx / camera.zoom;

  return {
    ...camera,
    offsetX: clamp(camera.offsetX, CAMERA_LIMITS.MIN_OFFSET_X, CAMERA_LIMITS.MAX_OFFSET_X),
    offsetY: clamp(camera.offsetY, minOffsetY, CAMERA_LIMITS.MAX_OFFSET_Y),
  };
}

/**
 * Zooms to targetZoom (clamped to [1.0, 2.0]) while holding the world coordinate
 * under (anchorScreenX, anchorScreenY) stationary on screen.
 */
export function zoomAtScreenPoint(
  camera: Camera, nextZoom: number, anchorScreenX: number, anchorScreenY: number, bottomInsetPx = 0
): Camera {
  const clampedZoom = clamp(nextZoom, CAMERA_LIMITS.MIN_ZOOM, CAMERA_LIMITS.MAX_ZOOM);
  const anchorWorld = screenToWorld(camera, anchorScreenX, anchorScreenY);

  const nextOffsetX = anchorWorld.x - anchorScreenX / clampedZoom;
  const nextOffsetY = anchorWorld.y - (camera.viewportHeight - anchorScreenY) / clampedZoom;

  return clampCameraPan(
    {
      ...camera,
      zoom: clampedZoom,
      offsetX: nextOffsetX,
      offsetY: nextOffsetY,
    },
    bottomInsetPx
  );
}

export function panByScreenDelta(camera: Camera, dxPx: number, dyPx: number, bottomInsetPx = 0): Camera {
  return clampCameraPan(
    {
      ...camera,
      offsetX: camera.offsetX - dxPx / camera.zoom,
      offsetY: camera.offsetY + dyPx / camera.zoom,
    },
    bottomInsetPx
  );
}

export function getVisibleWorldMetrics(camera: Camera) {
  return {
    widthMeters: camera.viewportWidth / camera.zoom,
    heightMeters: camera.viewportHeight / camera.zoom,
    pxPerMeter: camera.zoom,
    minWorldX: camera.offsetX,
    maxWorldX: camera.offsetX + camera.viewportWidth / camera.zoom,
    minWorldY: camera.offsetY,
    maxWorldY: camera.offsetY + camera.viewportHeight / camera.zoom,
  };
}
