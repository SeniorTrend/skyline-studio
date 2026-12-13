// @ts-check
/** @import * as Interaction from './types/interaction.js' */
/** @typedef {import('./types/view.js').Camera} Camera */
// Explicit Finite State Machine for canvas pointer, touch pinch, drag-handle, wheel, and keyboard interactions.
// Eliminates implicit ad-hoc flags and keeps canvas input physics decoupled from UI panels.

import { CAMERA_LIMITS } from './constants.js';
import { screenToWorld } from './camera.js';
import { hitTestHandles } from './render/handles.js';
import { createCanvasKeyboard } from './interaction/canvasKeyboard.js';
import {
  CAMERA_GESTURES,
  movePan,
  movePinch,
  startPan,
  startPinch,
  zoomFromWheel,
} from './interaction/cameraNavigation.js';
import {
  computeResizeHandlePatch,
  computeSmartSnapX,
  findRoofResizeZone,
  resolveWidthDragTarget,
} from './interaction/resizeHandles.js';
import { computeMeasurement } from './drafting/draftingTools.js';

export const INTERACTION_STATES = Object.freeze({
  IDLE: 'IDLE',
  ...CAMERA_GESTURES,
  MOVING_BUILDING: 'MOVING_BUILDING',
  RESIZING_HANDLE: 'RESIZING_HANDLE',
  MEASURING: 'MEASURING',
});

/**
 * @param {HTMLCanvasElement} canvas
 * @param {Interaction.InteractionDependencies} deps
 */
