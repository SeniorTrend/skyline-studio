// Pure building handle geometry, hit-testing, and architectural summary formatting.

import { worldToScreen } from '../camera.js';

/**
 * Computes screen-space handle positions for a selected building.
 * Shared between renderer and pointer interaction hit-testing.
 */
export function getBuildingHandles(building, camera) {
  const bottomLeft = worldToScreen(camera, building.x, 0);
  const topRight = worldToScreen(camera, building.x + building.width, building.height);

  const left = bottomLeft.x;
  const right = topRight.x;
  const top = topRight.y;
  const bottom = bottomLeft.y;
  const midX = (left + right) / 2;
  const midY = (top + bottom) / 2;

  const firstZone = building.zoneGeometries?.[0];
  const lobbyHandle =
    firstZone && firstZone.kind === 'lobby'
      ? {
          kind: 'resize-lobby',
          x: midX,
          y: worldToScreen(camera, building.x + building.width / 2, firstZone.yTop).y,
          cursor: 'ns-resize',
        }
      : null;

  return {
    roof: { kind: 'resize-height', x: midX, y: top, cursor: 'ns-resize' },
    left: { kind: 'resize-width-left', x: left, y: midY, cursor: 'ew-resize' },
    right: { kind: 'resize-width-right', x: right, y: midY, cursor: 'ew-resize' },
    lobby: lobbyHandle,
  };
}

export function hitTestHandles(building, camera, screenX, screenY, hitRadius = 11) {
  if (!building) return null;
  const handles = getBuildingHandles(building, camera);
  const order = [handles.roof, handles.left, handles.right, handles.lobby].filter(Boolean);
  for (const handle of order) {
    const dx = screenX - handle.x;
    const dy = screenY - handle.y;
    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      return handle;
    }
  }
  return null;
}

export function formatBuildingSummary(building) {
  const totalFloors = building.floors.length;
  const mechFloors = building.floors.filter((f) => f.isMechanical).length;
  const occupiedZones = building.zones.filter((z) => z.kind === 'occupied');
  const lobbyZone = building.zones.find((z) => z.kind === 'lobby');

  if (building.zones.length === 2 && lobbyZone && occupiedZones.length === 1 && mechFloors === 0) {
    const occ = occupiedZones[0];
    return `Lobby ${lobbyZone.floorHeight} m + ${occ.floors} × ${occ.floorHeight} m`;
  }

  const zoneWord = building.zones.length === 1 ? 'zone' : 'zones';
  const floorWord = totalFloors === 1 ? 'floor' : 'floors';
  const mechTag = mechFloors > 0 ? ` · ${mechFloors} mechanical` : '';
  return `${building.zones.length} ${zoneWord} · ${totalFloors} ${floorWord}${mechTag}`;
}
