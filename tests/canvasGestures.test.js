import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createCamera, screenToWorld } from '../src/camera.js';
import { createInteractionController, INTERACTION_STATES } from '../src/interaction.js';

function canvasFixture(t) {
  const canvas = new EventTarget();
  const captures = new Set();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  globalThis.window = new EventTarget();
  Object.assign(canvas, {
    classList: { toggle() {} }, style: {},
    getBoundingClientRect: () => ({ left: 10, top: 20 }),
    setPointerCapture: pointer => captures.add(pointer),
    hasPointerCapture: pointer => captures.has(pointer),
    releasePointerCapture: pointer => captures.delete(pointer),
  });
  let camera = createCamera();
  const selections = [];
  const controller = createInteractionController(canvas, {
    store: { hitTest: () => null, getByKey: () => null },
    getSelectedKey: () => 'selected',
    onSelectBuilding: key => selections.push(key),
    getCamera: () => camera,
    setCamera: next => { camera = next; },
    onRender() {}, onHudUpdate() {},
  });
  t.after(() => {
    controller.destroy();
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else delete globalThis.window;
  });
  const send = (type, pointerId, x, y, extra = {}) => {
    const event = new Event(type, { cancelable: true });
    canvas.dispatchEvent(Object.assign(event, { pointerId, button: 0, clientX: x + 10, clientY: y + 20, ...extra }));
    return event;
  };
  return { send, getCamera: () => camera, controller, captures, selections };
}

describe('camera gestures in the editor', () => {
  test('dragging sky keeps selection and ignores a foreign pointer release', t => {
    const { send, getCamera, selections, controller } = canvasFixture(t);
    send('pointerdown', 1, 300, 250);
    send('pointerup', 2, 300, 250);
    assert.equal(controller.getState(), INTERACTION_STATES.PANNING);
    send('pointermove', 1, 315, 250);
    send('pointerup', 1, 315, 250);
    assert.equal(getCamera().offsetX, -15);
    assert.deepEqual(selections, []);
    send('pointerdown', 1, 300, 250);
    send('pointerup', 1, 300, 250);
    assert.deepEqual(selections, [null]);
  });

  test('wheel keeps the anchor stationary and pinch follows its midpoint', t => {
    const { send, getCamera, controller } = canvasFixture(t);
    const before = screenToWorld(getCamera(), 400, 200);
    assert.equal(send('wheel', 1, 400, 200, { deltaY: -100 }).defaultPrevented, true);
    assert.deepEqual(screenToWorld(getCamera(), 400, 200), before);
    const zoom = getCamera().zoom;
    assert.ok(zoom > 1);
    send('pointerdown', 1, 300, 200);
    send('pointerdown', 2, 500, 200);
    send('pointermove', 2, 600, 200);
    assert.equal(controller.getState(), INTERACTION_STATES.PINCHING);
    assert.equal(getCamera().zoom, 1.5 * zoom);
    assert.deepEqual(screenToWorld(getCamera(), 450, 200), before);
    controller.destroy();
    const after = getCamera();
    send('wheel', 1, 400, 200, { deltaY: 250 });
    assert.equal(getCamera(), after);
  });
});

test('blur and teardown release active pointers and reset the interaction state', t => {
  const { send, controller, captures } = canvasFixture(t);
  send('pointerdown', 1, 300, 200);
  send('pointerdown', 2, 500, 200);
  globalThis.window.dispatchEvent(new Event('blur'));
  assert.equal(controller.getState(), INTERACTION_STATES.IDLE);
  assert.equal(captures.size, 0);
  send('pointerdown', 1, 300, 200);
  controller.destroy();
  assert.equal(controller.getState(), INTERACTION_STATES.IDLE);
  assert.equal(captures.size, 0);
});
