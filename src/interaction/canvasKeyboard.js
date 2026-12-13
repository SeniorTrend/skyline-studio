// Canvas-specific shortcuts defer to the application, dialogs and text editing.
import { defaultIsTypingTarget } from '../input/keybindings.js';

export function createCanvasKeyboard(target, { onSpace, onZoomStep, onDeselect }) {
  function keydown(event) {
    if (event.defaultPrevented || event.target?.closest?.('dialog') || defaultIsTypingTarget(event.target)) return;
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
