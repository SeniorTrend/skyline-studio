import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createCamera, worldToScreen } from '../src/camera.js';
import { readSkylineDocument } from '../src/storage/document.js';
import { createSceneRenderer } from '../src/render/scene.js';
import { startPan, movePan, zoomFromWheel } from '../src/interaction/cameraNavigation.js';
import { recordingCanvas } from './helpers/recordingCanvas.js';

describe('standalone elevation', () => {
  test('reads, draws, pans and zooms a supplied save without editor state or browser storage', () => {
    const { buildings } = readSkylineDocument(JSON.stringify({
      format: 'skyline-canvas-save',
      buildings: [{
        name: 'Sample',
        x: 175,
        width: 70,
        zones: [
          { kind: 'lobby', floors: 1, floorHeight: 8 },
          { kind: 'occupied', floors: 24, floorHeight: 4, taperLeftDeg: 5 },
        ],
      }],
    }));
    const tower = buildings[0];
    assert.equal(tower.height, 104);
    assert.ok(tower.zoneGeometries[1].topLeft > tower.x);
    const original = structuredClone(tower);
    const camera = createCamera(800, 480);
    const renderer = createSceneRenderer();
    const screen = recordingCanvas().getContext('2d');
    function draw(view) {
      screen.operations.length = 0;
      renderer.render(screen, { camera: view, buildings });
      const shadow = screen.operations.find(op => op.method === 'fillRect' && op.fill === 'rgba(35, 52, 72, 0.12)');
      assert.ok(shadow, 'tower rendered');
      assert.equal(shadow.args[0], Math.round(worldToScreen(view, tower.x, 0).x) + 1);
      return shadow.args[0];
    }
    const left = draw(camera);
    const pan = startPan(1, { x: 100, y: 100 });
    const moved = movePan(camera, pan, { x: 125, y: 100 });
    assert.equal(draw(moved.camera), left + 25);
    const zoomed = zoomFromWheel(moved.camera, { x: 100, y: 100 }, -100, false);
    assert.ok(draw(zoomed) > left + 25);
    assert.deepEqual(tower, original);
    renderer.resetCaches();
  });

  test('independent scenes never reuse another document’s frame for a matching camera and revision', () => {
    const camera = createCamera();
    const screen = recordingCanvas().getContext('2d');
    const first = createSceneRenderer({ createCanvas: recordingCanvas });
    const second = createSceneRenderer({ createCanvas: recordingCanvas });
    const state = { camera, buildings: [], buildingsVersion: 1 };
    first.render(screen, state);
    second.render(screen, state);
    const frames = screen.operations.filter(op => op.method === 'drawImage').map(op => op.args[0]);
    assert.equal(frames.length, 2);
    assert.notEqual(frames[0], frames[1]);
    first.resetCaches();
    assert.equal(frames[0].width, 0);
    assert.equal(frames[1].width, camera.viewportWidth);
    second.resetCaches();
  });
});
