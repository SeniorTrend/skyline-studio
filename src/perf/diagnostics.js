// @ts-check
import { getVisibleWorldMetrics } from '../camera.js';
import { getBulkheadRect } from '../buildingGeometry.js';
import { clamp } from '../math.js';

/** @typedef {ReturnType<typeof getVisibleWorldMetrics>} World */
/** @param {import('../types/domain.js').Building} building @param {World} world */
function intersectsView(building, world) {
  if (building.hidden || world.maxWorldY <= 0 || building.totalHeight <= world.minWorldY) return false;
  const { minWorldX, maxWorldX, minWorldY, maxWorldY } = world;
  for (const zone of building.zoneGeometries) {
    if (zone.yTop <= minWorldY || zone.yBottom >= maxWorldY) continue;
    if (zone.segments.some(span => span.xLeft < maxWorldX && span.xRight > minWorldX)) return true;
  }
  const roof = getBulkheadRect(building);
  return roof.yTop > minWorldY && roof.yBottom < maxWorldY
    && roof.x < maxWorldX && roof.x + roof.width > minWorldX;
}

/**
 * Counts include hidden objects in the document totals. View intersections and
 * actual paint calls differ because the renderer pads and caches the scene.
 * @param {import('../types/domain.js').Building[]} buildings
 * @param {import('../types/view.js').Camera} camera
 */
export function inspectSkyline(buildings, camera) {
  const world = getVisibleWorldMetrics(camera);
  let visible = 0;
  let zones = 0;
  let floors = 0;
  for (const building of buildings) {
    if (intersectsView(building, world)) visible++;
    zones += building.zones.length;
    floors += building.floors.length;
  }
  return { buildings: buildings.length, visible, zones, floors, world };
}

/**
 * @param {{x: number, y: number}} position
 * @param {{width: number, height: number}} panel
 * @param {{width: number, height: number}} stage
 */
export function fitDiagnostics(position, panel, stage) {
  return {
    x: Math.round(clamp(position.x, 4, Math.max(4, stage.width - panel.width - 4))),
    y: Math.round(clamp(position.y, 4, Math.max(4, stage.height - panel.height - 4))),
  };
}
