import type { BuildingGeneral, GeneralInput } from '../types/domain.js';
import { BUILDING_LAYERS, INTERNAL_BUILDING_LAYERS, LIMITS } from '../constants.js';
import { clamp, roundTo } from '../math.js';

export function normalizeLayer(raw: unknown): string {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < LIMITS.MAX_LAYERS) {
    return INTERNAL_BUILDING_LAYERS[raw];
  }
  if (typeof raw === 'string') {
    if (BUILDING_LAYERS.some(layer => layer === raw) || INTERNAL_BUILDING_LAYERS.includes(raw)) {
      return raw;
    }
  }
  return 'foreground';
}

export function getLayerOrder(layer: string) {
  if (layer === 'background') return 0;
  if (layer === 'foreground') return 1;
  const layerIndex = INTERNAL_BUILDING_LAYERS.indexOf(layer);
  return layerIndex >= 0 ? layerIndex : 1;
}

export function normalizeGeneral(raw: GeneralInput, fallbackKey: string): BuildingGeneral {
  return {
    key: String(raw.key || fallbackKey),
    name: String(raw.name || '100 Sansome Street').trim() || '100 Sansome Street',
    x: roundTo(clamp(Number(raw.x ?? 100), LIMITS.MIN_X, LIMITS.MAX_X), 1),
    width: roundTo(clamp(Number(raw.width ?? 42), LIMITS.MIN_WIDTH, LIMITS.MAX_WIDTH), 1),
    layer: normalizeLayer(raw.layer),
    siteWidthLocked: raw.siteWidthLocked !== false,
    userEdited: Boolean(raw.userEdited),
    hasCustomName: Boolean(raw.hasCustomName),
    hidden: Boolean(raw.hidden),
    locked: Boolean(raw.locked),
  };
}
