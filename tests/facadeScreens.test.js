import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readSkylineDocument, normalizeSavefile } from '../src/storage/document.js';
import { exportSavefileToJson, exportSavefileToXml } from '../src/storage/exporters.js';
import { getFacadeScreens } from '../src/geometry/facadeScreens.js';
import { computeBuildingMetrics } from '../src/buildingGeometry.js';
import { exportBuildingToSvg } from '../src/export/buildingSvg.js';
import { makeBuilding } from './helpers/fixtures.js';
import { drawBuilding } from '../src/render/building.js';
import { createCamera } from '../src/camera.js';
import { recordingCanvas } from './helpers/recordingCanvas.js';

describe('Facade screens and architectural roof caps', () => {
  test('screen rows do not change the use, slope or number of storeys', () => {
    const tower = makeBuilding({
      width: 59,
      bulkhead: { height: 10.3, parapet: true },
      taperGroups: [{ key: 'upper', taperLeftDeg: 1 }],
      zones: [
        { kind: 'lobby', floors: 1, floorHeight: 3.5 },
        { kind: 'occupied', floors: 8, floorHeight: 4.2 },
        { kind: 'mechanical', floors: 4, floorHeight: 4.3 },
        { kind: 'occupied', floors: 25, floorHeight: 4.5 },
        { kind: 'occupied', floors: 1, floorHeight: 4, facadeScreen: 'opening' },
        { kind: 'mechanical', floors: 1, floorHeight: 8.4, facadeScreen: 'double-louvres' },
        { kind: 'mechanical', floors: 1, floorHeight: 4.2, facadeScreen: 'louvres' },
        { kind: 'occupied', floors: 2, floorHeight: 4.2, facadeScreen: 'louvres' },
        { kind: 'occupied', floors: 22, floorHeight: 4.5 },
        { kind: 'occupied', floors: 1, floorHeight: 4, facadeScreen: 'opening', taperGroupKey: 'upper' },
        { kind: 'mechanical', floors: 1, floorHeight: 8, facadeScreen: 'double-louvres', taperGroupKey: 'upper' },
        { kind: 'mechanical', floors: 1, floorHeight: 4, facadeScreen: 'louvres', taperGroupKey: 'upper' },
        { kind: 'occupied', floors: 18, floorHeight: 4.5 },
        { kind: 'mechanical', floors: 5, floorHeight: 4.2 },
        { kind: 'occupied', floors: 15, floorHeight: 3.7 },
        { kind: 'occupied', floors: 1, floorHeight: 4.5 },
        { kind: 'occupied', floors: 1, floorHeight: 4.9 },
      ],
    });
    const save = normalizeSavefile({ buildings: [tower] });
    assert.deepEqual(readSkylineDocument(exportSavefileToJson(save)).buildings, [tower]);
    const xml = exportSavefileToXml(save);
    assert.match(xml, /facadeScreen="double-louvres"/);
    assert.match(xml, /parapet="true"/);
    const zones = tower.zoneGeometries;
    const band = (min, max) => zones.filter(z => z.yBottom >= min && z.yTop <= max).flatMap(getFacadeScreens);
    assert.deepEqual(band(166.8, 191.8).map(r => r.opening), [true, false, false, false, false, false]);
    const upper = band(290.8, 306.8);
    assert.deepEqual(upper.map(r => r.opening), [true, false, false, false]);
    assert.ok(upper.every((r, i) => !i || r.width < upper[i - 1].width));
    assert.deepEqual(tower.floors.slice(41, 43).map(f => f.zoneKind), ['occupied', 'occupied']);
    assert.equal(tower.floors[86].yBottom, 387.8);
    assert.deepEqual(computeBuildingMetrics(tower), {
      architecturalHeight: 484, tip: 484, roof: 473.7, topFloor: 468.8,
      floorCountInclMech: 108, floorCountExclMech: 95,
    });
    const svg = exportBuildingToSvg(tower);
    const ctx = recordingCanvas().getContext('2d');
    const camera = createCamera();
    drawBuilding(ctx, tower, camera, 1, 1, {});
    for (const row of upper) {
      assert.ok(ctx.operations.some(op => op.method === 'fillRect' &&
        op.args[0] === row.x && op.args[2] === row.width && op.args[3] === row.height));
      assert.ok(svg.includes('width="' + row.width.toFixed(2) + '" height="' + row.height.toFixed(2) + '"'));
    }
  });

  test('invalid screens and ordinary bulkheads retain their original behavior', () => {
    const tower = makeBuilding({ zones: [{ kind: 'occupied', floors: 20, facadeScreen: 'unknown' }] });
    assert.deepEqual(getFacadeScreens(tower.zoneGeometries[0]), []);
    assert.equal(computeBuildingMetrics(tower).architecturalHeight, tower.height);
    const apex = makeBuilding({ bulkhead: { apexTriangle: true, parapet: true } });
    assert.equal(apex.bulkhead.parapet, undefined);
  });
});
