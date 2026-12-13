// @ts-check
// Pure math helpers for Tape-Measure / Dimension drafting and Reference Image Underlay (Trace Mode).
// Zero DOM dependencies so all geometry calculations are Node-testable.

import { clamp, roundTo } from '../math.js';

/**
 * Computes distance, deltas, and angle (0°–90° from horizontal) between two world points.
 * @param {import('../types/interaction.js').Point} startWorld
 * @param {import('../types/interaction.js').Point} endWorld
 * When `snapAngle` is true (e.g. Shift held), snaps the vector to the nearest 0°, 45°, or 90° increment.
 */
export function computeMeasurement(startWorld, endWorld, { snapAngle = false } = {}) {
  const startX = Number(startWorld?.x || 0);
  const startY = Number(startWorld?.y || 0);
  let endX = Number(endWorld?.x || 0);
  let endY = Number(endWorld?.y || 0);

  if (snapAngle) {
    const rawDx = endX - startX;
    const rawDy = endY - startY;
    const len = Math.hypot(rawDx, rawDy);
    if (len > 0.001) {
      const snappedRad = Math.round(Math.atan2(rawDy, rawDx) / (Math.PI / 4)) * (Math.PI / 4);
      endX = startX + len * Math.cos(snappedRad);
      endY = startY + len * Math.sin(snappedRad);
    }
  }

  const dx = roundTo(endX - startX, 1);
  const dy = roundTo(endY - startY, 1);
  const absDx = roundTo(Math.abs(endX - startX), 1);
  const absDy = roundTo(Math.abs(endY - startY), 1);
  const distance = roundTo(Math.hypot(endX - startX, endY - startY), 1);
  const angleDeg =
    distance > 0.05 ? roundTo((Math.atan2(absDy, absDx) * 180) / Math.PI, 1) : 0;

  return {
    start: { x: roundTo(startX, 2), y: roundTo(startY, 2) },
    end: { x: roundTo(endX, 2), y: roundTo(endY, 2) },
    dx,
    dy,
    absDx,
    absDy,
    distance,
    angleDeg,
  };
}

/**
 * Computes world-space rectangle `{ x, yBottom, width, height }` for a calibrated reference image underlay.
 */
/** @param {Partial<import('../types/render.js').ReferenceUnderlay>} underlay */
export function computeUnderlayWorldRect(underlay) {
  const natW = Math.max(1, Number(underlay?.naturalWidth || 100));
  const natH = Math.max(1, Number(underlay?.naturalHeight || 100));
  const height = clamp(Number(underlay?.heightMeters || 250), 10, 1500);
  const width = roundTo(height * (natW / natH), 2);
  const x = roundTo(Number(underlay?.offsetX || 0), 2);
  const yBottom = roundTo(Number(underlay?.offsetY || 0), 2);
  return { x, yBottom, width, height: roundTo(height, 2) };
}
