// @ts-check
import { createTooltipTiming } from './tooltipTiming.js';
import { requiredElement } from './controls.js';
// Universal Rich Studio Tooltip engine shared by both Classic Studio UI and Pro Ribbon UI.
// Guarantees crisp, consistent tooltips on every interactive button, tab, swatch, input, and menu entry.

import { lookupGlossary } from './tooltipGlossary.js';
export { stripTooltipNotes } from './tooltipGlossary.js';

/** @param {{onHoverChange?: (info: {title:string, desc:string} | null) => void}} [options] */
export function createTooltipController({ onHoverChange } = {}) {
  let tooltip = document.getElementById('rich-tooltip');
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.id = 'rich-tooltip';
    tooltip.className = 'rich-tooltip';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.hidden = true;
    tooltip.innerHTML = `
      <div class="rich-tooltip-head">
        <span class="rich-tooltip-title" id="rtip-title"></span>
        <kbd class="rich-tooltip-kbd" id="rtip-kbd" hidden></kbd>
      </div>
      <p class="rich-tooltip-desc" id="rtip-desc"></p>
      <p class="rich-tooltip-tip" id="rtip-hint" hidden></p>
    `;
    document.body.appendChild(tooltip);
  }

  const tipEl = tooltip;
  const titleEl = requiredElement('rtip-title');
  const kbdEl = requiredElement('rtip-kbd');
  const descEl = requiredElement('rtip-desc');
  const hintEl = requiredElement('rtip-hint');

  let enabled = true;
  /** @type {HTMLElement | null} */
  let activeTarget = null;
  const timing = createTooltipTiming(() => {
    activeTarget = null;
    tipEl.hidden = true;
    onHoverChange?.(null);
  });
  const { hide } = timing;

  const INTERACTIVE_SEL = [
    '[data-tip-title]',
    '[data-tip-desc]',
    '[title]',
    'button',
    'select',
    'input:not([type="hidden"])',
    'a.btn',
    'a.ribbon-qat-btn',
    'summary',
    'label',
    'h2',
    'h3',
    '.group-label',
    '.all-mode-label',
    '.ribbon-group-label',
    '.compass-indicator',
    '.scale-readout',
    '.viewport-readout',
    '.floor-summary',
    '.building-count',
    '.save-status-text',
  ].join(', ');

  /** @param {HTMLElement} el @param {string} title @param {string} ownText */
  function describeControl(el, title, ownText) {
    const gloss = lookupGlossary(title) || lookupGlossary(ownText);
    if (gloss) {
      return gloss;
    } else if (el.tagName === 'INPUT' || el.tagName === 'SELECT') {
      return `Adjust ${title.toLowerCase()}.`;
    } else if (el.classList.contains('roster-item-btn')) {
      return 'Click to select and inspect this building. Right-click for quick actions.';
    } else if (el.classList.contains('save-item-btn')) {
      return 'Click to load this browser savefile as your active skyline.';
    } else if (el.classList.contains('scale-readout')) {
      return 'Current metric elevation scale (1:1 default means 1 meter = 1 CSS pixel).';
    } else if (el.classList.contains('viewport-readout')) {
      return 'Visible world corridor dimensions in meters (width × height).';
    } else if (el.classList.contains('floor-summary')) {
      return 'Layer, structural roof height, compulsory bulkhead height, architectural tip, and total floor count.';
    } else if (el.classList.contains('building-count')) {
      return 'Active building count out of the 100-building per-savefile limit.';
    } else if (el.classList.contains('save-status-text')) {
      return 'Live browser autosave status for the active savefile.';
    }
    return '';
  }

  /** @param {HTMLElement} el */
  function extractTooltipContent(el) {
    if (!el || el.closest('.rich-tooltip') || el.closest('.tour-layer')) return null;

    // Suppress native browser title tooltip so it never overlaps our studio tooltip
    if (el.hasAttribute('title')) {
      const raw = el.getAttribute('title');
      if (raw) el.dataset.nativeTip = raw;
      el.removeAttribute('title');
    }

    let title = el.dataset.tipTitle || '';
    let desc = el.dataset.tipDesc || el.dataset.nativeTip || '';
    const shortcut = el.dataset.tipShortcut || '';
    const hint = el.dataset.tipHint || '';

    // Fallback for any label, heading, or control without explicit data-tip or title
    if (!title && !desc) {
      const aria = el.getAttribute('aria-label');
      let labelText = '';
      if (el.id) {
        const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lbl) labelText = lbl.textContent.replace(/\s+/g, ' ').trim();
      }
      const ownText = el.textContent ? el.textContent.replace(/\s+/g, ' ').trim() : '';
      title = aria || labelText || (ownText.length <= 48 ? ownText : ownText.slice(0, 48)) || el.getAttribute('placeholder') || '';
      if (!title) return null;

      desc = describeControl(el, title, ownText);
    }

    if (!title && desc) {
      title = el.getAttribute('aria-label') || el.textContent.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Info';
    }
    return { title, desc, shortcut, hint };
  }

  /** @param {HTMLElement} target */
  function positionTooltip(target) {
    const rect = target.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const pad = 8;
    let left = rect.left;
    let top = rect.bottom + 7;

    if (left + tipRect.width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - tipRect.width - pad);
    }
    if (left < pad) left = pad;
    if (top + tipRect.height > window.innerHeight - pad) {
      top = Math.max(pad, rect.top - tipRect.height - 7);
    }
    tipEl.style.left = `${Math.round(left)}px`;
    tipEl.style.top = `${Math.round(top)}px`;
  }

  /** @param {HTMLElement} target */
  function showFor(target, immediate = false) {
    const info = extractTooltipContent(target);
    if (!info) return;
    activeTarget = target;
    onHoverChange?.(info);

    if (!enabled) return;

    const renderNow = () => {
      if (activeTarget !== target || !target.isConnected) return;
      titleEl.textContent = info.title;
      if (info.shortcut) {
        kbdEl.textContent = info.shortcut;
        kbdEl.hidden = false;
      } else {
        kbdEl.hidden = true;
      }
      if (info.desc && info.desc !== info.title) {
        descEl.textContent = info.desc;
        descEl.hidden = false;
      } else {
        descEl.hidden = true;
      }
      if (info.hint) {
        hintEl.textContent = info.hint;
        hintEl.hidden = false;
      } else {
        hintEl.hidden = true;
      }
      tipEl.hidden = false;
      positionTooltip(target);
    };

    timing.enter(renderNow, immediate);
  }

  /** @param {EventTarget | null} target */
  function interactive(target) {
    const match = target instanceof Element && target.closest(INTERACTIVE_SEL);
    return match instanceof HTMLElement ? match : null;
  }

  /** @param {PointerEvent} e */
  const onPointerOver = (e) => {
    const target = interactive(e.target);
    if (!target || target === interactive(e.relatedTarget)) return;
    showFor(target, Boolean(target.dataset.tipTitle));
  };

  /** @param {PointerEvent} e */
  const onPointerOut = (e) => {
    if (activeTarget && interactive(e.relatedTarget) !== activeTarget) timing.leave();
  };

  /** @param {FocusEvent} e */
  const onFocusIn = (e) => {
    const target = interactive(e.target);
    if (target) showFor(target, true);
  };

  document.addEventListener('pointerover', onPointerOver);
  document.addEventListener('pointerout', onPointerOut);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('blur', hide);

  function destroy() {
    hide();
    document.removeEventListener('pointerover', onPointerOver);
    document.removeEventListener('pointerout', onPointerOut);
    document.removeEventListener('focusin', onFocusIn);
    document.removeEventListener('focusout', hide);
    document.removeEventListener('pointerdown', hide);
    window.removeEventListener('scroll', hide, true);
    window.removeEventListener('blur', hide);
  }

  return {
    /** @param {boolean} next */
    setEnabled(next) {
      enabled = Boolean(next);
      if (!enabled) hide();
    },
    isEnabled: () => enabled,
    hide,
    destroy,
  };
}
