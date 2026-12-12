// Explicit Finite State Machine for canvas pointer, touch pinch, drag-handle, wheel, and keyboard interactions.
// Eliminates implicit ad-hoc flags and keeps canvas input physics decoupled from UI panels.

import { CAMERA_LIMITS } from './constants.js';
import { clamp } from './math.js';
import { panByScreenDelta, screenToWorld, zoomAtScreenPoint } from './camera.js';
import { hitTestHandles } from './renderer.js';
import {
  computeResizeHandlePatch,
  computeSmartSnapX,
  findRoofResizeZone,
  resolveWidthDragTarget,
} from './interaction/resizeHandles.js';
import { computeMeasurement } from './drafting/draftingTools.js';

export const INTERACTION_STATES = Object.freeze({
  IDLE: 'IDLE',
  PANNING: 'PANNING',
  PINCHING: 'PINCHING',
  MOVING_BUILDING: 'MOVING_BUILDING',
  RESIZING_HANDLE: 'RESIZING_HANDLE',
  MEASURING: 'MEASURING',
});

function isEditingText(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function createInteractionController(canvas, deps) {
  let state = { kind: INTERACTION_STATES.IDLE };
  const activePointers = new Map();
  let spacePressed = false;
  let hoveredId = null;
  let pointerWorld = null;
  let activeSmartGuides = [];

  function transition(next) {
    state = next;
    canvas.classList.toggle('is-panning', state.kind === INTERACTION_STATES.PANNING);
  }

  function getCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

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
    const selectedId = deps.getSelectedId();
    const selected = selectedId ? deps.store.getById(selectedId) : null;
    if (selected) {
      const handle = hitTestHandles(selected, camera, pt.x, pt.y);
      if (handle) {
        canvas.style.cursor = handle.cursor;
        return;
      }
    }
    const world = screenToWorld(camera, pt.x, pt.y);
    const hit = deps.store.hitTest(world.x, world.y);
    const nextHover = hit ? hit.id : null;
    if (nextHover !== hoveredId) {
      hoveredId = nextHover;
      deps.onRender();
    }
    canvas.style.cursor = hit ? (hit.id === selectedId ? 'move' : 'pointer') : 'grab';
  }

  function onPointerDown(event) {
    if (event.button !== 0 && event.button !== 1) return;
    const pt = getCanvasPoint(event);
    const camera = deps.getCamera();
    const world = screenToWorld(camera, pt.x, pt.y);

    canvas.setPointerCapture(event.pointerId);
    activePointers.set(event.pointerId, pt);

    // Transition: Any -> PINCHING when 2 pointers are active
    if (activePointers.size === 2) {
      const [p1, p2] = [...activePointers.values()];
      transition({
        kind: INTERACTION_STATES.PINCHING,
        lastDist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        lastMidX: (p1.x + p2.x) / 2,
        lastMidY: (p1.y + p2.y) / 2,
      });
      return;
    }
    if (activePointers.size > 2) return;

    // Transition: IDLE -> PANNING (middle mouse or Space + drag)
    if (event.button === 1 || spacePressed) {
      transition({
        kind: INTERACTION_STATES.PANNING,
        pointerId: event.pointerId,
        startX: pt.x,
        startY: pt.y,
        lastX: pt.x,
        lastY: pt.y,
        moved: true,
      });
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
    const handleHitRadius = event.pointerType === 'touch' ? 18 : 11;
    const selectedId = deps.getSelectedId();
    const selected = selectedId ? deps.store.getById(selectedId) : null;
    if (selected) {
      const handle = hitTestHandles(selected, camera, pt.x, pt.y, handleHitRadius);
      if (handle) {
        if (selected.locked) {
          deps.onLockedAttempt?.(selected);
          return;
        }
        const targetZone =
          handle.kind === 'resize-height'
            ? findRoofResizeZone(selected)
            : handle.kind === 'resize-lobby'
              ? selected.zones[0]
              : null;
        const widthDragTarget =
          handle.kind === 'resize-width-left' || handle.kind === 'resize-width-right'
            ? resolveWidthDragTarget(selected, {
                activeTab: deps.getActiveEditorTab?.() || 'structure',
                highlightedZoneId: deps.getHighlightedZoneId?.() || null,
              })
            : null;
        deps.onDragStart?.(`Resize ${selected.name}`);
        transition({
          kind: INTERACTION_STATES.RESIZING_HANDLE,
          pointerId: event.pointerId,
          handleKind: handle.kind,
          buildingId: selected.id,
          targetZoneId: targetZone?.id || null,
          widthDragTarget,
          mutated: false,
          initial: {
            ...selected,
            zones: selected.zones.map((z) => ({ ...z })),
            zoneMetrics: selected.zoneMetrics ? selected.zoneMetrics.map((z) => ({ ...z })) : [],
          },
        });
        return;
      }
    }

    // Transition: IDLE -> MOVING_BUILDING
    const hit = deps.store.hitTest(world.x, world.y);
    if (hit) {
      deps.onSelectBuilding(hit.id, { openEditor: true });
      if (hit.locked) {
        deps.onLockedAttempt?.(hit);
        return;
      }
      deps.onDragStart?.(`Move ${hit.name}`);
      transition({
        kind: INTERACTION_STATES.MOVING_BUILDING,
        pointerId: event.pointerId,
        buildingId: hit.id,
        startWorldX: world.x,
        initialX: hit.x,
        moved: false,
      });
      return;
    }

    // Transition: IDLE -> PANNING (empty sky/ground)
    transition({
      kind: INTERACTION_STATES.PANNING,
      pointerId: event.pointerId,
      startX: pt.x,
      startY: pt.y,
      lastX: pt.x,
      lastY: pt.y,
      moved: false,
    });
  }

  function onPointerMove(event) {
    const pt = getCanvasPoint(event);
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, pt);
    }

    if (state.kind === INTERACTION_STATES.PINCHING && activePointers.size >= 2) {
      const [p1, p2] = [...activePointers.values()];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;

      const bottomInset = deps.getBottomInset?.() ?? 0;
      let nextCam = panByScreenDelta(deps.getCamera(), midX - state.lastMidX, midY - state.lastMidY, bottomInset);
      if (state.lastDist > 8 && dist > 8) {
        const nextZoom = clamp(
          nextCam.zoom * (dist / state.lastDist),
          CAMERA_LIMITS.MIN_ZOOM,
          CAMERA_LIMITS.MAX_ZOOM
        );
        nextCam = zoomAtScreenPoint(nextCam, nextZoom, midX, midY, bottomInset);
        deps.setCamera(nextCam);
        deps.onHudUpdate();
      } else {
        deps.setCamera(nextCam);
      }

      state.lastDist = dist;
      state.lastMidX = midX;
      state.lastMidY = midY;
      deps.onRender();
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

    // Ignore secondary pointers during single-pointer gestures
    if (state.pointerId !== undefined && event.pointerId !== state.pointerId) {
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
      const dx = pt.x - state.lastX;
      const dy = pt.y - state.lastY;
      if (Math.hypot(pt.x - state.startX, pt.y - state.startY) > 3) {
        state.moved = true;
      }
      state.lastX = pt.x;
      state.lastY = pt.y;
      deps.setCamera(panByScreenDelta(camera, dx, dy, deps.getBottomInset?.() ?? 0));
      deps.onRender();
      return;
    }

    const snapStep = event.shiftKey ? 0.5 : 1;

    if (state.kind === INTERACTION_STATES.MOVING_BUILDING) {
      const dxWorld = world.x - state.startWorldX;
      if (Math.abs(dxWorld) > 1.5) state.moved = true;
      if (state.moved) {
        let nextX = Math.round((state.initialX + dxWorld) / snapStep) * snapStep;
        if (!event.shiftKey) {
          const moving = deps.store.getById(state.buildingId);
          const snapped = computeSmartSnapX(moving, nextX, deps.store.getAll());
          nextX = snapped.x;
          activeSmartGuides = snapped.guides;
        } else {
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

    activeSmartGuides = [];
        }
        deps.store.update(state.buildingId, { x: nextX, userEdited: true });
        deps.onBuildingMutated({ recordHistory: false });
      }
      return;
    }

    if (state.kind === INTERACTION_STATES.RESIZING_HANDLE) {
      const result = computeResizeHandlePatch(state, world);
      if (!result) return;
      state.mutated = true;
      if (result.type === 'zone') {
        deps.store.updateZone(result.buildingId, result.zoneId, result.patch);
        deps.store.update(result.buildingId, { userEdited: true });
      } else {
        deps.store.update(result.buildingId, { ...result.patch, userEdited: true });
      }
      deps.onBuildingMutated({ recordHistory: false });
    }
  }

  function endPointer(event) {
    activePointers.delete(event.pointerId);
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    if (state.kind === INTERACTION_STATES.PINCHING) {
      if (activePointers.size < 2) {
        activePointers.clear();
        transition({ kind: INTERACTION_STATES.IDLE });
      }
      return;
    }

    // Ignore pointerup from unrelated buttons/pointers (e.g. right-click while dragging)
    if (state.pointerId !== undefined && event.pointerId !== state.pointerId) {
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

    activeSmartGuides = [];
    if (state.kind === INTERACTION_STATES.MOVING_BUILDING) {
      deps.onDragEnd?.(Boolean(state.moved));
    } else if (state.kind === INTERACTION_STATES.RESIZING_HANDLE) {
      deps.onDragEnd?.(Boolean(state.mutated));
    }

    if (state.kind === INTERACTION_STATES.PANNING && !state.moved && deps.getSelectedId()) {
      deps.onSelectBuilding(null);
    }

    transition({ kind: INTERACTION_STATES.IDLE });
    updateHoverCursor(getCanvasPoint(event));
  }

  function onPointerLeave() {
    pointerWorld = null;
    if (state.kind === INTERACTION_STATES.IDLE && hoveredId) {
      hoveredId = null;
    }
    deps.onRender();
  }

  function onDoubleClick(event) {
    const pt = getCanvasPoint(event);
    if (pt.x <= CAMERA_LIMITS.RULER_WIDTH_PX) return;
    const world = screenToWorld(deps.getCamera(), pt.x, pt.y);
    if (!deps.store.hitTest(world.x, world.y)) {
      deps.onAddAtWorldX(world.x);
    }
  }

  function onWheel(event) {
    event.preventDefault();
    const pt = getCanvasPoint(event);
    const camera = deps.getCamera();
    const sensitivity = event.ctrlKey ? 0.008 : 0.0018;
    const factor = Math.exp(-event.deltaY * sensitivity);
    const nextZoom = clamp(camera.zoom * factor, CAMERA_LIMITS.MIN_ZOOM, CAMERA_LIMITS.MAX_ZOOM);
    deps.setCamera(zoomAtScreenPoint(camera, nextZoom, pt.x, pt.y, deps.getBottomInset?.() ?? 0));
    deps.onHudUpdate();
    deps.onRender();
  }

  function onKeyDown(event) {
    if (event.code === 'Space' && !isEditingText(event.target)) {
      event.preventDefault();
      spacePressed = true;
      if (state.kind === INTERACTION_STATES.IDLE) {
        canvas.style.cursor = 'grab';
      }
      return;
    }
    if (isEditingText(event.target)) return;

    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      deps.onZoomStep(0.2);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      deps.onZoomStep(-0.2);
    } else if (event.key === 'Escape' && !event.defaultPrevented) {
      deps.onSelectBuilding(null);
    }
  }

  function onKeyUp(event) {
    if (event.code === 'Space') {
      spacePressed = false;
      if (state.kind === INTERACTION_STATES.IDLE) canvas.style.cursor = 'grab';
    }
  }

  function onWindowBlur() {
    spacePressed = false;
    activePointers.clear();
    if (state.kind !== INTERACTION_STATES.IDLE) {
      transition({ kind: INTERACTION_STATES.IDLE });
    }
  }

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
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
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
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
  }

  return {
    getState: () => state.kind,
    getHoveredId: () => hoveredId,
    getSmartGuides: () => activeSmartGuides,
    isResizingWidth: () =>
      state.kind === INTERACTION_STATES.RESIZING_HANDLE &&
      (state.handleKind === 'resize-width-left' || state.handleKind === 'resize-width-right'),
    clearHoverIf: (id) => {
      if (hoveredId === id) hoveredId = null;
    },
    getPointerWorld: () => pointerWorld,
    destroy,
  };
}
