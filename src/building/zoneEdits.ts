import type { Zone, ZoneInput } from '../types/domain.js';
import { fitZoneToHeightBudget, normalizeZone } from './zones.js';

// A width edit updates both styles. Preserve inactive values on unrelated edits.
function mergeZoneEdit(zone: Zone, patch: ZoneInput): Zone {
  const input: ZoneInput = { ...zone, ...patch, key: zone.key };
  if (zone.kind === 'lobby') input.kind = 'lobby';
  const span = input.mechStyle === 'bar'
    ? patch.barWidthRatio ?? patch.barcodeSpanRatio
    : patch.barcodeSpanRatio ?? patch.barWidthRatio;
  if (span !== undefined) {
    input.barWidthRatio = span;
    input.barcodeSpanRatio = span;
  }
  return normalizeZone(input);
}

// Reserve the other zones first, even those above the edited floor range.
export function planZoneEdit(
  building: { width: number, zones: readonly Zone[] }, zoneKey: string, patch: ZoneInput
) {
  const { zones, width } = building;
  const index = zones.findIndex(zone => zone.key === zoneKey);
  if (index < 0) return null;

  const otherHeight = zones.reduce((sum, zone, position) => {
    if (position === index) return sum;
    return sum + zone.floors * zone.floorHeight;
  }, 0);
  const preserve = patch.floorHeight !== undefined && patch.floors === undefined ? 'floors' : 'floorHeight';
  const edited = fitZoneToHeightBudget(mergeZoneEdit(zones[index], patch), otherHeight, preserve);
  if (!edited) return null;
  return {
    width: Math.max(width, edited.width ?? 0),
    zones: zones.with(index, edited),
  };
}
