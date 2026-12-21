// Compare layouts with identical authored data, including a real ZIP directory for each.
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { APP_VERSION, LIMITS } from '../src/constants.js';
import { normalizeBuilding, normalizeRandomConfig } from '../src/buildingSchema.js';
import { generateRandomSkyline } from '../src/skylineGenerator.js';
import { joinBuildingSections, serializeBuildingForSave, splitBuildingSections } from '../src/storage/buildingSections.js';
import { exportSavefileToJson, exportWorkspaceToZipBytes } from '../src/storage/exporters.js';
import { buildZipArchive } from '../src/zip.js';

const seed = '123456789';
const updatedAt = '2026-01-01T00:00:00.000Z';

function makeSave(count, zoneCount) {
  const randomConfig = normalizeRandomConfig({ count, seed });
  const buildings = generateRandomSkyline(randomConfig).map(building => {
    if (zoneCount === 2) return serializeBuildingForSave(building);
    const zones = Array.from({ length: zoneCount }, (_, index) => {
      if (index === 0) return building.zones[0];
      const mechanical = index % 5 === 0;
      return {
        key: 'zone-' + (index + 1), kind: mechanical ? 'mechanical' : 'occupied',
        floors: 1, floorHeight: mechanical ? 6 : 4, width: building.width - index % 4,
      };
    });
    const resolved = normalizeBuilding({ ...building, zones });
    assert.equal(resolved.zones.length, zoneCount);
    return serializeBuildingForSave(resolved);
  });
  return { key: 'save-1', name: 'District', updatedAt, config: { camera: null, randomConfig }, buildings };
}

function zip(records) {
  const entries = records.map(([name, value]) => {
    const content = JSON.stringify(value, null, 2);
    return { name, content, deflated: deflateRawSync(content, { level: 6 }) };
  });
  return buildZipArchive(entries, new Date(updatedAt)).byteLength;
}

// Trial layout only. Store exact common values so decoding does not consult current app defaults.
function factorZoneSettings(structure) {
  const { zones, ...rest } = structure;
  const candidates = [
    'width', 'offsetRatio', 'taperLeftDeg', 'taperRightDeg', 'taperGroupKey', 'followBelow', 'dividerMode',
    'mechStyle', 'barWidthRatio', 'barHeightRatio', 'barcodeFacadeWidth', 'barcodeLouverWidth', 'barcodeSpanRatio',
  ];
  const sharedZoneSettings = {};
  for (const field of candidates) {
    const value = zones[0][field];
    if (value !== undefined && zones.every(zone => zone[field] === value)) sharedZoneSettings[field] = value;
  }
  const records = zones.map(zone => Object.fromEntries(
    Object.entries(zone).filter(([field]) => !Object.hasOwn(sharedZoneSettings, field))
  ));
  const result = { ...rest, sharedZoneSettings, zones: records };
  const parsed = JSON.parse(JSON.stringify(result));
  assert.deepEqual(parsed.zones.map(zone => ({ ...parsed.sharedZoneSettings, ...zone })), zones);
  return result;
}

function compare(save) {
  const { key, name, config, buildings } = save;
  const manifest = {
    format: 'skyline-studio-document', formatVersion: 2, appVersion: APP_VERSION,
    key, name, updatedAt, units: 'metres', buildingCount: buildings.length,
  };
  const shared = [['manifest.json', manifest], ['settings.json', config]];
  const byBuilding = [...shared];
  const bySection = [...shared];
  const factored = [...shared];
  const byFeature = { general: [], zones: [], structure: [], facade: [] };
  for (const [index, building] of buildings.entries()) {
    const path = 'buildings/' + String(index + 1).padStart(3, '0');
    byBuilding.push([path + '.json', building]);
    const sections = splitBuildingSections(building);
    assert.equal(JSON.stringify(joinBuildingSections(JSON.parse(JSON.stringify(sections)))), JSON.stringify(building));
    for (const [feature, data] of Object.entries(sections)) {
      const filename = path + '/' + feature + '.json';
      bySection.push([filename, data]);
      factored.push([filename, feature === 'zones' ? factorZoneSettings(data) : data]);
      byFeature[feature].push(data);
    }
  }
  const grouped = Object.entries(byFeature).map(([feature, data]) => ['buildings/' + feature + '.json', data]);
  return {
    buildings: buildings.length,
    zonesEach: buildings[0].zones.length,
    v1Json: Buffer.byteLength(exportSavefileToJson(save)),
    v1Zip: exportWorkspaceToZipBytes({ saves: [save], activeSaveKey: key, defaultSaveKey: key, autosave: true }).length,
    single: zip([['document.json', { ...manifest, config, buildings }]]),
    perBuilding: zip(byBuilding),
    perFeature: zip([...shared, ...grouped]),
    perBuildingFeature: zip(bySection),
    factored: zip(factored),
    entries: bySection.length,
  };
}

console.log('Bytes per document. ZIP candidates use raw DEFLATE level 6 or Store when smaller.');
console.table([1, 10, LIMITS.MAX_BUILDINGS_PER_SAVE].flatMap(count =>
  [2, 50].map(zoneCount => compare(makeSave(count, zoneCount)))
));
console.log('Pretty-printed lines in the first building’s zones.json');
const lines = value => JSON.stringify(value, null, 2).split('\n').length;
console.table([2, 10, 50, 100].map(zoneCount => {
  const { zones } = splitBuildingSections(makeSave(1, zoneCount).buildings[0]);
  return { zones: zoneCount, full: lines(zones), factored: lines(factorZoneSettings(zones)) };
}));
