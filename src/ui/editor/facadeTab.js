// Facade tab controller for the Building Editor:
// Owns Daytime Facade Tone swatches and auto-clamped Custom Facade Color picker.

import { clampArchitecturalColor, DAYTIME_TONES, getTone } from '../../palettes.js';

export function createFacadeTabController({
  toneSwatchesEl,
  inputCustomTone,
  customToneHexEl,
  customToneClampedEl,
  getCurrentBuildingKey,
  callbacks,
}) {
  toneSwatchesEl.innerHTML = '';
  for (const tone of DAYTIME_TONES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tone-swatch';
    btn.dataset.tone = tone.key;
    btn.style.background = `linear-gradient(135deg, ${tone.fill} 0%, ${tone.fill} 62%, ${tone.lobbyFill} 100%)`;
    btn.setAttribute('aria-label', tone.label);
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('data-tip-title', tone.label);
    btn.setAttribute('data-tip-desc', 'Apply this architectural facade tone to the selected building.');
    btn.addEventListener('click', () => {
      if (!getCurrentBuildingKey()) return;
      if (customToneClampedEl) customToneClampedEl.hidden = true;
      callbacks.onUpdate({ tone: tone.key });
    });
    toneSwatchesEl.appendChild(btn);
  }

  if (inputCustomTone) {
    inputCustomTone.addEventListener('input', () => {
      if (!getCurrentBuildingKey()) return;
      const { hex, clamped } = clampArchitecturalColor(inputCustomTone.value);
      if (customToneHexEl) customToneHexEl.textContent = hex.toUpperCase();
      if (customToneClampedEl) customToneClampedEl.hidden = !clamped;
      callbacks.onUpdate({ tone: hex });
    });
    inputCustomTone.addEventListener('change', () => {
      if (!getCurrentBuildingKey()) return;
      const { hex } = clampArchitecturalColor(inputCustomTone.value);
      inputCustomTone.value = hex;
      callbacks.onSync();
    });
  }

  function render(selected) {
    for (const btn of toneSwatchesEl.querySelectorAll('.tone-swatch')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.tone === selected.tone));
    }
    const resolved = getTone(selected.tone);
    if (inputCustomTone && document.activeElement !== inputCustomTone) {
      inputCustomTone.value = resolved.fill;
    }
    if (customToneHexEl) {
      customToneHexEl.textContent = resolved.fill.toUpperCase();
    }
  }

  return { render };
}
