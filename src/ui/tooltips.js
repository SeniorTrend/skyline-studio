// Universal Rich Studio Tooltip engine shared by both Classic Studio UI and Pro Ribbon UI.
// Guarantees crisp, consistent tooltips on every interactive button, tab, swatch, input, and menu entry.

// Consume each complete note once, even when many opening parentheses are unmatched.
export function stripTooltipNotes(text) {
  return text.replace(/[^\n\r\u2028\u2029]+/g, stripLineNotes);
}

function stripLineNotes(text) {
  let result = '';
  let start = 0;
  while (start < text.length) {
    const open = text.indexOf('(', start);
    if (open === -1) break;
    const end = text.indexOf(')', open + 1);
    if (end === -1) break;
    result += text.slice(start, open);
    start = end + 1;
  }
  return result + text.slice(start);
}

export function createTooltipController({ onHoverChange = null } = {}) {
  let tipEl = document.getElementById('rich-tooltip');
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.id = 'rich-tooltip';
    tipEl.className = 'rich-tooltip';
    tipEl.setAttribute('role', 'tooltip');
    tipEl.hidden = true;
    tipEl.innerHTML = `
      <div class="rich-tooltip-head">
        <span class="rich-tooltip-title" id="rtip-title"></span>
        <kbd class="rich-tooltip-kbd" id="rtip-kbd" hidden></kbd>
      </div>
      <p class="rich-tooltip-desc" id="rtip-desc"></p>
      <p class="rich-tooltip-tip" id="rtip-hint" hidden></p>
    `;
    document.body.appendChild(tipEl);
  }

  const titleEl = tipEl.querySelector('#rtip-title');
  const kbdEl = tipEl.querySelector('#rtip-kbd');
  const descEl = tipEl.querySelector('#rtip-desc');
  const hintEl = tipEl.querySelector('#rtip-hint');

  let enabled = true;
  let activeTarget = null;
  let showTimer = null;
  let hideTimer = null;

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

  // Built-in architectural glossary so every label & section heading has a clear tooltip
  const LABEL_GLOSSARY = {
    'roof bulkhead':
      'Compulsory mechanical/elevator penthouse seated on the flat structural roof slab. Adjust its height, width, and horizontal alignment.',
    'floor zones':
      'Vertical stack of floor-to-floor zones ordered from roof down to lobby. Add Occupied or Mechanical zones; Lobby is locked from removal.',
    'building layer':
      'Choose Foreground or Background z-order layer for overlapping towers on the elevation.',
    'base width':
      'Horizontal footprint width of the tower in meters (16–140 m).',
    'position x':
      'Left-edge horizontal coordinate along the East–West skyline corridor in meters.',
    'daytime facade tone':
      'Select from 14 daytime architectural curtain-wall blue and masonry/metallic neutral tones.',
    'divider bar':
      'Choose whether to draw structural transfer-slab divider bars at the Top, Bottom, Both, or None of this zone.',
    'floors':
      'Number of stories in this vertical zone (total building height capped at 1000 m / 1 km).',
    'floor height':
      'Floor-to-floor vertical height per story in meters (mechanical zones support up to 50 m).',
    'fl height (m)':
      'Floor-to-floor vertical height per story in meters (mechanical zones support up to 50 m).',
    'standard deviation':
      'Height spread (standard deviation in meters) for Normal distribution.',
    'height (m)':
      'Vertical height in meters.',
    'width (m)':
      'Horizontal width in meters (clamped inside the building roof slab).',
    'align (%)':
      'Horizontal position of the roof bulkhead across the roof slab (5% left to 95% right).',
    'building count':
      'Total number of buildings to generate (1–100 per savefile).',
    'height distribution':
      'Statistical height curve: Normal (Gaussian) clusters heights naturally around your Mean and Std Dev.',
    'mean (m)':
      'Center target height for Normal (Gaussian) skyline generation.',
    'std dev (m)':
      'Height spread (standard deviation in meters) for Normal distribution.',
    'min height (m)':
      'Minimum allowed building roof height in meters (50–1000 m).',
    'max height (m)':
      'Maximum allowed building roof height in meters (up to 1000 m / 1 km).',
    'seed':
      'Deterministic seed number: reusing the same seed and settings reproduces the exact skyline and main avenue.',
    'savefiles':
      'Multiple named skylines stored locally in your browser with automatic saving.',
    'buildings':
      'Searchable outliner of all towers in the active savefile.',
    'all view':
      'Switch between collapsible Tree subtrees and a Divided unified list when viewing All layers.',
    'name':
      'Building name or civic street address. Click New Name to roll another from the urban name bank.',
    'style':
      'Mechanical floor visual pattern: WTC Barcode, ICC Centered Bar, or Full Louver Band.',
    'autosave':
      'Automatically saves building edits and camera framing to browser storage.',
  };

  function lookupGlossary(text) {
    if (!text) return '';
    const norm = stripTooltipNotes(text).toLowerCase().replace(/\s+/g, ' ').trim();
    if (LABEL_GLOSSARY[norm]) return LABEL_GLOSSARY[norm];
    for (const [key, val] of Object.entries(LABEL_GLOSSARY)) {
      if (norm.startsWith(key)) return val;
    }
    return '';
  }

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

  function clearTimers() {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function showFor(target, immediate = false) {
    const info = extractTooltipContent(target);
    if (!info) return;
    clearTimers();
    activeTarget = target;
    onHoverChange?.(info);

    if (!enabled) return;

    const renderNow = () => {
      showTimer = null;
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

    if (immediate) {
      renderNow();
    } else {
      showTimer = setTimeout(renderNow, 180);
    }
  }

  function hide() {
    clearTimers();
    activeTarget = null;
    tipEl.hidden = true;
    onHoverChange?.(null);
  }

  const onPointerOver = (e) => {
    const target = e.target?.closest?.(INTERACTIVE_SEL);
    if (!target) return;
    if (target !== activeTarget) {
      showFor(target, Boolean(target.dataset.tipTitle));
    }
  };

  const onPointerOut = (e) => {
    if (!activeTarget) return;
    const related = e.relatedTarget?.closest?.(INTERACTIVE_SEL);
    if (related !== activeTarget) {
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(hide, 55);
    }
  };

  const onFocusIn = (e) => {
    const target = e.target?.closest?.(INTERACTIVE_SEL);
    if (target) showFor(target, true);
  };

  document.addEventListener('pointerover', onPointerOver);
  document.addEventListener('pointerout', onPointerOut);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide);
  window.addEventListener('scroll', hide, true);

  function destroy() {
    hide();
    document.removeEventListener('pointerover', onPointerOver);
    document.removeEventListener('pointerout', onPointerOut);
    document.removeEventListener('focusin', onFocusIn);
    document.removeEventListener('focusout', hide);
    document.removeEventListener('pointerdown', hide);
    window.removeEventListener('scroll', hide, true);
  }

  return {
    setEnabled(next) {
      enabled = Boolean(next);
      if (!enabled) hide();
    },
    isEnabled: () => enabled,
    hide,
    destroy,
  };
}
