import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createCamera, screenToWorld } from '../src/camera.js';
import { createInteractionController, INTERACTION_STATES } from '../src/interaction.js';

function canvasFixture(t, overrides = {}) {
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
    ...overrides,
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
  return { canvas, send, getCamera: () => camera, controller, captures, selections };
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

test('a pinch interrupting a move closes exactly one editing transaction', t => {
  const transactions = [];
  const { send, captures } = canvasFixture(t, {
    store: {
      hitTest: () => ({ key: 'tower', name: 'Tower', x: 300 }),
      getByKey: () => null,
    },
    applyDrag(change) {
      assert.deepEqual(change, { type: 'building', buildingKey: 'tower', patch: { x: 315 } });
      return true;
    },
    onDragStart: label => transactions.push(label),
    onDragEnd: mutated => transactions.push(mutated),
  });
  send('pointerdown', 1, 300, 200);
  send('pointermove', 1, 315, 200, { shiftKey: true });
  send('pointerdown', 2, 500, 200);
  send('pointerup', 1, 315, 200);
  send('pointerup', 2, 500, 200);
  assert.deepEqual(transactions, ['Move Tower', true]);
  assert.equal(captures.size, 0);
});

test('browser zoom shortcuts bypass camera controls', t => {
  const steps = [];
  canvasFixture(t, { onZoomStep: step => steps.push(step) });
  for (const modifier of ['ctrlKey', 'metaKey']) {
    for (const key of ['+', '=', '-', '_', '0']) {
      const event = Object.assign(new Event('keydown', { cancelable: true }), { key, [modifier]: true });
      globalThis.window.dispatchEvent(event);
      assert.equal(event.defaultPrevented, false);
    }
  }
  assert.deepEqual(steps, []);
  for (const key of ['+', '-']) globalThis.window.dispatchEvent(Object.assign(new Event('keydown'), { key }));
  assert.deepEqual(steps, [0.2, -0.2]);
});

test('canvas shortcuts yield to dialogs and already handled keys', t => {
  const zoomSteps = [];
  const { selections } = canvasFixture(t, { onZoomStep: step => zoomSteps.push(step) });
  const keydown = (key, handled = false) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
    if (handled) event.preventDefault();
    globalThis.window.dispatchEvent(event);
  };
  keydown('+', true);
  globalThis.window.closest = () => ({ open: true });
  keydown('Escape');
  keydown('+');
  assert.deepEqual(selections, []);
  assert.deepEqual(zoomSteps, []);
  globalThis.window.closest = () => null;
  // A Tab at the edge of a native modal can send keys to the document body.
  globalThis.window.document = { querySelector: selector => selector === 'dialog:modal' };
  keydown('Escape');
  keydown('+');
  assert.deepEqual(selections, []);
  assert.deepEqual(zoomSteps, []);
  globalThis.window.document = { querySelector: () => null };
  keydown('+');
  keydown('Escape');
  assert.deepEqual(selections, [null]);
  assert.deepEqual(zoomSteps, [0.2]);
});

test('hover cursor distinguishes sky, another building and the selected building', t => {
  let hit = null;
  const { canvas, send } = canvasFixture(t, { store: { getByKey: () => null, hitTest: () => hit } });
  for (const [building, cursor] of [[null, 'grab'], [{ key: 'other' }, 'pointer'], [{ key: 'selected' }, 'move']]) {
    hit = building;
    send('pointermove', 1, 220, 180);
    assert.equal(canvas.style.cursor, cursor);
  }
});
