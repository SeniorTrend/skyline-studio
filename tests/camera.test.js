import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CAMERA_LIMITS,
  clampCameraPan,
  createCamera,
  frameSkylineDefault,
  getVisibleWorldMetrics,
  panByScreenDelta,
  screenToWorld,
  worldToScreen,
  zoomAtScreenPoint,
} from '../src/camera.js';

describe('camera', () => {
  test('default scale is strictly 1:1 (1m = 1 CSS px) across arbitrary aspect ratios', () => {
    const viewports = [
      [1600, 900],
      [1280, 720],
      [1000, 1000],
      [2560, 1080],
      [800, 950],
    ];

    for (const [w, h] of viewports) {
      const cam = createCamera(w, h);
      const metrics = getVisibleWorldMetrics(cam);
      assert.equal(cam.zoom, 1.0);
      assert.equal(metrics.pxPerMeter, 1.0);
      assert.equal(metrics.widthMeters, w);
      assert.equal(metrics.heightMeters, h);

      const p0 = worldToScreen(cam, 100, 0);
      const p1 = worldToScreen(cam, 100, 100);
      assert.equal(p0.y - p1.y, 100);
    }
  });

  test('zoom clamps between 1.0x and 2.0x and anchors world coordinate under cursor', () => {
    let cam = createCamera(1600, 900);
    cam = frameSkylineDefault(cam, { minX: 100, maxX: 1000, maxHeight: 300 });

    const anchorX = 640;
    const anchorY = 520;
    const beforeWorld = screenToWorld(cam, anchorX, anchorY);

    const zoomed2x = zoomAtScreenPoint(cam, 2.0, anchorX, anchorY);
    assert.equal(zoomed2x.zoom, CAMERA_LIMITS.MAX_ZOOM);
    const afterWorld = screenToWorld(zoomed2x, anchorX, anchorY);
    assert.ok(Math.abs(beforeWorld.x - afterWorld.x) < 1e-6);
    assert.ok(Math.abs(beforeWorld.y - afterWorld.y) < 1e-6);

    assert.equal(zoomAtScreenPoint(cam, 5.0, anchorX, anchorY).zoom, 2.0);
    assert.equal(zoomAtScreenPoint(cam, 0.25, anchorX, anchorY).zoom, 1.0);
  });

  test('panByScreenDelta shifts world coordinates inversely by screen pixels / zoom', () => {
    const cam = zoomAtScreenPoint(createCamera(1600, 900), 2.0, 800, 450);
    const panned = panByScreenDelta(cam, 100, -40);
    assert.equal(panned.offsetX, cam.offsetX - 50);
    assert.equal(panned.offsetY, cam.offsetY - 20);
  });

  test('mobile portrait bottomInsetPx keeps ground datum cleanly above bottom sheet', () => {
    const cam = createCamera(390, 760);
    const framed = frameSkylineDefault(cam, { minX: 100, maxX: 900, maxHeight: 300 }, 0, 340);
    const groundScreen = worldToScreen(framed, 500, 0);
    assert.equal(groundScreen.y, 760 - (CAMERA_LIMITS.DEFAULT_GROUND_MARGIN_PX + 340));
  });

  test('lowest Y pan restriction prevents dragging endlessly underground', () => {
    const cam = createCamera(1440, 820);
    const clamped = clampCameraPan({ ...cam, offsetY: -600 });
    assert.ok(
      clamped.offsetY >= -120.1,
      `Expected lowest Y clamp to stay above -120 m at 1x zoom, got ${clamped.offsetY}`
    );
  });
});
