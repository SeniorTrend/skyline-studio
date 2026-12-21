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

test('diagnostics and the FPS badge share one clock and release it independently', t => {
  const frames = new Set();
  const { requestAnimationFrame, cancelAnimationFrame } = globalThis;
  t.after(() => Object.assign(globalThis, { requestAnimationFrame, cancelAnimationFrame }));
  globalThis.requestAnimationFrame = callback => {
    frames.add(callback);
    return callback;
  };
  globalThis.cancelAnimationFrame = callback => frames.delete(callback);
  function tick(time) {
    assert.equal(frames.size, 1);
    const [callback] = frames;
    frames.delete(callback);
    callback(time);
  }
  const hud = createFpsHudController();
  const samples = [];
  const read = metrics => samples.push(metrics);
  hud.setEnabled(false, read);
  hud.recordRenderMs(4);
  tick(1000);
  hud.setEnabled(true, read);
  tick(1100);
  assert.equal(samples.length, 1);
  tick(1250);
  assert.equal(samples[1].sampleCount, 3);
  assert.equal(samples[1].avgRenderMs, 4);
  hud.setEnabled(true);
  tick(1500);
  assert.equal(samples.length, 2);
  hud.setEnabled(false, read);
  tick(1750);
  assert.equal(samples.length, 3);
  hud.setEnabled(false);
  assert.equal(frames.size, 0);
  hud.setEnabled(false, read);
  hud.destroy();
  assert.equal(frames.size, 0);
});
