import type { AuthoredBuilding } from '../types/domain.js';
import type { BuildingSections } from '../types/document.js';

// Whitelist authored fields. Preserve v1 property order for history's serialized comparisons.
export function serializeBuildingForSave(b: AuthoredBuilding): AuthoredBuilding {
  return {
    key: b.key,
    name: b.name,
    x: b.x,
    width: b.width,
    layer: b.layer,
    tone: b.tone,
    showZoneDividers: Boolean(b.showZoneDividers),
    siteWidthLocked: b.siteWidthLocked !== false,
    userEdited: Boolean(b.userEdited),
    hasCustomName: Boolean(b.hasCustomName),
    hidden: Boolean(b.hidden),
    locked: Boolean(b.locked),
    taperGroups: (b.taperGroups || []).map((g) => ({ ...g })),
    bulkhead: { ...b.bulkhead },
    zones: b.zones.map((z) => ({ ...z })),
  };
}

/**
 * Copy only authored data before partitioning. Never spread a resolved building
 * into a section: that would capture computed floors and zone geometry.
 */
export function splitBuildingSections(building: AuthoredBuilding): BuildingSections {
  const { tone, showZoneDividers, taperGroups, bulkhead, zones, ...general } = serializeBuildingForSave(building);
  return {
    general,
    zones: { showZoneDividers, zones },
    structure: { taperGroups, bulkhead },
    facade: { tone },
  };
}

// Reassemble trusted in-memory sections in v1 order, with detached nested records.
export function joinBuildingSections({ general, zones, structure, facade }: BuildingSections): AuthoredBuilding {
  return serializeBuildingForSave({ ...general, ...zones, ...structure, ...facade });
}
