// @ts-check
const STATES = Object.freeze({ IDLE: 'idle', ACTIVE: 'active' });

// Share pointer ownership between the drag and resize implementations.
/**
 * @template {object} Origin
 * @param {import('../../types/controllers.js').Scope} scope
 * @param {Window} host
 * @param {Element} handle
 * @param {{
 *   start(event: PointerEvent): Origin | undefined,
 *   move(event: PointerEvent, origin: Origin): void,
 *   end(origin: Origin): void
 * }} callbacks
 */
export function bindPanelGesture(scope, host, handle, { start, move, end }) {
  /** @typedef {{kind: 'idle'} | {kind: 'active', pointer: number, origin: Origin}} Gesture */
  /** @type {Gesture} */
  let state = { kind: STATES.IDLE };
  /** @param {Gesture} next */
  function transition(next) {
    const previous = state;
    state = next;
    if (previous.kind === STATES.ACTIVE) {
      if (handle.hasPointerCapture?.(previous.pointer)) handle.releasePointerCapture(previous.pointer);
      end(previous.origin);
    }
  }
  /** @param {PointerEvent} [event] */
  function finish(event) {
    if (state.kind !== STATES.ACTIVE) return;
    if (event?.pointerId != null && state.pointer !== event.pointerId) return;
    transition({ kind: STATES.IDLE });
  }
  scope.listen(handle, 'pointerdown', event => {
    if (state.kind !== STATES.IDLE || event.button !== 0) return;
    const origin = start(event);
    if (!origin) return;
    event.preventDefault();
    transition({ kind: STATES.ACTIVE, pointer: event.pointerId, origin });
    handle.setPointerCapture?.(event.pointerId);
  });
  scope.listen(handle, 'pointermove', event => {
    if (state.kind === STATES.ACTIVE && state.pointer === event.pointerId) move(event, state.origin);
  });
  scope.listen(handle, 'pointercancel', finish);
  scope.listen(handle, 'pointerup', finish);
  scope.listen(handle, 'lostpointercapture', finish);
  scope.listen(host, 'blur', () => finish());
  scope.onDestroy(finish);
  return finish;
}
