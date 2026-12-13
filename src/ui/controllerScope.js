// @ts-check
// One lifetime for a controller's listeners, frames and other owned resources.
/** @param {{requestFrame?: typeof requestAnimationFrame, cancelFrame?: typeof cancelAnimationFrame}} [options] */
export function createControllerScope({
  requestFrame = callback => requestAnimationFrame(callback),
  cancelFrame = handle => cancelAnimationFrame(handle),
} = {}) {
  const controller = new AbortController();
  const { signal } = controller;
  /** @type {Set<number>} */
  const frames = new Set();
  /** @type {Array<() => void>} */
  const cleanup = [];

  /**
   * @template {keyof WindowEventMap | 'cancel' | 'close'} K
   * @param {EventTarget | null | undefined} target
   * @param {K} type
   * @param {(event: (WindowEventMap & HTMLElementEventMap)[K]) => void} callback
   */
  function listen(target, type, callback, capture = false) {
    target?.addEventListener(type, /** @type {EventListener} */ (callback), { capture, signal });
  }

  /** @param {FrameRequestCallback} callback */
  function frame(callback) {
    if (signal.aborted) return;
    const handle = requestFrame(time => {
      frames.delete(handle);
      callback(time);
    });
    frames.add(handle);
    return handle;
  }

  // A resize clears the canvas immediately. A synchronous redraw supersedes a queued paint.
  /** @param {() => void} paint */
  function coalesceFrame(paint) {
    /** @type {number | undefined} */
    let pending;
    function draw() {
      pending = undefined;
      if (!signal.aborted) paint();
    }
    function request() {
      pending ??= frame(draw);
    }
    function flush() {
      if (pending !== undefined && frames.delete(pending)) cancelFrame(pending);
      draw();
    }
    return { request, flush };
  }

  /** @param {() => void} callback */
  function onDestroy(callback) {
    if (signal.aborted) callback();
    else cleanup.push(callback);
  }
  function destroy() {
    if (signal.aborted) return;
    controller.abort();
    for (const handle of frames) cancelFrame(handle);
    frames.clear();
    while (cleanup.length) cleanup.pop()?.();
  }
  return { signal, listen, frame, coalesceFrame, onDestroy, destroy };
}
