import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BUILDING_LAYERS,
  INTERNAL_BUILDING_LAYERS,
  LIMITS,
  createBuildingStore,
  getLayerOrder,
  getOrderedActiveLayers,
  hitTestBuildings,
  normalizeBuilding,
  normalizeLayer,
} from '../src/model.js';

describe('multi-layer normalization and ordering', () => {
  test('preserves user-facing 2-layer enum while exposing 10 internal layers', () => {
    assert.deepEqual(BUILDING_LAYERS, ['background', 'foreground']);
    assert.equal(LIMITS.MAX_LAYERS, 10);
    assert.equal(INTERNAL_BUILDING_LAYERS.length, 10);
    assert.equal(INTERNAL_BUILDING_LAYERS[0], 'layer-0');
    assert.equal(INTERNAL_BUILDING_LAYERS[9], 'layer-9');
  });

  test('normalizeLayer accepts aliases, layer-0..layer-9, and integers 0..9, rejecting out-of-range inputs', () => {
    assert.equal(normalizeLayer('background'), 'background');
    assert.equal(normalizeLayer('foreground'), 'foreground');
    assert.equal(normalizeLayer('layer-0'), 'layer-0');
    assert.equal(normalizeLayer('layer-9'), 'layer-9');
    assert.equal(normalizeLayer(0), 'layer-0');
    assert.equal(normalizeLayer(5), 'layer-5');
    assert.equal(normalizeLayer(9), 'layer-9');

    assert.equal(normalizeLayer(-1), 'foreground');
    assert.equal(normalizeLayer(10), 'foreground');
    assert.equal(normalizeLayer('layer-10'), 'foreground');
    assert.equal(normalizeLayer('unknown'), 'foreground');
    assert.equal(normalizeLayer(null), 'foreground');
    assert.equal(normalizeLayer(undefined), 'foreground');
  });

  test('getLayerOrder maps depth back-to-front', () => {
    assert.equal(getLayerOrder('background'), 0);
    assert.equal(getLayerOrder('layer-0'), 0);
    assert.equal(getLayerOrder('foreground'), 1);
    assert.equal(getLayerOrder('layer-1'), 1);
    assert.equal(getLayerOrder('layer-9'), 9);
  });

  test('getOrderedActiveLayers sorts active layers ascending and hitTestBuildings checks front-to-back', () => {
    const b0 = normalizeBuilding({ key: 'b0', x: 100, width: 40, height: 150, layer: 'layer-0' });
    const b4 = normalizeBuilding({ key: 'b4', x: 100, width: 40, height: 150, layer: 'layer-4' });
    const b9 = normalizeBuilding({ key: 'b9', x: 100, width: 40, height: 150, layer: 'layer-9' });

    const active = getOrderedActiveLayers([b9, b0, b4]);
    assert.deepEqual(active, ['layer-0', 'layer-4', 'layer-9']);

    const hit = hitTestBuildings([b0, b9, b4], 120, 80);
    assert.equal(hit?.key, 'b9');

    const bg = normalizeBuilding({ key: 'bg', x: 200, width: 40, height: 150, layer: 'background' });
    const fg = normalizeBuilding({ key: 'fg', x: 200, width: 40, height: 150, layer: 'foreground' });
    assert.equal(hitTestBuildings([fg, bg], 220, 80)?.key, 'fg');
  });
});

describe('buildingStore un-hardcoded maxBuildings and layerVersions', () => {
  test('defaults to 100-building cap when maxBuildings is omitted', () => {
    const store = createBuildingStore();
    for (let i = 0; i < 100; i++) {
      assert.ok(store.add({ x: i * 50, width: 30, height: 100 }));
    }
    assert.equal(store.getAll().length, 100);
    assert.equal(store.add({ x: 6000, width: 30, height: 100 }), null);
  });

  test('supports custom maxBuildings (500) in add and replaceAll', () => {
    const store = createBuildingStore([], { maxBuildings: 500 });
    for (let i = 0; i < 500; i++) {
      const added = store.add({
        x: (i % 100) * 45,
        width: 30,
        height: 100,
        layer: `layer-${i % 10}`,
      });
      assert.ok(added, `expected building ${i} to be added`);
    }
    assert.equal(store.getAll().length, 500);
    assert.equal(store.add({ x: 100, width: 30, height: 100 }), null);

    const bulk = Array.from({ length: 505 }, (_, i) => ({
      key: `bulk-${i}`,
      x: (i % 100) * 45,
      width: 30,
      height: 100,
      layer: `layer-${i % 5}`,
    }));
    store.replaceAll(bulk);
    assert.equal(store.getAll().length, 500);
  });

  test('tracks per-layer mutation versions on add, update, layer move, and remove', () => {
    const store = createBuildingStore([], { maxBuildings: 500 });
    const b1 = store.add({ x: 100, width: 30, height: 100, layer: 'layer-2' });
    const vAfterAdd = { ...store.getLayerVersions() };
    assert.equal(vAfterAdd['layer-2'], 1);
    assert.equal(vAfterAdd['layer-3'], undefined);

    store.update(b1.key, { x: 120 });
    assert.equal(store.getLayerVersions()['layer-2'], 2);

    store.update(b1.key, { layer: 'layer-3' });
    assert.equal(store.getLayerVersions()['layer-2'], 3);
    assert.equal(store.getLayerVersions()['layer-3'], 1);

    store.remove(b1.key);
    assert.equal(store.getLayerVersions()['layer-3'], 2);
  });
});
