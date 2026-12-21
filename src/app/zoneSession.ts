import type { BuildingInput } from '../types/domain.js';
import type { AddZoneCommand } from './zoneCommands.js';
import { createBuildingStore } from '../buildingStore.js';
import { createTimeline } from '../history/timeline.js';
import { addZoneLabel, createZoneCommands } from './zoneCommands.js';

// A single in-memory document. Only commands can change the store. Each application
// owns its session, and can inspect resolved geometry or export an authored snapshot.
export function createZoneSession(buildings: BuildingInput[]) {
  const store = createBuildingStore(buildings);
  const initialBuildings = store.getAll();
  if (new Set(initialBuildings.map(b => b.key)).size !== initialBuildings.length) {
    throw new Error('History requires unique building keys.');
  }
  const commands = createZoneCommands({ store });
  const timeline = createTimeline({ initialBuildings });

  function addZone(command: AddZoneCommand) {
    const result = commands.addZone(command);
    if (!result.ok) return result;
    timeline.record(addZoneLabel(command.kind), store.getAll());
    return { ok: true, zone: { ...result.zone } } as const;
  }

  function restore(revision: ReturnType<typeof timeline.undo>) {
    if (!revision) return false;
    store.replaceAll(revision.buildings);
    commands.clearZoneMemory();
    return true;
  }

  return {
    addZone,
    getBuildings: () => structuredClone(store.getAll()),
    getSnapshot: timeline.getCurrentBuildings,
    getEntries: timeline.getEntries,
    canUndo: timeline.canUndo,
    canRedo: timeline.canRedo,
    undo: () => restore(timeline.undo()),
    redo: () => restore(timeline.redo()),
    jumpTo: (revisionKey: string) => restore(timeline.jumpTo(revisionKey)),
  };
}
