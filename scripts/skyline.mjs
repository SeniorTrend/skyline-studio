import { readFileSync } from 'node:fs';
import { describeFloor } from '../src/building/floorQuery.js';
import { readSkylineDocument, serializeBuildingForSave } from '../src/storage/document.js';

const usage = [
  'node scripts/skyline.mjs floor <save.json|-> <building-key> <63/F|63>',
  'node scripts/skyline.mjs add-zone <save.json|-> <building-key> <occupied|mechanical> [floors] [floor-height-metres]',
  'Use - for standard input. Output is a JSON floor report or a new single-save JSON document.',
].join('\n');

function findBuilding(buildings, key) {
  const matching = buildings.filter(building => building.key === key);
  if (!matching.length) throw new Error('Building key "' + key + '" was not found.');
  if (matching.length > 1) throw new Error('Ambiguous building key "' + key + '".');
  return matching[0];
}

function floorReport(building, args) {
  const match = /^([1-9]\d*)(?:\/F)?$/i.exec(args[0]);
  if (args.length !== 1 || !match) throw new Error('Expected a floor number such as 63 or 63/F.');
  return JSON.stringify(describeFloor(building, Number(match[1])), null, 2);
}

async function addZone(save, buildingKey, args) {
  if (args.length < 1 || args.length > 3) throw new Error(usage);
  // Load editing only for this subcommand. A one-shot edit needs no timeline.
  const { createBuildingStore } = await import('../src/buildingStore.js');
  const { createZoneCommands } = await import('../src/app/zoneCommands.js');
  const { exportSavefileToJson } = await import('../src/storage/exporters.js');
  const store = createBuildingStore(save.buildings);
  const commands = createZoneCommands({ store });
  const [kind, count, height] = args;
  const floors = count === undefined ? undefined : Number(count);
  const floorHeight = height === undefined ? undefined : Number(height);
  const result = commands.addZone({ buildingKey, kind, floors, floorHeight });
  if (!result.ok) {
    if (result.reason === 'invalid_command') throw new Error(usage);
    if (result.reason === 'locked') throw new Error('Building "' + buildingKey + '" is locked.');
    throw new Error('No room for another zone below the building height limit.');
  }
  const zone = result.zone;
  if ((count && zone.floors !== floors) || (height && zone.floorHeight !== floorHeight)) {
    console.error('Zone adjusted to ' + zone.floors + ' floors at ' + zone.floorHeight + ' m per floor.');
  }
  const buildings = store.getAll().map(serializeBuildingForSave);
  return exportSavefileToJson({ ...save, updatedAt: new Date().toISOString(), buildings });
}

async function run([command, file, buildingKey, ...args]) {
  if (command === '--help') return usage;
  if (!file || !buildingKey || !['floor', 'add-zone'].includes(command)) throw new Error(usage);
  const save = readSkylineDocument(readFileSync(file === '-' ? 0 : file, 'utf8'));
  const building = findBuilding(save.buildings, buildingKey);
  if (command === 'floor') return floorReport(building, args);
  return addZone(save, building.key, args);
}

try {
  console.log(await run(process.argv.slice(2)));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
