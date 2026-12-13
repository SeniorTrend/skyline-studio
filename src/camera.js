// @ts-check
// Camera & 1:1 metric scale math.
// Default zoom = 1.0 => strictly 1 meter = 1 CSS pixel regardless of viewport aspect ratio.
// Supports smooth zoom from 1.0x up to 2.0x (1 m = 2 CSS px) anchored on cursor, plus panning.

import { CAMERA_LIMITS } from './constants.js';
import { clamp } from './math.js';

export { CAMERA_LIMITS };

/** @typedef {import('./types/view.js').Camera} Camera */

/**
 * @param {number} [viewportWidth]
 * @param {number} [viewportHeight]
 * @returns {Camera}
 */
export function createCamera(viewportWidth = 1280, viewportHeight = 720) {
  return {
    zoom: CAMERA_LIMITS.DEFAULT_ZOOM, // CSS pixels per world meter
    // World meter coordinates shown at the canvas left (x = 0 px) and bottom (y = viewportHeight px)
    offsetX: 0,
    offsetY: -CAMERA_LIMITS.DEFAULT_GROUND_MARGIN_PX,
    viewportWidth,
    viewportHeight,
  };
}

/**
 * @param {Camera} camera
 * @param {number} width
 * @param {number} height
 * @returns {Camera}
 */
export function setViewport(camera, width, height) {
  return {
    ...camera,
    viewportWidth: Math.max(1, width),
    viewportHeight: Math.max(1, height),
  };
}

/**
 * Centers a building skyline horizontally at 1:1 scale (1 m = 1 CSS px),
 * accounting for left/right panels and any mobile bottom sheet.
 * @param {Camera} camera
 * @param {{ minX: number, maxX: number }} bounds
 * @param {number} [rightInsetPx]
 * @param {number} [bottomInsetPx]
 * @param {number} [leftInsetPx]
 * @returns {Camera}
 */
export function frameSkylineDefault(
  camera,
  bounds,
  rightInsetPx = 0,
  bottomInsetPx = 0,
  leftInsetPx = 0
) {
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

/**
 * @param {Camera} camera
 * @param {number} worldX
 * @param {number} worldY
 */
export function worldToScreen(camera, worldX, worldY) {
  return {
    x: (worldX - camera.offsetX) * camera.zoom,
    y: camera.viewportHeight - (worldY - camera.offsetY) * camera.zoom,
  };
}

/**
 * @param {Camera} camera
 * @param {number} screenX
 * @param {number} screenY
 */
export function screenToWorld(camera, screenX, screenY) {
  return {
    x: camera.offsetX + screenX / camera.zoom,
    y: camera.offsetY + (camera.viewportHeight - screenY) / camera.zoom,
  };
}

/**
 * Clamps camera pan so the ground datum and horizontal corridor never vanish completely off-screen.
 * @param {Camera} camera
 * @param {number} [bottomInsetPx]
 * @returns {Camera}
 */
export function clampCameraPan(camera, bottomInsetPx = 0) {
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
 * @param {Camera} camera
 * @param {number} nextZoom
 * @param {number} anchorScreenX
 * @param {number} anchorScreenY
 * @param {number} [bottomInsetPx]
 * @returns {Camera}
 */
export function zoomAtScreenPoint(camera, nextZoom, anchorScreenX, anchorScreenY, bottomInsetPx = 0) {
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

/**
 * @param {Camera} camera
 * @param {number} dxPx
 * @param {number} dyPx
 * @param {number} [bottomInsetPx]
 * @returns {Camera}
 */
export function panByScreenDelta(camera, dxPx, dyPx, bottomInsetPx = 0) {
  return clampCameraPan(
    {
      ...camera,
      offsetX: camera.offsetX - dxPx / camera.zoom,
      offsetY: camera.offsetY + dyPx / camera.zoom,
    },
    bottomInsetPx
  );
}

/**
 * @param {Camera} camera
 */
export function getVisibleWorldMetrics(camera) {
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
