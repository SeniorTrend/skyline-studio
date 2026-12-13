import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFpsHudController } from '../src/perf/fpsCounter.js';

test('frame diagnostics schedule one loop and cancel it fully when disabled or destroyed', t => {
  const requests = new Set();
  const previousRequest = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  t.after(() => {
    globalThis.requestAnimationFrame = previousRequest;
    globalThis.cancelAnimationFrame = previousCancel;
  });
  globalThis.requestAnimationFrame = callback => {
    const handle = { callback };
    requests.add(handle);
    return handle;
  };
  globalThis.cancelAnimationFrame = handle => requests.delete(handle);
  const hud = createFpsHudController();
  assert.equal(requests.size, 0);
  hud.setEnabled(true);
  hud.setEnabled(true);
  assert.equal(requests.size, 1);
  const [request] = requests;
  requests.delete(request);
  request.callback(1000);
  assert.equal(requests.size, 1);
  hud.setEnabled(false);
  assert.equal(requests.size, 0);
  hud.setEnabled(true);
  hud.destroy();
  assert.equal(requests.size, 0);
});
