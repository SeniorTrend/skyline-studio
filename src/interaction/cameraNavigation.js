// @ts-check
/** @typedef {import('../types/view.js').Camera} Camera */
/** @typedef {{x: number, y: number}} Point */
// Pure camera gestures shared by standalone views and the editor.
// Coordinates are CSS pixels relative to the drawing surface.
import { panByScreenDelta, zoomAtScreenPoint } from '../camera.js';

export const CAMERA_GESTURES = Object.freeze({
  PANNING: 'PANNING',
  PINCHING: 'PINCHING',
});

/**
 * @param {number} pointerId
 * @param {Point} point
 */
export function startPan(pointerId, point, moved = false) {
  return {
    kind: CAMERA_GESTURES.PANNING,
    pointerId,
    startX: point.x,
    startY: point.y,
    lastX: point.x,
    lastY: point.y,
    moved,
  };
}

/**
 * @param {Camera} camera
 * @param {ReturnType<typeof startPan>} state
 * @param {Point} point
 */
export function movePan(camera, state, point, bottomInset = 0) {
  const dx = point.x - state.lastX;
  const dy = point.y - state.lastY;
  const moved = state.moved || Math.hypot(point.x - state.startX, point.y - state.startY) > 3;
  return {
    camera: panByScreenDelta(camera, dx, dy, bottomInset),
    state: { ...state, lastX: point.x, lastY: point.y, moved },
  };
}

/**
 * @param {Point} first
 * @param {Point} second
 */
export function startPinch(first, second) {
  return {
    kind: CAMERA_GESTURES.PINCHING,
    distance: Math.hypot(second.x - first.x, second.y - first.y),
    midX: (first.x + second.x) / 2,
    midY: (first.y + second.y) / 2,
  };
}

/**
 * @param {Camera} camera
 * @param {ReturnType<typeof startPinch>} previous
 * @param {Point} first
 * @param {Point} second
 */
export function movePinch(camera, previous, first, second, bottomInset = 0) {
  const state = startPinch(first, second);
  const { midX, midY, distance } = state;
  const panned = panByScreenDelta(camera, midX - previous.midX, midY - previous.midY, bottomInset);
  // Near-coincident fingers cause unstable ratios. Continue to pan until they separate.
  if (previous.distance <= 8 || distance <= 8) return { camera: panned, state };
  const zoom = panned.zoom * (distance / previous.distance);
  return { camera: zoomAtScreenPoint(panned, zoom, midX, midY, bottomInset), state };
}

/**
 * @param {Camera} camera
 * @param {Point} point
 * @param {number} deltaY
 * @param {boolean} ctrlKey
 */
export function zoomFromWheel(camera, point, deltaY, ctrlKey, bottomInset = 0) {
  const sensitivity = ctrlKey ? 0.008 : 0.0018;
  const zoom = camera.zoom * Math.exp(-deltaY * sensitivity);
  return zoomAtScreenPoint(camera, zoom, point.x, point.y, bottomInset);
}
