import type { AddedKind, FloorSettings, Footprint, MechanicalAppearance, Zone } from '../types/domain.js';
import type { CommandOptions } from '../types/session.js';
import { MECH_STYLES } from '../constants.js';
import { extractZoneTemplate, resolveInheritedZoneSpec } from '../buildingInheritance.js';

export type AddZoneCommand = { buildingKey: string, label?: string } & Partial<FloorSettings> & (
  | { kind: 'occupied', mechStyle?: never }
  | { kind: 'mechanical', mechStyle?: MechanicalAppearance['mechStyle'] }
);

export function addZoneLabel(kind: AddedKind) {
  return kind === 'mechanical' ? 'Add Mechanical Zone' : 'Add Occupied Zone';
}

// JavaScript and text clients can bypass TypeScript. Reject invalid requests before
// the forgiving save normalizer can silently turn one into a different zone.
function validCommand(command: AddZoneCommand) {
  if (!command || typeof command.buildingKey !== 'string' || !command.buildingKey) return false;
  const { kind, floors, floorHeight, label, mechStyle } = command;
  if (kind !== 'occupied' && kind !== 'mechanical') return false;
  if (label !== undefined && typeof label !== 'string') return false;
  if (floors !== undefined && (!Number.isSafeInteger(floors) || floors <= 0)) return false;
  if (floorHeight !== undefined && (!Number.isFinite(floorHeight) || floorHeight <= 0)) return false;
  return mechStyle === undefined || (kind === 'mechanical' && MECH_STYLES.includes(mechStyle));
}

type ZoneCommandOptions = Pick<CommandOptions, 'uiPrefs'> & {
  store: Pick<CommandOptions['store'], 'getByKey' | 'addZone'>
};

// Keep inheritance memory local to the caller. A host can optionally share defaults
// across buildings through a preference adapter.
export function createZoneCommands({ store, uiPrefs }: ZoneCommandOptions) {
  const rememberedKeys = new Map<string, Partial<Record<AddedKind, string>>>();
  const lastFootprints = new Map<string, Footprint>();

  function rememberZoneTemplate(buildingKey: string, zone: Zone) {
    if (!zone || (zone.kind !== 'occupied' && zone.kind !== 'mechanical')) return null;
    const template = extractZoneTemplate(zone);
    if (!template) return null;
    const keys = rememberedKeys.get(buildingKey) ?? {};
    keys[zone.kind] = zone.key;
    rememberedKeys.set(buildingKey, keys);
    // Absolute placement and Taper Set references belong to this building only.
    const portable = { ...template };
    delete portable.width;
    delete portable.offsetRatio;
    delete portable.taperGroupKey;
    uiPrefs?.update({ lastZoneGlobal: { [zone.kind]: portable } });
    return template;
  }

  function clearZoneMemory() {
    rememberedKeys.clear();
    lastFootprints.clear();
  }

  function forgetBuilding(buildingKey: string) {
    rememberedKeys.delete(buildingKey);
    lastFootprints.delete(buildingKey);
  }

  function addZone(command: AddZoneCommand) {
    if (!validCommand(command)) return { ok: false, reason: 'invalid_command' } as const;
    const { buildingKey, kind } = command;
    const building = store.getByKey(buildingKey);
    if (!building) return { ok: false, reason: 'not_found' } as const;
    if (building.locked) return { ok: false, reason: 'locked' } as const;

    const prefs = uiPrefs?.get() ?? {};
    const rememberedKey = rememberedKeys.get(buildingKey)?.[kind];
    const spec = resolveInheritedZoneSpec({
      building, kind,
      rememberedZone: building.zones.find(zone => zone.key === rememberedKey && zone.kind === kind),
      lastZoneGlobal: prefs.lastZoneGlobal,
      lastCreatedZone: lastFootprints.get(buildingKey),
      // The initial style determines the shared width on the first mechanical zone.
      defaults: command.mechStyle ? { ...prefs.defaults, mechStyle: command.mechStyle } : prefs.defaults,
    });
    // Only explicit command fields override the inherited defaults. The store owns keys.
    spec.label = command.label;
    spec.floors = command.floors ?? spec.floors;
    spec.floorHeight = command.floorHeight ?? spec.floorHeight;
    spec.mechStyle = command.mechStyle ?? spec.mechStyle;
    const updated = store.addZone(buildingKey, spec);
    if (!updated) return { ok: false, reason: 'height_limit' } as const;
    const zone = updated.zones[updated.zones.length - 1];
    rememberZoneTemplate(buildingKey, zone);
    lastFootprints.set(buildingKey, { width: zone.width, offsetRatio: zone.offsetRatio });
    return {
      ok: true, building: updated, zone,
      widthCapped: spec._widthCapped, capWidth: spec._capWidth,
    } as const;
  }

  return { addZone, rememberZoneTemplate, clearZoneMemory, forgetBuilding };
}
