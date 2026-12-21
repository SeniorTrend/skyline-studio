import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectSkyline, fitDiagnostics } from '../src/perf/diagnostics.js';
import { createSceneRenderer } from '../src/render/scene.js';
import { makeBuilding } from './helpers/fixtures.js';
import { recordingCanvas } from './helpers/recordingCanvas.js';

describe('Skyline diagnostics', () => {
  const camera = { viewportWidth: 600, viewportHeight: 400, zoom: 2, offsetX: 0, offsetY: 0 };
  const buildings = [
    makeBuilding(), makeBuilding({ key: 'hidden', hidden: true }),
    makeBuilding({ key: 'near', x: 310 }), makeBuilding({ key: 'far', x: 450 }),
  ];

  test('counts document totals separately from visible envelopes, including the roof', () => {
    const result = inspectSkyline(buildings, camera);
    assert.equal(result.visible, 1);
    assert.equal(result.buildings, 4);
    assert.equal(result.zones, 8);
    assert.equal(result.floors, 164);
    assert.equal(result.world.widthMeters, 300);
    assert.equal(result.world.heightMeters, 200);
    assert.equal(inspectSkyline(buildings, { ...camera, offsetY: buildings[0].height }).visible, 1);
    assert.equal(inspectSkyline(buildings, { ...camera, offsetY: buildings[0].totalHeight }).visible, 0);
    assert.equal(inspectSkyline([], camera).visible, 0);
  });

  for (const layerCacheMode of ['single', 'per-layer']) {
    test(layerCacheMode + ' counts actual draw calls after culling and cache reuse', () => {
      const scene = createSceneRenderer({ createCanvas: recordingCanvas });
      const ctx = recordingCanvas().getContext('2d');
      const state = { camera, buildings, buildingsVersion: 1, layerCacheMode };
      scene.render(ctx, state);
      assert.equal(scene.getLastDrawCount(), 2);
      scene.render(ctx, state);
      assert.equal(scene.getLastDrawCount(), 0);
      scene.render(ctx, { ...state, buildingsVersion: 2 });
      assert.equal(scene.getLastDrawCount(), 2);
      scene.resetCaches();
      assert.equal(scene.getLastDrawCount(), 0);
    });
  }

  test('dragging and viewport changes keep the panel within the stage', () => {
    const panel = { width: 300, height: 450 };
    const stage = { width: 720, height: 500 };
    assert.deepEqual(fitDiagnostics({ x: -1, y: 900 }, panel, stage), { x: 4, y: 46 });
    assert.deepEqual(fitDiagnostics({ x: 900, y: -4 }, panel, stage), { x: 416, y: 4 });
    assert.deepEqual(fitDiagnostics({ x: 900, y: 900 }, panel, panel), { x: 4, y: 4 });
  });
});
