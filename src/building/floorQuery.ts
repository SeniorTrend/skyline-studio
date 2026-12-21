import type { Building } from '../types/domain.js';

// Match the Zones list. The first physical floor is 1/F, including the lobby.
// Take both edges from the resolved floor so tapers and integrated crowns agree with drawing.
export function describeFloor(building: Building, floorNumber: number) {
  if (!Number.isSafeInteger(floorNumber) || floorNumber < 1) {
    throw new RangeError('Floor number must be a positive integer.');
  }
  const floor = building.floors[floorNumber - 1];
  if (!floor) {
    throw new RangeError(`${building.name} has ${building.floors.length} floors. Cannot look up ${floorNumber}/F.`);
  }
  const zone = building.zones[floor.zoneIndex];
  return {
    buildingKey: building.key,
    buildingName: building.name,
    floorNumber,
    zoneKey: floor.zoneKey,
    zoneLabel: floor.zoneLabel,
    zoneKind: floor.zoneKind,
    ...(zone.unknownKind ? { unknownKind: zone.unknownKind } : {}),
    inIntegratedCrown: floor.inIntegratedCrown,
    units: 'm',
    yBottom: floor.yBottom,
    yTop: floor.yTop,
    height: floor.height,
    xLeft: floor.xLeft,
    xRight: floor.xRight,
    width: floor.width,
    topLeft: floor.topLeft,
    topRight: floor.topRight,
  };
}
