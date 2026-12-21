// @ts-check
import { getZoneSpanAtY } from '../buildingGeometry.js';

// Screen rows are facade details. They never generate slabs or change floor use.
/** @param {import('../types/domain.js').ZoneGeometry} zone */
export function getFacadeScreens(zone) {
  if (!zone.facadeScreen) return [];
  const rows = zone.floors * (zone.facadeScreen === 'double-louvres' ? 2 : 1);
  const pitch = zone.height / rows;
  return Array.from({ length: rows }, (_, index) => {
    const center = zone.yBottom + (index + 0.5) * pitch;
    const { xLeft, width } = getZoneSpanAtY(zone, center);
    return {
      x: xLeft + width * 0.1, width: width * 0.8,
      yTop: center + 0.25 * pitch, height: pitch * 0.5,
      opening: zone.facadeScreen === 'opening',
    };
  });
}
