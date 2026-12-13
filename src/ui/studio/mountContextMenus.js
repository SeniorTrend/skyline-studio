// @ts-check
import { requiredElement } from '../controls.js';
import { createContextMenuController } from '../contextMenu.js';

/**
 * @param {Pick<import('../../types/controllers.js').StudioServices,
 *   'scope' | 'store' | 'commands' | 'buildings' | 'camera'
 *   | 'exports' | 'panelState' | 'getWindows' | 'selectBuilding' | 'addInheritedZoneToBuilding'
 *   | 'openSettings' | 'markBuildingsChanged' | 'syncAllViews' | 'persistActiveNow' | 'announce'>} options
 */
export function mountContextMenus({
  scope, store, commands, buildings, camera, exports, panelState, getWindows, selectBuilding,
  addInheritedZoneToBuilding, openSettings, markBuildingsChanged, syncAllViews,
  persistActiveNow, announce,
}) {
  const { addBuildingAt, cutBuildingByKey, copyBuildingByKey, pasteBuildingFromClipboard,
    duplicateBuildingByKey, removeBuildingByKey, rerollBuilding } = buildings;
  const { applyZoom, reframeDefault } = camera;
  const { exportSelectedBuildingPng, exportSelectedBuildingSvg } = exports;
  const contextMenu = createContextMenuController(requiredElement('canvas-context-menu'));

  /** @param {import('../../types/domain.js').Building} building @param {number} clientX @param {number} clientY */
  function openBuildingContextMenu(building, clientX, clientY) {
    const { canEdit, canDuplicate, canPaste } = commands.getSelectionAvailability(building.key);
    const nextLayer = building.layer === 'foreground' ? 'background' : 'foreground';
    contextMenu.open({
      clientX,
      clientY,
      header: `${building.name} · ${Math.round(building.height)}m`,
      items: [
        {
          label: 'Edit Building',
          icon: 'pencil',
          action: () => selectBuilding(building.key, { ensureVisible: true, openEditor: true }),
        },
        {
          label: 'Center in View',
          icon: 'crosshair',
          action: () => camera.centerBuilding(building),
        },
        {
          label: nextLayer === 'background' ? 'Move to Background' : 'Move to Foreground',
          disabled: !canEdit,
          icon: 'layers',
          action: () => {
            const cur = store.getByKey(building.key);
            if (cur?.locked) {
              announce(`${cur.name} is locked. Unlock it before moving layers.`);
              return;
            }
            store.update(building.key, { layer: nextLayer, userEdited: true });
            markBuildingsChanged({ label: `Move ${building.name} Layer` });
            syncAllViews();
          },
        },
        { type: 'divider' },
        {
          label: 'Cut',
          disabled: !canEdit,
          icon: 'scissors',
          shortcut: 'Ctrl+X',
          action: () => cutBuildingByKey(building.key),
        },
        {
          label: 'Copy',
          icon: 'copy',
          shortcut: 'Ctrl+C',
          action: () => copyBuildingByKey(building.key),
        },
        {
          label: 'Paste Beside',
          icon: 'clipboard-paste',
          shortcut: 'Ctrl+V',
          disabled: !canPaste,
          action: () => pasteBuildingFromClipboard(building.x + building.width + 24),
        },
        {
          label: 'Duplicate',
          icon: 'copy-plus',
          disabled: !canDuplicate,
          action: () => duplicateBuildingByKey(building.key),
        },
        { type: 'divider' },
        {
          label: 'Add Occupied Zone',
          disabled: !canEdit,
          icon: 'plus-square',
          action: () => {
            addInheritedZoneToBuilding(building.key, 'occupied');
            selectBuilding(building.key, { openEditor: true });
          },
        },
        {
          label: 'Add Mechanical Floor',
          disabled: !canEdit,
          icon: 'sliders-horizontal',
          action: () => {
            addInheritedZoneToBuilding(building.key, 'mechanical');
            selectBuilding(building.key, { openEditor: true });
          },
        },
        {
          label: 'Reroll Name',
          disabled: !canEdit,
          icon: 'refresh-cw',
          action: () => rerollBuilding(building.key),
        },
        { type: 'divider' },
        {
          label: 'Export Building (PNG 1:1)',
          icon: 'file-image',
          action: () => exportSelectedBuildingPng(building),
        },
        {
          label: 'Export Building (SVG 1:1)',
          icon: 'file-code',
          action: () => exportSelectedBuildingSvg(building),
        },
        { type: 'divider' },
        {
          label: 'Delete Building',
          disabled: !canEdit,
          icon: 'trash-2',
          shortcut: 'Del',
          danger: true,
          action: () => removeBuildingByKey(building.key),
        },
      ],
    });
  }

  /** @param {Parameters<NonNullable<import('../../types/interaction.js').InteractionDependencies['onContextMenu']>>[0]} info */
  function openCanvasContextMenu({ clientX, clientY, world, building }) {
    if (building) {
      openBuildingContextMenu(building, clientX, clientY);
      return;
    }
    const { atLimit, canPaste } = commands.getBuildingAvailability();
    contextMenu.open({
      clientX,
      clientY,
      header: `Canvas · X ${Math.round(world.x)}m, Y ${Math.max(0, Math.round(world.y))}m`,
      items: [
        {
          label: 'Add Building Here',
          icon: 'building-2',
          disabled: atLimit,
          action: () => addBuildingAt(world.x),
        },
        {
          label: 'Paste Building Here',
          icon: 'clipboard-paste',
          shortcut: 'Ctrl+V',
          disabled: !canPaste,
          action: () => pasteBuildingFromClipboard(world.x),
        },
        { type: 'divider' },
        { label: 'Zoom to 1× (1:1)', icon: 'zoom-out', action: () => applyZoom(1.0) },
        { label: 'Zoom to 2×', icon: 'zoom-in', action: () => applyZoom(2.0) },
        { label: 'Fit Skyline to View', icon: 'scan', shortcut: '0', action: () => reframeDefault() },
        { type: 'divider' },
        {
          label: 'Save Now',
          icon: 'save',
          shortcut: 'Ctrl+S',
          action: () => {
            persistActiveNow('Saved');
            announce('Saved skyline to browser storage.');
          },
        },
        {
          label: panelState.sidebarOpen ? 'Hide Outliner Panel' : 'Show Outliner Panel',
          icon: 'panel-left',
          action: () => getWindows().setWindowOpen('sidebar', !panelState.sidebarOpen),
        },
        {
          label: 'Open Generator',
          icon: 'sparkles',
          action: () => {
            getWindows().setWindowOpen('sidebar', true);
            getWindows().setSidebarTab('generate');
          },
        },
        {
          label: 'General Settings…',
          icon: 'settings',
          action: openSettings,
        },
      ],
    });
  }

  scope.onDestroy(contextMenu.destroy);

  return { openBuildingContextMenu, openCanvasContextMenu, closeContextMenu: contextMenu.close };
}
