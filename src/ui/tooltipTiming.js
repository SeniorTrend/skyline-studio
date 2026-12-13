// @ts-check
const STATES = Object.freeze({ HIDDEN: 'hidden', WAITING: 'waiting', VISIBLE: 'visible', LEAVING: 'leaving' });

/** @param {() => void} dismiss */
export function createTooltipTiming(dismiss) {
  /** @typedef {typeof STATES[keyof typeof STATES]} State */
  /** @type {State} */
  let state = STATES.HIDDEN;
  /** @type {number | undefined} */
  let timer;

  /** @param {State} next */
  function transition(next) {
    clearTimeout(timer);
    timer = undefined;
    state = next;
  }
  function hide() {
    transition(STATES.HIDDEN);
    dismiss();
  }
  /** @param {() => void} show */
  function enter(show, immediate = false) {
    function reveal() {
      transition(STATES.VISIBLE);
      show();
    }
    if (immediate) return reveal();
    transition(STATES.WAITING);
    timer = setTimeout(reveal, 180);
  }
  function leave() {
    if (state === STATES.HIDDEN) return;
    transition(STATES.LEAVING);
    timer = setTimeout(hide, 55);
  }
  return { enter, leave, hide, destroy: hide };
}
