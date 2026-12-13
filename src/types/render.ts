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
