import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBuilding } from '../src/buildingSchema.js';
import { joinBuildingSections, serializeBuildingForSave, splitBuildingSections } from '../src/storage/buildingSections.js';
import { makeBuilding } from './helpers/fixtures.js';

describe('Building feature sections', () => {
  test('one owner per authored field, no computed geometry or selection, lossless JSON reconstruction', () => {
    const building = makeBuilding({
      name: '南 Tower', locked: true, hidden: true, hasCustomName: true, userEdited: true,
      siteWidthLocked: false, layer: 'background', tone: '#aacc99', showZoneDividers: true,
      taperGroups: [{ key: 'shape', mode: 'targetTopWidth', targetTopWidth: 30 }],
      bulkhead: { width: 10, height: 7, integrateEquilateral: true, integratedFloors: 2 },
      zones: [
        { key: 'base', kind: 'lobby', floorHeight: 9 },
        { key: 'band', kind: 'mechanical', mechStyle: 'louver', followBelow: true },
        { key: 'top', kind: 'occupied', floors: 20, taperGroupKey: 'shape', barWidthRatio: 0.4 },
      ],
    });
    const sections = splitBuildingSections({ ...building, selected: true });
    const fields = Object.values(sections).flatMap(section => Object.keys(section));
    assert.deepEqual(fields.sort(), Object.keys(serializeBuildingForSave(building)).sort());
    assert.deepEqual(Object.keys(sections.general).sort(), [
      'hasCustomName', 'hidden', 'key', 'layer', 'locked', 'name', 'siteWidthLocked', 'userEdited', 'width', 'x',
    ]);
    assert.deepEqual(Object.keys(sections.structure).sort(), ['bulkhead', 'taperGroups']);
    assert.deepEqual(Object.keys(sections.zones).sort(), ['showZoneDividers', 'zones']);
    assert.deepEqual(sections.facade, { tone: building.tone });
    const parsed = JSON.parse(JSON.stringify(sections));
    const restored = joinBuildingSections(parsed);
    assert.equal(restored.zones[2].barWidthRatio, 0.4, 'preserve inactive authored settings');
    assert.equal(JSON.stringify(restored), JSON.stringify(serializeBuildingForSave(building)), 'v1 history order');
    assert.deepEqual(normalizeBuilding(restored), building);
    restored.zones[0].label = 'Changed';
    restored.taperGroups[0].name = 'Renamed';
    restored.bulkhead.height = 23;
    assert.deepEqual(parsed, sections);
  });

  test('sections detach mutable records and isolate a change in facade tone', () => {
    const original = makeBuilding({ tone: 'limestone', taperGroups: [{ key: 'set', name: 'Original' }] });
    const a = splitBuildingSections(original);
    const b = splitBuildingSections(normalizeBuilding({ ...original, tone: 'ice-blue' }));
    assert.deepEqual(a.general, b.general);
    assert.deepEqual(a.structure, b.structure);
    assert.notDeepEqual(a.facade, b.facade);
    a.zones.zones[0].label = 'Changed';
    a.structure.taperGroups[0].name = 'Renamed';
    a.structure.bulkhead.height = 23;
    assert.deepEqual(splitBuildingSections(original).zones, b.zones);
    assert.deepEqual(splitBuildingSections(original).structure, b.structure);
  });
});
