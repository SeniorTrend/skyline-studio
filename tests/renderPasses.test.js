import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createCamera, worldToScreen } from '../src/camera.js';
import { getMassingBoxes, getZoneBoxesForBuilding } from '../src/render/massing.js';
import { drawBuilding, drawBuildingOutlineOverlay } from '../src/render/buildingRenderer.js';
import { renderSkyline, resetRendererCaches, getTone } from '../src/renderer.js';
import { getBulkheadRect } from '../src/buildingGeometry.js';
import { exportBuildingToSvg } from '../src/export/visualExporter.js';
import { makeBuilding } from './helpers/fixtures.js';
import { recordingCanvas } from './helpers/recordingCanvas.js';

describe('elevation paint passes', () => {
  test('shallow joined walls draw straight through mechanical bands and stop at the defined setback', () => {
    const tower = makeBuilding({
      x: 468.1, width: 63.8,
      taperGroups: [{ key: 'upper', taperLeftDeg: 1 }],
      zones: [
        { kind: 'lobby', floors: 1, floorHeight: 8 },
        ...Array.from({ length: 24 }, (_, i) => ({
          kind: i % 3 ? 'occupied' : 'mechanical', width: 59, floors: 1, floorHeight: 3.4, taperGroupKey: 'upper',
        })),
        { kind: 'occupied', width: 42, floors: 1, floorHeight: 4 },
      ],
    });
    for (const [zoom, dpr] of [[1, 1], [1, 2], [1.5, 1.5], [2, 2]]) {
      const camera = { ...createCamera(), zoom, offsetX: 140.37 };
      const boxes = getZoneBoxesForBuilding(tower, camera, dpr, getBulkheadRect(tower));
      assert.ok(boxes.slice(1, -1).every(box => box.isTapered));
      const masses = getMassingBoxes(tower, boxes);
      assert.equal(masses.length, 3);
      const start = tower.zoneGeometries[1];
      const end = tower.zoneGeometries.at(-2);
      const body = recordingCanvas().getContext('2d');
      const selection = recordingCanvas().getContext('2d');
      drawBuilding(body, tower, camera, dpr, 1 / dpr, {});
      drawBuildingOutlineOverlay(selection, tower, camera, dpr, 'blue', 2);
      for (const side of ['Left', 'Right']) {
        const from = worldToScreen(camera, start['base' + side], start.yBottom).x;
        const to = worldToScreen(camera, end['top' + side], end.yTop).x;
        for (const { operations } of [body, selection]) {
          assert.ok(operations.some((op, i) => op.method === 'moveTo' &&
            op.args[0] === from && op.args[1] === boxes[1].bottom &&
            operations[i + 1]?.method === 'lineTo' && operations[i + 1].args[0] === to &&
            operations[i + 1].args[1] === boxes.at(-2).top));
        }
      }
    }
    const svg = exportBuildingToSvg(tower);
    assert.equal(svg.match(/fill="url\(#bodyGrad\)"/g).length, 3);
    assert.equal(svg.match(/<clipPath id="zoneClip-/g).length, tower.zones.length);
  });

  for (const mechStyle of ['barcode', 'bar', 'louver']) {
    test(`${mechStyle} band follows massing and precedes slabs, divider, crown and silhouette`, () => {
      const tower = makeBuilding({
        name: 'Taper & Crown',
        zones: [
          { kind: 'lobby', floors: 1, floorHeight: 9 },
          { kind: 'mechanical', floors: 2, floorHeight: 6, mechStyle, dividerMode: 'top' },
          { kind: 'occupied', floors: 16, floorHeight: 4, taperLeftDeg: 5 },
        ],
        bulkhead: { apexTriangle: true, height: 10, width: 10 },
      });
      const camera = createCamera();
      const ctx = recordingCanvas().getContext('2d');
      const tone = getTone(tower.tone);
      drawBuilding(ctx, tower, camera, 1, 1, {});
      const calls = ctx.operations;
      const gradients = calls.filter(op => op.method === 'gradient');
      assert.deepEqual(gradients.slice(0, 3).map(op => op.stops[0][1]), Array(3).fill(tone.fill));
      const band = calls.findIndex(op => op.method === 'fillRect' &&
        op.args[1] === worldToScreen(camera, tower.x, tower.zoneGeometries[1].yTop).y &&
        [tone.mechFill, tone.sideShade].includes(op.fill));
      const slabs = calls.findIndex(op => op.method === 'stroke' && op.stroke === tone.floorLine);
      const divider = calls.findIndex((op, index) =>
        index > slabs && op.method === 'stroke' && op.stroke === tone.mechLine);
      const crown = calls.indexOf(gradients.at(-1));
      assert.ok(calls.indexOf(gradients[2]) < band && band < slabs && slabs < divider && divider < crown);
      assert.equal(gradients.at(-1).args[1], worldToScreen(camera, tower.x, getBulkheadRect(tower).yTop).y);
      assert.equal(calls.at(-2).method, 'stroke');
      assert.equal(calls.at(-2).stroke, tone.stroke);
      const svg = exportBuildingToSvg(tower);
      assert.match(svg, /Taper &amp; Crown/);
      assert.match(svg, /clip-path="url\(#zoneClip-1\)"/);
      assert.ok(svg.indexOf('fill="url(#bhGrad)"') < svg.lastIndexOf('<path d='));
    });
  }

  for (const layerCacheMode of ['single', 'per-layer']) {
    test(`${layerCacheMode} cache reuses the scene for selection and repaints on edit`, t => {
      const buffers = [];
      const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
      t.after(() => {
        resetRendererCaches();
        if (previous) Object.defineProperty(globalThis, 'document', previous);
        else delete globalThis.document;
      });
      globalThis.document = { createElement() {
        const buffer = recordingCanvas();
        buffers.push(buffer);
        return buffer;
      } };
      const ctx = recordingCanvas().getContext('2d');
      const tower = makeBuilding();
      const state = { camera: createCamera(), buildings: [tower], buildingsVersion: 1, layerCacheMode };
      renderSkyline(ctx, state);
      const countDraws = () => buffers.reduce((count, buffer) => count + buffer.operations.length, 0);
      const initial = countDraws();
      assert.ok(initial > 0);
      renderSkyline(ctx, { ...state, selectedBuildingKey: tower.key });
      assert.equal(countDraws(), initial);
      renderSkyline(ctx, { ...state, buildingsVersion: 2 });
      assert.ok(countDraws() > initial);
      assert.equal(ctx.operations.filter(op => op.method === 'save').length,
        ctx.operations.filter(op => op.method === 'restore').length);
    });
  }
});
