// @ts-check
// Context-aware right-click context menu for canvas buildings, empty sky, and sidebar building items.

import { renderIconSvg } from './icons.js';

/** @param {HTMLElement} menuEl */
export function createContextMenuController(menuEl) {
  let isOpen = false;
  /** @type {Element | null} */
  let previouslyFocused = null;

  function close() {
    if (!isOpen) return;
    isOpen = false;
    menuEl.hidden = true;
    menuEl.innerHTML = '';
    if (previouslyFocused && previouslyFocused.isConnected && previouslyFocused instanceof HTMLElement) {
      previouslyFocused.focus({ preventScroll: true });
    }
    previouslyFocused = null;
  }

  /** @param {{clientX: number, clientY: number, header?: string, items: import('../types/studio.js').MenuItem[]}} options */
  function open({ clientX, clientY, header, items }) {
    previouslyFocused = document.activeElement;
    menuEl.innerHTML = '';

    if (header) {
      const head = document.createElement('div');
      head.className = 'ctx-header';
      head.textContent = header;
      menuEl.appendChild(head);
    }

    for (const item of items) {
      if (item.type === 'divider') {
        const sep = document.createElement('div');
        sep.className = 'ctx-divider';
        sep.setAttribute('role', 'separator');
        menuEl.appendChild(sep);
        continue;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ctx-item${item.danger ? ' ctx-item-danger' : ''}`;
      btn.setAttribute('role', 'menuitem');
      btn.disabled = Boolean(item.disabled);

      const leftGroup = document.createElement('span');
      leftGroup.className = 'ctx-item-left';
      if (item.icon) {
        const iconWrap = document.createElement('span');
        iconWrap.className = 'ctx-item-icon';
        iconWrap.innerHTML = renderIconSvg(item.icon, { size: 14, strokeWidth: 1.9 });
        leftGroup.appendChild(iconWrap);
      }
      const labelSpan = document.createElement('span');
      labelSpan.textContent = item.label;
      leftGroup.appendChild(labelSpan);
      btn.appendChild(leftGroup);

      if (item.shortcut) {
        const kbd = document.createElement('span');
        kbd.className = 'ctx-shortcut';
        kbd.textContent = item.shortcut;
        btn.appendChild(kbd);
      }

      btn.addEventListener('click', () => {
        close();
        if (!item.disabled && typeof item.action === 'function') {
          item.action();
        }
      });

      menuEl.appendChild(btn);
    }

    menuEl.hidden = false;
    isOpen = true;

    // Position and clamp strictly within viewport bounds
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = menuEl.getBoundingClientRect();
    const x = Math.max(8, Math.min(clientX, vw - rect.width - 8));
    const y = Math.max(8, Math.min(clientY, vh - rect.height - 8));
    menuEl.style.left = `${x}px`;
    menuEl.style.top = `${y}px`;

    const firstEnabled = menuEl.querySelector('.ctx-item:not(:disabled)');
    if (firstEnabled instanceof HTMLElement) firstEnabled.focus({ preventScroll: true });
  }

  // Global dismissal & keyboard navigation
  /** @param {PointerEvent} e */
  const onPointerDown = (e) => {
    if (isOpen && e.target instanceof Node && !menuEl.contains(e.target)) close();
  };
  /** @param {KeyboardEvent} e */
  const onKeyDown = (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const buttons = [...menuEl.querySelectorAll('.ctx-item:not(:disabled)')];
      if (buttons.length === 0) return;
      const idx = buttons.findIndex(button => button === document.activeElement);
      const nextIdx =
        e.key === 'ArrowDown'
          ? (idx + 1 + buttons.length) % buttons.length
          : (idx - 1 + buttons.length) % buttons.length;
      const next = buttons[nextIdx];
      if (next instanceof HTMLElement) next.focus();
    }
  };

  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('wheel', close, { passive: true });
  window.addEventListener('blur', close);
  window.addEventListener('keydown', onKeyDown, true);

  function destroy() {
    close();
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('wheel', close);
    window.removeEventListener('blur', close);
    window.removeEventListener('keydown', onKeyDown, true);
  }

  return {
    open,
    close,
    isOpen: () => isOpen,
    destroy,
  };
}
