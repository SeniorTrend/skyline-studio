import type { Camera } from './view.js';
import type { Building } from './domain.js';

export interface ReferenceUnderlay {
  visible: boolean;
  image: CanvasImageSource | null;
  rev: number;
  opacity: number;
  heightMeters: number;
  naturalWidth: number;
  naturalHeight: number;
  offsetX: number;
  offsetY: number;
}

// The scene accepts resolved buildings. It requires no editor, storage or selection state.
export interface SceneState {
  camera: Camera;
  readonly buildings: Building[];
  buildingsVersion?: number;
  layerVersions?: Readonly<Record<string, number>> | null;
  layerCacheMode?: 'single' | 'per-layer';
  referenceUnderlay?: ReferenceUnderlay | null;
  dpr?: number;
  backdrop?: 'daylight' | 'dusk';
  crispFloorLines?: boolean;
  highContrast?: boolean;
}

export interface BuildingPaintOptions {
  isBackground?: boolean;
  fastMode?: boolean;
  viewportH?: number;
  isDusk?: boolean;
  crispFloorLines?: boolean;
  highContrast?: boolean;
}

export interface SceneOptions {
  createCanvas?: () => HTMLCanvasElement | null;
}

export type Measurement = ReturnType<typeof import('../drafting/draftingTools.js').computeMeasurement>
export interface EditorFrame extends SceneState {
  selectedBuildingKey?: string | null
  hoveredBuildingKey?: string | null
  highlightedZoneKey?: string | null
  isResizingWidth?: boolean
  smartGuides?: import('./interaction.js').SmartGuide[] | null
  measurement?: Measurement | null
  pointerWorld?: import('./interaction.js').Point | null
  hoverCallouts?: boolean
}

export type Tone = Omit<(typeof import('../palettes.js').DAYTIME_TONES)[number], 'key' | 'label'>
export type RoofBounds = ReturnType<typeof import('../buildingGeometry.js').getBulkheadRect>
export type ScreenBounds = {left: number, right: number, top: number, bottom: number}
export type ScreenProfile = {baseLeft: number, baseRight: number, topLeft: number, topRight: number}
export type ScreenBox = ScreenBounds & {widthPx: number, heightPx: number}
export type ZoneBox = ScreenBox & ScreenProfile & {isTapered: boolean}
export interface BuildingFrame extends ScreenBox {
  building: Building
  camera: Camera
  dpr: number
  flags: BuildingPaintOptions
  hairline: number
  tone: Tone
  bulkhead: RoofBounds
  stepped: boolean
  boxes: ZoneBox[]
}
