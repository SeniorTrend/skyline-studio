import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { LIMITS } from '../src/constants.js';
import { createSeededRng } from '../src/math.js';
import {
  BENCH_PRESETS,
  buildNextBenchBuildingSpec,
  summarizeBenchSamples,
} from '../src/bench/headlessBench.js';

describe('headless benchmark scenario builder & stats', () => {
  test('BENCH_PRESETS defines 5x100 and 10x50 scenarios totaling 500 buildings each', () => {
    assert.deepEqual(BENCH_PRESETS['5x100'], { layers: 5, perLayer: 100 });
    assert.deepEqual(BENCH_PRESETS['10x50'], { layers: 10, perLayer: 50 });
  });

  test('buildNextBenchBuildingSpec distributes 500 buildings evenly across layers within world X limits', () => {
    for (const preset of [BENCH_PRESETS['5x100'], BENCH_PRESETS['10x50']]) {
      const rng = createSeededRng('bench-seed-1');
      const total = preset.layers * preset.perLayer;
      const countsByLayer = new Map();

      for (let i = 0; i < total; i++) {
        const spec = buildNextBenchBuildingSpec(i, {
          layers: preset.layers,
          perLayer: preset.perLayer,
          rng,
        });
        assert.ok(spec.x >= LIMITS.MIN_X && spec.x <= LIMITS.MAX_X, `x out of bounds: ${spec.x}`);
        assert.ok(spec.x >= 0 && spec.x <= 6000, `expected x in [0, 6000], got ${spec.x}`);
        assert.ok(spec.width >= LIMITS.MIN_WIDTH && spec.width <= LIMITS.MAX_WIDTH);
        assert.ok(spec.height >= LIMITS.MIN_BUILDING_HEIGHT && spec.height <= 420);
        countsByLayer.set(spec.layer, (countsByLayer.get(spec.layer) || 0) + 1);
      }

      assert.equal(countsByLayer.size, preset.layers);
      for (const [, count] of countsByLayer) {
        assert.equal(count, preset.perLayer);
      }
    }
  });

  test('summarizeBenchSamples computes avg, p95, max render times, FPS, and heap stats', () => {
    const samples = [
      { frameDeltaMs: 16.0, renderMs: 2.0, heapMB: 20.0 },
      { frameDeltaMs: 16.0, renderMs: 4.0, heapMB: 24.5 },
      { frameDeltaMs: 20.0, renderMs: 10.0, heapMB: 28.0 },
      { frameDeltaMs: 16.0, renderMs: 6.0, heapMB: 26.0 },
    ];
    const summary = summarizeBenchSamples(samples);
    assert.equal(summary.frames, 4);
    assert.equal(summary.avgRenderMs, 5.5);
    assert.equal(summary.maxRenderMs, 10.0);
    assert.equal(summary.p95RenderMs, 10.0);
    assert.equal(summary.startHeapMB, 20.0);
    assert.equal(summary.peakHeapMB, 28.0);
    assert.equal(summary.endHeapMB, 26.0);
    assert.ok(summary.avgFps > 55 && summary.avgFps < 62);
  });
});