export function createInteractionController(canvas, deps) {
  /** @type {Interaction.Gesture} */
  let state = { kind: INTERACTION_STATES.IDLE };
  /** @type {Map<number, Interaction.Point>} */
  const activePointers = new Map();
  let spacePressed = false;
  /** @type {string | null} */
  let hoveredBuildingKey = null;
  /** @type {Interaction.Point | null} */
  let pointerWorld = null;
  /** @type {Interaction.SmartGuide[]} */
  let activeSmartGuides = [];

  /** @param {Interaction.Gesture} next */
  function transition(next) {
    if (state.kind !== next.kind) {
      canvas.classList.toggle('is-panning', next.kind === INTERACTION_STATES.PANNING);
    }
    state = next;
  }

  /** @param {MouseEvent} event */
  function getCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  /** @param {Interaction.Point} pt */
  function updateHoverCursor(pt) {
    if (state.kind !== INTERACTION_STATES.IDLE) return;
    if (spacePressed) {
      canvas.style.cursor = 'grab';
      return;
    }
    if (deps.isMeasureMode?.()) {
      canvas.style.cursor = 'crosshair';
      return;
    }
    const camera = deps.getCamera();
    const selectedBuildingKey = deps.getSelectedKey();
    const selected = selectedBuildingKey ? deps.store.getByKey(selectedBuildingKey) : null;
    if (selected) {
      const handle = hitTestHandles(selected, camera, pt.x, pt.y);
      if (handle) {
        canvas.style.cursor = handle.cursor;
        return;
      }
    }
    const world = screenToWorld(camera, pt.x, pt.y);
    const hit = deps.store.hitTest(world.x, world.y);
    const nextHover = hit ? hit.key : null;
    if (nextHover !== hoveredBuildingKey) {
      hoveredBuildingKey = nextHover;
      deps.onRender();
    }
    if (!hit) {
      canvas.style.cursor = 'grab';
      return;
    }
    canvas.style.cursor = hit.key === selectedBuildingKey ? 'move' : 'pointer';
  }

  /**
   * @param {PointerEvent} event
   * @param {Camera} camera
   * @param {Interaction.Point} pt
   */
  function tryStartResize(event, camera, pt) {
    const handleHitRadius = event.pointerType === 'touch' ? 18 : 11;
    const selectedBuildingKey = deps.getSelectedKey();
    const selected = selectedBuildingKey ? deps.store.getByKey(selectedBuildingKey) : null;
    if (selected) {
      const handle = hitTestHandles(selected, camera, pt.x, pt.y, handleHitRadius);
      if (handle) {
        if (selected.locked) {
          deps.onLockedAttempt?.(selected);
          return true;
        }
        let targetZone = null;
        if (handle.kind === 'resize-height') targetZone = findRoofResizeZone(selected);
        else if (handle.kind === 'resize-lobby') targetZone = selected.zones[0];
        const widthDragTarget =
          handle.kind === 'resize-width-left' || handle.kind === 'resize-width-right'
            ? resolveWidthDragTarget(selected, {
                activeTab: deps.getActiveEditorTab?.() || 'structure',
                highlightedZoneKey: deps.getHighlightedZoneKey?.() || null,
              })
            : null;
        deps.onDragStart?.(`Resize ${selected.name}`);
        transition({
          kind: INTERACTION_STATES.RESIZING_HANDLE,
          pointerId: event.pointerId,
          handleKind: handle.kind,
          buildingKey: selected.key,
          targetZoneKey: targetZone?.key || null,
          widthDragTarget,
          mutated: false,
          initial: {
            ...selected,
            zones: selected.zones.map((z) => ({ ...z })),
            zoneGeometries: selected.zoneGeometries ? selected.zoneGeometries.map((z) => ({ ...z })) : [],
          },
        });
        return true;
      }
    }
    return false;
  }

  /** @param {PointerEvent} event */
  function onPointerDown(event) {
    if (event.button !== 0 && event.button !== 1) return;
    const pt = getCanvasPoint(event);
    const camera = deps.getCamera();
    const world = screenToWorld(camera, pt.x, pt.y);

    if (activePointers.size >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    activePointers.set(event.pointerId, pt);

    // Transition: Any -> PINCHING when 2 pointers are active
    if (activePointers.size === 2) {
      finishEditingGesture();
      const [first, second] = activePointers.values();
      transition(startPinch(first, second));
      return;
    }

    // Space or middle mouse starts a pan even when the cursor is over a building.
    if (event.button === 1 || spacePressed) {
      transition(startPan(event.pointerId, pt, true));
      return;
    }

    // Transition: IDLE -> MEASURING (when Tape-Measure mode is active)
    if (event.button === 0 && deps.isMeasureMode?.()) {
      const startPt = { x: world.x, y: Math.max(0, world.y) };
      deps.onMeasurementChange?.(computeMeasurement(startPt, startPt));
      transition({
        kind: INTERACTION_STATES.MEASURING,
        pointerId: event.pointerId,
        startWorld: startPt,
      });
      return;
    }

    // Transition: IDLE -> RESIZING_HANDLE
    if (tryStartResize(event, camera, pt)) return;

    // Transition: IDLE -> MOVING_BUILDING
    const hit = deps.store.hitTest(world.x, world.y);
    if (hit) {
      deps.onSelectBuilding(hit.key, { openEditor: true });
      if (hit.locked) {
        deps.onLockedAttempt?.(hit);
        return;
      }
      deps.onDragStart?.(`Move ${hit.name}`);
      transition({
        kind: INTERACTION_STATES.MOVING_BUILDING,
        pointerId: event.pointerId,
        buildingKey: hit.key,
        startWorldX: world.x,
        initialX: hit.x,
        moved: false,
      });
      return;
    }

    // A click on the sky clears selection if it never becomes a drag.
    transition(startPan(event.pointerId, pt));
  }

  /**
   * @param {Interaction.MoveGesture} state
   * @param {PointerEvent} event
   * @param {Interaction.Point} world
   * @param {number} snapStep
   */
  function moveDraggedBuilding(state, event, world, snapStep) {
    const dxWorld = world.x - state.startWorldX;
    if (Math.abs(dxWorld) > 1.5) state.moved = true;
    if (state.moved) {
      let nextX = Math.round((state.initialX + dxWorld) / snapStep) * snapStep;
      if (!event.shiftKey) {
        const moving = deps.store.getByKey(state.buildingKey);
        const snapped = computeSmartSnapX(moving, nextX, deps.store.getAll());
        nextX = snapped.x;
        activeSmartGuides = snapped.guides;
      } else {
        activeSmartGuides = [];
      }
      deps.store.update(state.buildingKey, { x: nextX, userEdited: true });
      deps.onBuildingMutated({ recordHistory: false });
    }
  }

  /** @param {{ camera: Camera, state: Interaction.NavigationGesture }} next */
  function applyNavigation(next) {
    const zoomChanged = next.camera.zoom !== deps.getCamera().zoom;
    transition(next.state);
    deps.setCamera(next.camera);
    if (zoomChanged) deps.onHudUpdate();
    deps.onRender();
  }

  /** @param {PointerEvent} event */
  function onPointerMove(event) {
    if ('pointerId' in state && event.pointerId !== state.pointerId) return;
    const pt = getCanvasPoint(event);
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, pt);
    }

    if (state.kind === INTERACTION_STATES.PINCHING && activePointers.size >= 2) {
      if (!activePointers.has(event.pointerId)) return;
      const [first, second] = activePointers.values();
      applyNavigation(movePinch(deps.getCamera(), state, first, second, deps.getBottomInset?.() ?? 0));
      return;
    }

    const camera = deps.getCamera();
    const world = screenToWorld(camera, pt.x, pt.y);
    pointerWorld = world;

    if (state.kind === INTERACTION_STATES.IDLE) {
      updateHoverCursor(pt);
      deps.onRender();
      return;
    }

    if (state.kind === INTERACTION_STATES.MEASURING) {
      const endPt = { x: world.x, y: Math.max(0, world.y) };
      deps.onMeasurementChange?.(
        computeMeasurement(state.startWorld, endPt, { snapAngle: event.shiftKey })
      );
      return;
    }

    if (state.kind === INTERACTION_STATES.PANNING) {
      applyNavigation(movePan(camera, state, pt, deps.getBottomInset?.() ?? 0));
      return;
    }

    const snapStep = event.shiftKey ? 0.5 : 1;

    if (state.kind === INTERACTION_STATES.MOVING_BUILDING) {
      moveDraggedBuilding(state, event, world, snapStep);
      return;
    }

    if (state.kind === INTERACTION_STATES.RESIZING_HANDLE) {
      const result = computeResizeHandlePatch(state, world);
      if (!result) return;
      state.mutated = true;
      if (result.type === 'zone') {
        deps.store.updateZone(result.buildingKey, result.zoneKey, result.patch);
        deps.store.update(result.buildingKey, { userEdited: true });
      } else {
        deps.store.update(result.buildingKey, { ...result.patch, userEdited: true });
      }
      deps.onBuildingMutated({ recordHistory: false });
    }
  }

  function finishEditingGesture() {
    activeSmartGuides = [];
    if (state.kind === INTERACTION_STATES.MOVING_BUILDING) {
      deps.onDragEnd?.(Boolean(state.moved));
    } else if (state.kind === INTERACTION_STATES.RESIZING_HANDLE) {
      deps.onDragEnd?.(Boolean(state.mutated));
    }
  }

  /** @param {number} pointerId */
  function releaseCapture(pointerId) {
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
  }

  /** @param {PointerEvent} event */
  function endPointer(event) {
    if (!activePointers.delete(event.pointerId)) return;
    releaseCapture(event.pointerId);

    if (state.kind === INTERACTION_STATES.PINCHING) {
      activePointers.forEach((_, pointerId) => releaseCapture(pointerId));
      activePointers.clear();
      transition({ kind: INTERACTION_STATES.IDLE });
      return;
    }

    // Ignore pointerup from unrelated buttons/pointers (e.g. right-click while dragging)
    if ('pointerId' in state && event.pointerId !== state.pointerId) {
      return;
    }

    if (state.kind === INTERACTION_STATES.MEASURING) {
      const pt = getCanvasPoint(event);
      const endWorld = screenToWorld(deps.getCamera(), pt.x, pt.y);
      const endPt = { x: endWorld.x, y: Math.max(0, endWorld.y) };
      deps.onMeasurementChange?.(
        computeMeasurement(state.startWorld, endPt, { snapAngle: event.shiftKey })
      );
      transition({ kind: INTERACTION_STATES.IDLE });
      updateHoverCursor(pt);
      return;
    }

    finishEditingGesture();

    if (event.type === 'pointerup' && state.kind === INTERACTION_STATES.PANNING && !state.moved && deps.getSelectedKey()) {
      deps.onSelectBuilding(null);
    }

    transition({ kind: INTERACTION_STATES.IDLE });
    updateHoverCursor(getCanvasPoint(event));
  }

  function onPointerLeave() {
    pointerWorld = null;
    if (state.kind === INTERACTION_STATES.IDLE && hoveredBuildingKey) {
      hoveredBuildingKey = null;
    }
    deps.onRender();
  }

  /** @param {MouseEvent} event */
  function onDoubleClick(event) {
    const pt = getCanvasPoint(event);
    if (pt.x <= CAMERA_LIMITS.RULER_WIDTH_PX) return;
    const world = screenToWorld(deps.getCamera(), pt.x, pt.y);
    if (!deps.store.hitTest(world.x, world.y)) {
      deps.onAddAtWorldX(world.x);
    }
  }

  /** @param {WheelEvent} event */
  function onWheel(event) {
    event.preventDefault();
    const pt = getCanvasPoint(event);
    const camera = deps.getCamera();
    deps.setCamera(zoomFromWheel(camera, pt, event.deltaY, event.ctrlKey, deps.getBottomInset?.() ?? 0));
    deps.onHudUpdate();
    deps.onRender();
  }

  const keyboard = createCanvasKeyboard(window, {
    onSpace(pressed) {
      spacePressed = pressed;
      if (state.kind === INTERACTION_STATES.IDLE) canvas.style.cursor = 'grab';
    },
    onZoomStep: deps.onZoomStep,
    onDeselect: () => deps.onSelectBuilding(null),
  });

  function cancelGesture() {
    finishEditingGesture();
    spacePressed = false;
    pointerWorld = null;
    hoveredBuildingKey = null;
    activePointers.forEach((_, pointerId) => releaseCapture(pointerId));
    activePointers.clear();
    transition({ kind: INTERACTION_STATES.IDLE });
    canvas.style.cursor = 'grab';
  }

  function onWindowBlur() {
    cancelGesture();
    deps.onRender();
  }

  /** @param {MouseEvent} event */
  function onContextMenu(event) {
    if (typeof deps.onContextMenu !== 'function') return;
    event.preventDefault();
    const pt = getCanvasPoint(event);
    const world = screenToWorld(deps.getCamera(), pt.x, pt.y);
    const hit = deps.store.hitTest(world.x, world.y);
    deps.onContextMenu({
      clientX: event.clientX,
      clientY: event.clientY,
      world,
      building: hit,
    });
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('dblclick', onDoubleClick);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('blur', onWindowBlur);

  function destroy() {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', endPointer);
    canvas.removeEventListener('pointercancel', endPointer);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('dblclick', onDoubleClick);
    canvas.removeEventListener('contextmenu', onContextMenu);
    canvas.removeEventListener('wheel', onWheel);
    keyboard.destroy();
    cancelGesture();
    window.removeEventListener('blur', onWindowBlur);
  }

  return {
    getState: () => state.kind,
    getHoveredKey: () => hoveredBuildingKey,
    getSmartGuides: () => activeSmartGuides,
    isResizingWidth: () =>
      state.kind === INTERACTION_STATES.RESIZING_HANDLE &&
      (state.handleKind === 'resize-width-left' || state.handleKind === 'resize-width-right'),
    /** @param {string} key */
    clearHoverIf: (key) => {
      if (hoveredBuildingKey === key) hoveredBuildingKey = null;
    },
    getPointerWorld: () => pointerWorld,
    cancelGesture,
    destroy,
  };
}
