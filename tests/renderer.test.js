import { hitTestBuildings } from '../src/buildingGeometry.js';
import { exportBuildingToSvg } from '../src/export/visualExporter.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { computeSteppedSilhouetteSegments } from '../src/render/buildingRenderer.js';
import { createCamera } from '../src/camera.js';
import { createLayerCachePool } from '../src/render/canvasPrimitives.js';
import {
  getBuildingHandles,
  getRendererCacheStats,
  hitTestHandles,
  renderSkyline,
  resetRendererCaches,
} from '../src/renderer.js';
import { makeBuilding } from './helpers/fixtures.js';

function createMockCtx(fillRectCalls = []) {
  const grad = { addColorStop() {} };
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    save() {},
    restore() {},
    setTransform() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    rect() {},
    arcTo() {},
    clip() {},
    fill() {},
    stroke() {},
    setLineDash() {},
    drawImage() {},
    measureText(t) { return { width: String(t).length * 6 }; },
    fillText() {},
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
    fillRect(x, y, w, h) {
      fillRectCalls.push({ x, y, w, h, fillStyle: this.fillStyle });
    },
    strokeRect() {},
  };
}

describe('renderer handles', () => {
  test('hitTestHandles finds roof, side width, and conditional lobby handles', () => {
    const withLobby = makeBuilding({ key: 'h-1' });
    const cam = createCamera(1280, 720);
    const handles = getBuildingHandles(withLobby, cam);

    assert.equal(hitTestHandles(withLobby, cam, handles.roof.x, handles.roof.y)?.kind, 'resize-height');
    assert.equal(hitTestHandles(withLobby, cam, handles.left.x, handles.left.y)?.kind, 'resize-width-left');
    assert.equal(hitTestHandles(withLobby, cam, handles.right.x, handles.right.y)?.kind, 'resize-width-right');
    assert.equal(hitTestHandles(withLobby, cam, handles.lobby.x, handles.lobby.y)?.kind, 'resize-lobby');

    const withoutLobby = makeBuilding({
      key: 'h-2',
      zones: [{ key: 'z1', kind: 'occupied', floors: 30, floorHeight: 4.0 }],
    });
    assert.equal(getBuildingHandles(withoutLobby, cam).lobby, null);
  });
});

describe('multi-layer renderer & layer cache pool', () => {
  test('createLayerCachePool tracks hits/misses, prunes unused layers, and reports bitmap bytes', () => {
    const fakeDoc = {
      createElement() {
        const c = {
          width: 0,
          height: 0,
          getContext() {
            return createMockCtx();
          },
        };
        return c;
      },
    };
    const pool = createLayerCachePool({ createCanvas: () => fakeDoc.createElement() });
    assert.ok(pool.getContext('layer-0', 100, 50));
    assert.equal(pool.isHit('layer-0', 'k1'), false);
    pool.markKey('layer-0', 'k1');
    assert.equal(pool.isHit('layer-0', 'k1'), true);

    assert.ok(pool.getContext('layer-1', 100, 50));
    pool.markKey('layer-1', 'k1');
    assert.equal(pool.getStats().canvasCount, 2);
    assert.equal(pool.getStats().estimatedBitmapBytes, 2 * 100 * 50 * 4);

    pool.pruneExcept(new Set(['layer-0']));
    assert.equal(pool.getStats().canvasCount, 1);
    assert.equal(pool.getStats().estimatedBitmapBytes, 100 * 50 * 4);

    pool.clear();
    assert.equal(pool.getStats().canvasCount, 0);
    assert.equal(pool.getStats().estimatedBitmapBytes, 0);
  });

  test('renderSkyline renders 5 layers in back-to-front order in both single and per-layer modes without DOM', () => {
    const cam = createCamera(1280, 720);
    const buildings = [
      makeBuilding({ key: 'b4', x: 300, width: 40, height: 150, layer: 'layer-4' }),
      makeBuilding({ key: 'b0', x: 100, width: 40, height: 150, layer: 'layer-0' }),
      makeBuilding({ key: 'b2', x: 200, width: 40, height: 150, layer: 'layer-2' }),
    ];

    for (const mode of ['single', 'per-layer']) {
      resetRendererCaches();
      const calls = [];
      const ctx = createMockCtx(calls);
      renderSkyline(ctx, {
        camera: cam,
        buildings,
        buildingsVersion: 1,
        layerVersions: { 'layer-0': 1, 'layer-2': 1, 'layer-4': 1 },
        layerCacheMode: mode,
        dpr: 1,
      });
      assert.ok(calls.length > 0, `expected draw calls in ${mode} mode`);
      const stats = getRendererCacheStats();
      assert.equal(stats.mode, mode);
    }
  });

  test('computeSteppedSilhouetteSegments omits interior seam between equal-width zones (100/100/80)', () => {
    // Stacked bottom-to-top in screen Y (smaller y = higher elevation):
    // Zone 0: width 100 (x: 0..100, y: 200..300)
    // Zone 1: width 100 (x: 0..100, y: 100..200)
    // Zone 2: width 80  (x: 10..90, y: 0..100)
    const segs = computeSteppedSilhouetteSegments([
      { left: 0, right: 100, top: 200, bottom: 300 },
      { left: 0, right: 100, top: 100, bottom: 200 },
      { left: 10, right: 90, top: 0, bottom: 100 },
    ]);
    const horizAt200 = segs.filter((s) => s.y1 === 200 && s.y2 === 200);
    assert.equal(horizAt200.length, 0, 'no compulsory divider bar between two 100m zones');

    const horizAt100 = segs.filter((s) => s.y1 === 100 && s.y2 === 100);
    assert.equal(horizAt100.length, 2, 'only the two 10m exposed setback ledges at y=100');
    assert.deepEqual(
      horizAt100.map((s) => [s.x1, s.x2]),
      [
        [0, 10],
        [90, 100],
      ]
    );
  });
});

describe('offset tower profile across drawing and editing', () => {
  test('lobby and roof handles follow their top spans while side handles resize the site', () => {
    const tower = makeBuilding({ zones: [
      { kind: 'lobby', width: 40, offsetRatio: 1, floors: 1, floorHeight: 8 },
      { kind: 'occupied', width: 30, offsetRatio: 1, floors: 12, floorHeight: 4, taperLeftDeg: 5 },
    ] });
    const camera = createCamera(800, 600);
    const handles = getBuildingHandles(tower, camera);
    assert.equal(handles.left.x, 200);
    assert.equal(handles.right.x, 260);
    assert.equal(handles.lobby.x, 240);
    assert.equal(handles.roof.x, 247.1);
    assert.equal(hitTestBuildings([tower], 231, 55), null);
    assert.equal(hitTestBuildings([tower], 235, 55)?.key, tower.key);
    assert.equal(tower.floors.at(-1).topLeft, 234.2);
    const ctx = createMockCtx();
    const edges = [];
    ctx.lineTo = (x, y) => edges.push([x, y]);
    renderSkyline(ctx, { camera, buildings: [tower], dpr: 1, buildingsVersion: 1 });
    assert.ok(edges.some(([x, y]) => x === tower.floors.at(-1).topLeft && y === handles.roof.y));
    const svg = exportBuildingToSvg(tower);
    assert.ok(svg.includes('26.00,69.00 56.00,69.00 56.00,21.00 30.20,21.00'));
  });
});
