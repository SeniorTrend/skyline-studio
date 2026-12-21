// Curated default daytime skyline presets.
// Features an updated urban composition keeping 111 West 57th (iconically ultra-slender supertall),
// sequential numbered complexes, zero mechanical floors by default, and compulsory roof bulkheads.

import type { Building, Bulkhead, GeneratorLayer } from './types/domain.js';
import { createDefaultZonesForTarget, normalizeBuilding } from './buildingSchema.js';

type Preset = Pick<Building, 'name' | 'x' | 'width' | 'tone' | 'floorHeight' | 'lobbyHeight'> & {
  targetHeight: number;
  layer?: GeneratorLayer;
  bulkhead: Pick<Bulkhead, 'width' | 'height' | 'offsetRatio'>;
};

export const DEFAULT_SKYLINE_PRESETS: readonly Preset[] = Object.freeze([
  { name: '640 Bourke Street', x: 88, width: 48, targetHeight: 62, floorHeight: 3.6, lobbyHeight: 6.5, tone: 'limestone', bulkhead: { width: 17, height: 4.5, offsetRatio: 0.42 } },
  { name: 'Pitt & Bridge', x: 152, width: 40, targetHeight: 118, floorHeight: 3.9, lobbyHeight: 7.5, tone: 'ice-blue', bulkhead: { width: 16, height: 6.0, offsetRatio: 0.54 } },
  { name: 'The Monadnock', x: 208, width: 52, targetHeight: 84, floorHeight: 3.5, lobbyHeight: 6.5, tone: 'warm-bronze', bulkhead: { width: 19, height: 5.0, offsetRatio: 0.5 } },
  { name: 'One Embarcadero Center', x: 278, width: 46, targetHeight: 176, floorHeight: 4.0, lobbyHeight: 8.5, tone: 'concrete', bulkhead: { width: 18, height: 7.0, offsetRatio: 0.48 } },
  { name: 'Two Embarcadero Center', x: 340, width: 44, layer: 'background', targetHeight: 148, floorHeight: 4.0, lobbyHeight: 8.0, tone: 'chalk', bulkhead: { width: 17, height: 6.5, offsetRatio: 0.52 } },
  { name: '333 West Wacker', x: 402, width: 54, targetHeight: 224, floorHeight: 4.2, lobbyHeight: 9.5, tone: 'harbor-teal', bulkhead: { width: 22, height: 8.5, offsetRatio: 0.46 } },
  { name: '22 Bishopsgate', x: 474, width: 58, targetHeight: 278, floorHeight: 4.4, lobbyHeight: 10.5, tone: 'sky-curtain', bulkhead: { width: 24, height: 10.0, offsetRatio: 0.5 } },
  { name: '111 West 57th', x: 554, width: 18, targetHeight: 432, floorHeight: 4.4, lobbyHeight: 11.5, tone: 'champagne', bulkhead: { width: 10, height: 11.5, offsetRatio: 0.5 } },
  { name: '550 Madison Avenue', x: 594, width: 48, targetHeight: 198, floorHeight: 4.1, lobbyHeight: 9.0, tone: 'sandstone', bulkhead: { width: 19, height: 8.0, offsetRatio: 0.5 } },
  { name: 'Building 1, New Bailey Precinct', x: 660, width: 60, layer: 'background', targetHeight: 134, floorHeight: 3.9, lobbyHeight: 8.0, tone: 'steel-blue', bulkhead: { width: 22, height: 6.5, offsetRatio: 0.62 } },
  { name: '180 Macquarie Street', x: 738, width: 50, targetHeight: 312, floorHeight: 4.3, lobbyHeight: 10.5, tone: 'deep-cobalt', bulkhead: { width: 21, height: 10.5, offsetRatio: 0.5 } },
  { name: 'Cordova & Granville', x: 806, width: 44, layer: 'background', targetHeight: 246, floorHeight: 4.1, lobbyHeight: 9.0, tone: 'cerulean', bulkhead: { width: 18, height: 8.5, offsetRatio: 0.44 } },
  { name: '90 Des Voeux Road', x: 868, width: 46, targetHeight: 164, floorHeight: 3.8, lobbyHeight: 7.5, tone: 'curtain-blue', bulkhead: { width: 18, height: 7.0, offsetRatio: 0.5 } },
  { name: '45 Threadneedle Street', x: 932, width: 44, targetHeight: 76, floorHeight: 3.6, lobbyHeight: 6.5, tone: 'slate', bulkhead: { width: 16, height: 4.5, offsetRatio: 0.55 } },
]);

export function createDefaultSkyline(): Building[] {
  return DEFAULT_SKYLINE_PRESETS.map((spec, index) => {
    const zones = createDefaultZonesForTarget({
      targetHeight: spec.targetHeight,
      floorHeight: spec.floorHeight,
      lobbyHeight: spec.lobbyHeight,
    });
    return normalizeBuilding(
      {
        key: `bldg-${index + 1}`,
        name: spec.name,
        x: spec.x,
        width: spec.width,
        layer: spec.layer || 'foreground',
        tone: spec.tone,
        zones,
        bulkhead: spec.bulkhead,
      },
      `bldg-${index + 1}`
    );
  });
}
