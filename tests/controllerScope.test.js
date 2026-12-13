import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createControllerScope } from '../src/ui/controllerScope.js';
import { createDownload } from '../src/ui/download.js';

describe('controller lifetime', () => {
  test('download URLs expire once and disposal immediately releases remaining URLs', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const released = [];
    t.mock.method(URL, 'createObjectURL', blob => blob.name);
    t.mock.method(URL, 'revokeObjectURL', url => released.push(url));
    const scope = createControllerScope();
    globalThis.document = {
      createElement: () => ({ click() {}, remove() {} }),
      body: { appendChild() {} },
    };
    t.after(() => { delete globalThis.document; });
    const download = createDownload(scope);
    download({ name: 'first' }, 'first.svg');
    t.mock.timers.tick(1500);
    assert.deepEqual(released, ['first']);
    download({ name: 'second' }, 'second.json');
    scope.destroy();
    download({ name: 'stale' }, 'stale.png');
    t.mock.timers.tick(1500);
    assert.deepEqual(released, ['first', 'second']);
    assert.equal(URL.createObjectURL.mock.callCount(), 2);
  });

  test('synchronous resize consumes a pending frame and a later render can still be requested', () => {
    const frames = new Map();
    const scope = createControllerScope({
      requestFrame(callback) { frames.set(callback, callback); return callback; },
      cancelFrame: key => frames.delete(key),
    });
    let paints = 0;
    const paint = scope.coalesceFrame(() => paints++);
    paint.request();
    paint.request();
    assert.equal(frames.size, 1);
    paint.flush();
    assert.equal(frames.size, 0);
    assert.equal(paints, 1);
    paint.request();
    for (const callback of frames.values()) callback();
    assert.equal(paints, 2);
    scope.destroy();
    paint.flush();
    assert.equal(paints, 2);
  });

  test('a remount leaves only the new listeners and pending frames', () => {
    const frames = new Map();
    const target = new EventTarget();
    let count = 0;
    function mount() {
      const scope = createControllerScope({
        requestFrame(callback) { frames.set(callback, callback); return callback; },
        cancelFrame: key => frames.delete(key),
      });
      scope.listen(target, 'edit', () => count++);
      scope.frame(() => count++);
      return scope;
    }
    const previous = mount();
    previous.destroy();
    previous.destroy();
    const current = mount();
    target.dispatchEvent(new Event('edit'));
    assert.equal(count, 1);
    assert.equal(frames.size, 1);
    current.destroy();
    assert.equal(frames.size, 0);
  });
});

import { bindPanelGesture } from '../src/ui/studio/panelGesture.js';

test('panel capture ignores additional pointers and cancels on blur and disposal', () => {
  const host = new EventTarget();
  const handle = new EventTarget();
  const moves = [];
  const ends = [];
  const scope = createControllerScope();
  bindPanelGesture(scope, host, handle, {
    start: e => ({ startX: e.clientX }),
    move: (e, drag) => moves.push(e.clientX - drag.startX),
    end: () => ends.push('end'),
  });
  function pointer(type, pointerId, clientX) {
    handle.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, button: 0 }));
  }
  pointer('pointerdown', 1, 0);
  pointer('pointerdown', 2, 7);
  pointer('pointermove', 2, 9);
  pointer('pointerup', 2, 9);
  pointer('pointermove', 1, 12);
  host.dispatchEvent(new Event('blur'));
  pointer('pointermove', 1, 14);
  pointer('pointerdown', 3, 17);
  scope.destroy();
  pointer('pointermove', 3, 20);
  assert.deepEqual(moves, [12]);
  assert.equal(ends.length, 2);
});
