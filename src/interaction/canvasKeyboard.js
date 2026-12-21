// @ts-check
// Canvas-specific shortcuts defer to the application, dialogs and text editing.
import { defaultIsTypingTarget } from '../input/keybindings.js';

/** @param {Window} host @param {KeyboardEvent} event */
export function dialogOwnsKeyboard(host, event) {
  const source = event.target;
  if (source && 'closest' in source && typeof source.closest === 'function' && source.closest('dialog')) return true;
  return Boolean(host.document?.querySelector('dialog:modal'));
}

/**
 * @param {Window} target
 * @param {import('../types/interaction.js').CanvasKeyboardActions} actions
 */
export function createCanvasKeyboard(target, { onSpace, onZoomStep, onDeselect }) {
  /** @param {KeyboardEvent} event */
  function keydown(event) {
    if (event.defaultPrevented || defaultIsTypingTarget(event.target)) return;
    if (dialogOwnsKeyboard(target, event)) return;
    if ((event.metaKey || event.ctrlKey) && ['+', '=', '-', '_', '0'].includes(event.key)) return;
    if (event.code === 'Space') {
      event.preventDefault();
      onSpace(true);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      onZoomStep(0.2);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      onZoomStep(-0.2);
    } else if (event.key === 'Escape') {
      onDeselect();
    }
  }

  /** @param {KeyboardEvent} event */
  function keyup(event) {
    if (event.code === 'Space') onSpace(false);
  }

  target.addEventListener('keydown', keydown);
  target.addEventListener('keyup', keyup);
  return {
    destroy() {
      target.removeEventListener('keydown', keydown);
      target.removeEventListener('keyup', keyup);
    },
  };
}
