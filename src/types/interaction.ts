import type { Building, BuildingInput, ZoneInput } from './domain.js';
import type { Camera } from './view.js';
import type { Store } from './session.js';
import type { startPan, startPinch } from '../interaction/cameraNavigation.js';
import type { computeMeasurement } from '../drafting/draftingTools.js';

export type Point = { x: number, y: number };
export type SmartGuide = { x: number, label: string };
export type HandleKind = 'resize-height' | 'resize-width-left' | 'resize-width-right' | 'resize-lobby';
export type WidthTarget =
  | { mode: 'global' | 'site', zoneKey: null }
  | { mode: 'zone', zoneKey: string | null };
export type ResizePatch =
  | { type: 'building', buildingKey: string, patch: BuildingInput }
  | { type: 'zone', buildingKey: string, zoneKey: string, patch: ZoneInput };

export type NavigationGesture = ReturnType<typeof startPan> | ReturnType<typeof startPinch>;
export type MoveGesture = {
  kind: 'MOVING_BUILDING';
  pointerId: number;
  buildingKey: string;
  startWorldX: number;
  initialX: number;
  moved: boolean;
};
export type ResizeGesture = {
  kind: 'RESIZING_HANDLE';
  pointerId: number;
  buildingKey: string;
  targetZoneKey: string | null;
  handleKind: HandleKind;
  widthDragTarget: WidthTarget | null;
  initial: Building;
  mutated: boolean;
};
export type Gesture =
  | { kind: 'IDLE' }
  | NavigationGesture
  | MoveGesture
  | ResizeGesture
  | { kind: 'MEASURING', pointerId: number, startWorld: Point };

export interface CanvasKeyboardActions {
  onSpace(_pressed: boolean): void;
  onZoomStep(_delta: number): void;
  onDeselect(): void;
}

export interface InteractionDependencies {
  store: Pick<Store, 'getByKey' | 'getAll' | 'hitTest' | 'update' | 'updateZone'>;
  getCamera(): Camera;
  setCamera(_next: Camera): void;
  getSelectedKey(): string | null;
  getActiveEditorTab?(): string;
  getHighlightedZoneKey?(): string | null;
  getBottomInset?(): number;
  isMeasureMode?(): boolean;
  onMeasurementChange?(_measurement: ReturnType<typeof computeMeasurement>): void;
  onSelectBuilding(_key: string | null, _options?: { openEditor: boolean }): void;
  onLockedAttempt?(_building: Building): void;
  onDragStart?(_label: string): void;
  onDragEnd?(_mutated: boolean): void;
  onBuildingMutated(_options: { recordHistory: false }): void;
  onAddAtWorldX(_x: number): void;
  onZoomStep(_delta: number): void;
  onContextMenu?(_info: { clientX: number, clientY: number, world: Point, building: Building | null }): void;
  onRender(): void;
  onHudUpdate(): void;
}
