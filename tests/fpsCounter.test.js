import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyFpsHealth,
  createFpsTracker,
  readJsHeapMemoryMB,
} from '../src/perf/fpsCounter.js';
import { createUiPrefsStore } from '../src/uiPrefs.js';
import { createMockStorage } from './helpers/mockStorage.js';

describe('fpsCounter performance tracker', () => {
  test('computes accurate FPS, 1% low, and sparkline history over a rolling 1-second window', () => {
    const tracker = createFpsTracker({ windowMs: 1000, maxHistory: 10 });
    // Simulate 59 smooth 16ms frames + 1 hitch frame of 50ms (20 FPS)
    let t = 0;
    tracker.recordFrame(t);
    for (let i = 0; i < 59; i++) {
      t += 16;
      tracker.recordFrame(t);
    }
    t += 50; // 1% low hitch
    tracker.recordFrame(t);

    const metrics = tracker.getMetrics(t, { pushHistory: true });
    assert.ok(metrics.fps >= 55 && metrics.fps <= 62, `expected ~60 FPS, got ${metrics.fps}`);
    assert.equal(metrics.onePercentLow, 20, '1% low should capture the 50ms hitch frame');
    assert.equal(metrics.history.length, 1);
    assert.equal(classifyFpsHealth(metrics.fps), 'good');
  });

  test('prunes frames older than the rolling window and tracks average render duration', () => {
    const tracker = createFpsTracker({ windowMs: 1000 });
    for (let i = 0; i <= 30; i++) {
      tracker.recordFrame(i * 16.67);
    }
    for (let i = 0; i <= 25; i++) {
      tracker.recordFrame(2000 + i * 40);
    }
    tracker.recordRenderDuration(2.4);
    tracker.recordRenderDuration(3.6);

    const metrics = tracker.getMetrics(3000);
    assert.equal(metrics.fps, 25);
    assert.equal(metrics.onePercentLow, 25);
    assert.equal(metrics.avgRenderMs, 3.0);
    assert.equal(classifyFpsHealth(metrics.fps), 'low');
    assert.equal(classifyFpsHealth(42), 'warn');

    tracker.reset();
    assert.equal(tracker.getMetrics(3000).fps, 0);
    assert.equal(tracker.getMetrics(3000).onePercentLow, 0);
    assert.equal(tracker.getMetrics(3000).avgRenderMs, 0);
  });

  test('reads Chromium JS heap memory safely and returns null when unsupported', () => {
    assert.equal(readJsHeapMemoryMB({}), null);
    assert.equal(
      readJsHeapMemoryMB({ memory: { usedJSHeapSize: 24 * 1024 * 1024 } }),
      24
    );
  });

  test('persists experimental.showFps preference in uiPrefsStore', () => {
    const mockStorage = createMockStorage();
    const prefs1 = createUiPrefsStore(mockStorage);
    assert.equal(prefs1.get().experimental.showFps, false);

    prefs1.update({ experimental: { showFps: true } });
    const prefs2 = createUiPrefsStore(mockStorage);
    assert.equal(prefs2.get().experimental.showFps, true);
  });
});
