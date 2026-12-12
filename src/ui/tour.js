// Interactive Spotlight Quick Tour / Walkthrough (Figma / AutoCAD / Driver.js style).
// Highlights live UI elements one-by-one with a spotlight cutout and anchored step popover.

export function createQuickTourController({ getSteps, onFinish = null } = {}) {
  const layer = document.createElement('div');
  layer.id = 'quick-tour-layer';
  layer.className = 'tour-layer';
  layer.hidden = true;
  layer.innerHTML = `
    <div class="tour-backdrop-click" id="tour-backdrop-click"></div>
    <div class="tour-spotlight" id="tour-spotlight" aria-hidden="true"></div>
    <div class="tour-popover" id="tour-popover" role="dialog" aria-modal="true" aria-labelledby="tour-step-title">
      <div class="tour-popover-head">
        <span class="tour-step-count" id="tour-step-count">Step 1 of 6</span>
        <button type="button" class="btn btn-ghost btn-2xs" id="tour-skip">Skip</button>
      </div>
      <h3 class="tour-step-title" id="tour-step-title"></h3>
      <p class="tour-step-body" id="tour-step-body"></p>
      <div class="tour-popover-actions">
        <button type="button" class="btn btn-xs" id="tour-prev">Back</button>
        <button type="button" class="btn btn-primary btn-xs" id="tour-next">Next</button>
      </div>
    </div>
  `;
  document.body.appendChild(layer);

  const spotlightEl = layer.querySelector('#tour-spotlight');
  const popoverEl = layer.querySelector('#tour-popover');
  const countEl = layer.querySelector('#tour-step-count');
  const titleEl = layer.querySelector('#tour-step-title');
  const bodyEl = layer.querySelector('#tour-step-body');
  const btnPrev = layer.querySelector('#tour-prev');
  const btnNext = layer.querySelector('#tour-next');
  const btnSkip = layer.querySelector('#tour-skip');

  let steps = [];
  let index = 0;
  let active = false;
  let frameRequest = null;
  let previouslyFocused = null;

  function resolveTarget(step) {
    if (!step) return null;
    if (typeof step.getTarget === 'function') return step.getTarget();
    if (step.selector) return document.querySelector(step.selector);
    return null;
  }

  function positionStep() {
    if (!active || !steps[index]) return;
    const step = steps[index];
    const target = resolveTarget(step);
    const pad = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let rect = { left: vw / 2 - 120, top: vh / 2 - 60, width: 240, height: 120, right: vw / 2 + 120, bottom: vh / 2 + 60 };
    if (target && !target.hidden) {
      const r = target.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        rect = r;
      }
    }

    // Clamp spotlight cleanly inside viewport (don't swallow the whole screen for canvas)
    const spotLeft = Math.max(4, rect.left - pad);
    const spotTop = Math.max(4, rect.top - pad);
    const spotW = Math.min(vw - spotLeft - 4, rect.width + pad * 2);
    const spotH = Math.min(vh - spotTop - 4, rect.height + pad * 2);

    spotlightEl.style.left = `${Math.round(spotLeft)}px`;
    spotlightEl.style.top = `${Math.round(spotTop)}px`;
    spotlightEl.style.width = `${Math.round(Math.max(24, spotW))}px`;
    spotlightEl.style.height = `${Math.round(Math.max(24, spotH))}px`;

    // Position popover beside or below/above spotlight
    const popRect = popoverEl.getBoundingClientRect();
    const popW = popRect.width || 300;
    const popH = popRect.height || 156;
    const gap = 14;
    const margin = 12;

    let left = spotLeft + (spotW - popW) / 2;
    let top = spotTop + spotH + gap;

    if (step.placement === 'right' && spotLeft + spotW + gap + popW <= vw - margin) {
      left = spotLeft + spotW + gap;
      top = spotTop + 12;
    } else if (step.placement === 'left' && spotLeft - gap - popW >= margin) {
      left = spotLeft - gap - popW;
      top = spotTop + 12;
    } else if (step.placement === 'center') {
      left = spotLeft + (spotW - popW) / 2;
      top = spotTop + Math.min(spotH * 0.28, 120);
    } else if (top + popH > vh - margin) {
      if (spotTop - gap - popH >= margin) {
        top = spotTop - gap - popH;
      } else {
        top = Math.max(margin, vh - popH - margin);
      }
    }

    left = Math.max(margin, Math.min(vw - popW - margin, left));
    top = Math.max(margin, Math.min(vh - popH - margin, top));

    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.style.top = `${Math.round(top)}px`;
  }

  function renderStep() {
    const step = steps[index];
    if (!step) return close(true);
    step.beforeShow?.();

    countEl.textContent = `Step ${index + 1} of ${steps.length}`;
    titleEl.textContent = step.title;
    bodyEl.textContent = step.body;
    btnPrev.disabled = index === 0;
    btnNext.textContent = index === steps.length - 1 ? 'Finish' : 'Next';

    if (frameRequest !== null) cancelAnimationFrame(frameRequest);
    frameRequest = requestAnimationFrame(() => {
      frameRequest = null;
      if (!active) return;
      positionStep();
      btnNext.focus();
    });
  }

  function start() {
    steps = (typeof getSteps === 'function' ? getSteps() : []).filter(Boolean);
    if (steps.length === 0) return;
    if (!active) previouslyFocused = document.activeElement;
    index = 0;
    active = true;
    layer.hidden = false;
    renderStep();
  }

  function close(completed = false) {
    if (!active) return;
    if (frameRequest !== null) {
      cancelAnimationFrame(frameRequest);
      frameRequest = null;
    }
    active = false;
    layer.hidden = true;
    if (previouslyFocused && previouslyFocused.isConnected && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus({ preventScroll: true });
    }
    previouslyFocused = null;
    onFinish?.(completed);
  }

  function prevStep() {
    if (index > 0) {
      index -= 1;
      renderStep();
    }
  }

  function nextStep() {
    if (index < steps.length - 1) {
      index += 1;
      renderStep();
    } else {
      close(true);
    }
  }

  btnPrev.addEventListener('click', prevStep);
  btnNext.addEventListener('click', nextStep);
  btnSkip.addEventListener('click', () => close(false));

  const onResize = () => {
    if (active) positionStep();
  };

  const onKeyDown = (e) => {
    if (!active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(false);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      nextStep();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      prevStep();
    }
  };

  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown, true);

  function destroy() {
    close(false);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKeyDown, true);
    layer.remove();
  }

  return {
    start,
    close,
    isActive: () => active,
    destroy,
  };
}
