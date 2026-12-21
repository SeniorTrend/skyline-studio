import type { Building, ZoneKind } from '../types/domain.js';

const kinds: Record<ZoneKind, string> = { lobby: 'Lobby', occupied: 'Occupied', mechanical: 'Mechanical' };

export function zoneSummaries(building: Pick<Building, 'zoneGeometries'>) {
  let lastFloor = 0;
  // Floor numbering follows the resolved stack. Reverse only the presentation order.
  return building.zoneGeometries.map(zone => {
    const firstFloor = lastFloor + 1;
    lastFloor += zone.floors;
    const floors = firstFloor === lastFloor ? 'Floor ' + firstFloor : 'Floors ' + firstFloor + '–' + lastFloor;
    const kind = kinds[zone.kind];
    const name = zone.label === kind ? kind : zone.label + ' · ' + kind;
    const elevation = Number(zone.yBottom.toFixed(1)) + '–' + Number(zone.yTop.toFixed(1)) + ' m';
    return { key: zone.key, name, floors, elevation, kind: zone.kind };
  }).reverse();
}
