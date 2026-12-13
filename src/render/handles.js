// @ts-check
/** @import { Building, ZoneGeometry } from '../types/domain.js' */
/** @import { Camera } from '../types/view.js' */
/** @typedef {import('../types/interaction.js').Point & {kind: import('../types/interaction.js').HandleKind, cursor: string}} Handle */
// Pure building handle geometry, hit-testing, and architectural summary formatting.

import { worldToScreen } from '../camera.js';

/**
 * Computes screen-space handle positions for a selected building.
 * Shared between renderer and pointer interaction hit-testing.
 * @param {Building} building
 * @param {Camera} camera
 * @returns {{roof: Handle, left: Handle, right: Handle, lobby: Handle | null}}
 */
export function getBuildingHandles(building, camera) {
  const bottomLeft = worldToScreen(camera, building.x, 0);
  const topRight = worldToScreen(camera, building.x + building.width, building.height);

  const left = bottomLeft.x;
  const right = topRight.x;
  const top = topRight.y;
  const bottom = bottomLeft.y;
  // Side handles resize the site. Vertical handles belong to the actual zone tops.
  /** @param {ZoneGeometry | undefined} zone */
  const topCenterX = zone => {
    if (!zone) return (left + right) / 2;
    return worldToScreen(camera, (zone.topLeft + zone.topRight) / 2, zone.yTop).x;
  };
  const midY = (top + bottom) / 2;

  const firstZone = building.zoneGeometries?.[0];
  /** @type {Handle | null} */
  const lobbyHandle =
    firstZone && firstZone.kind === 'lobby'
      ? {
          kind: 'resize-lobby',
          x: topCenterX(firstZone),
          y: worldToScreen(camera, building.x + building.width / 2, firstZone.yTop).y,
          cursor: 'ns-resize',
        }
      : null;

  return {
    roof: { kind: 'resize-height', x: topCenterX(building.zoneGeometries?.at(-1)), y: top, cursor: 'ns-resize' },
    left: { kind: 'resize-width-left', x: left, y: midY, cursor: 'ew-resize' },
    right: { kind: 'resize-width-right', x: right, y: midY, cursor: 'ew-resize' },
    lobby: lobbyHandle,
  };
}

/**
 * @param {Building | null} building
 * @param {Camera} camera
 * @param {number} screenX
 * @param {number} screenY
 */
export function hitTestHandles(building, camera, screenX, screenY, hitRadius = 11) {
  if (!building) return null;
  const handles = getBuildingHandles(building, camera);
  const order = [handles.roof, handles.left, handles.right, handles.lobby].filter(handle => handle !== null);
  for (const handle of order) {
    const dx = screenX - handle.x;
    const dy = screenY - handle.y;
    if (dx * dx + dy * dy <= hitRadius * hitRadius) {
      return handle;
    }
  }
  return null;
}

/** @param {Building} building */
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
