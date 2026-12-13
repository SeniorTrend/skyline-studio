// @ts-check
/** @import {GeneratorInput, GeneratorConfig} from '../types/domain.js' */
// Inline Generator panel controller inside the Left Studio Sidebar (replaces modal Randomization dialog).

import { createControllerScope } from './controllerScope.js';
import { LIMITS, RANDOM_DEFAULTS } from '../constants.js';
import { clamp, generateRandomSeedString, normalizeRandomConfig } from '../model.js';
import { syncRangeVisual } from './rangeSlider.js';

/** @param {ReturnType<typeof import('./studio/panelControls.js').generatorControls> & {
 * onGenerate(config: GeneratorConfig): void, onDraftChange?(draft: GeneratorInput): void
 * }} options */
export function createGeneratorPanelController({
  inputCountRange,
  inputCountNum,
  inputDist,
  normalParamsRow,
  inputMean,
  inputStdDev,
  inputMinH,
  inputMaxH,
  inputTwoLayers,
  inputSeed,
  btnNewSeed,
  btnGenerate,
  onGenerate,
  onDraftChange = (_draft) => {},
}) {
  const scope = createControllerScope();
  // Both editor surfaces edit the same draft. Only Generate commits it.
  /** @type {GeneratorInput} */
  let draft = {};
  /** @param {string} field @param {number | string | boolean} value */
  function edit(field, value) {
    draft = { ...draft, [field]: value };
    onDraftChange(draft);
  }

  for (const [field, input] of Object.entries({
    count: inputCountNum, distribution: inputDist, minHeight: inputMinH,
    maxHeight: inputMaxH, mean: inputMean, stdDev: inputStdDev, seed: inputSeed,
  })) {
    scope.listen(input, input === inputDist ? 'change' : 'input', () => edit(field, input.value));
  }
  scope.listen(inputTwoLayers, 'change', () => edit('includeBackgroundLayer', inputTwoLayers.checked));

  function syncDistVisibility() {
    normalParamsRow.hidden = inputDist.value !== 'normal';
  }

  scope.listen(inputDist, 'change', syncDistVisibility);

  scope.listen(inputCountRange, 'input', () => {
    const val = clamp(
      Number(inputCountRange.value),
      LIMITS.MIN_RANDOM_COUNT,
      LIMITS.MAX_RANDOM_COUNT
    );
    inputCountNum.value = String(val);
    edit('count', val);
    inputCountRange.setAttribute('aria-valuetext', `${val} buildings`);
    syncRangeVisual(inputCountRange);
  });

  scope.listen(inputCountNum, 'input', () => {
    const val = Number(inputCountNum.value);
    if (Number.isFinite(val)) {
      const clamped = clamp(Math.round(val), LIMITS.MIN_RANDOM_COUNT, LIMITS.MAX_RANDOM_COUNT);
      inputCountRange.value = String(clamped);
      inputCountRange.setAttribute('aria-valuetext', `${clamped} buildings`);
      syncRangeVisual(inputCountRange);
    }
  });

  scope.listen(btnNewSeed, 'click', () => {
    inputSeed.value = generateRandomSeedString();
    edit('seed', inputSeed.value);
  });

  function readConfig() {
    return normalizeRandomConfig(draft, generateRandomSeedString());
  }

  function generate() {
    onGenerate(readConfig());
  }
  scope.listen(btnGenerate, 'click', generate);

  /** @param {GeneratorInput} config */
  function syncFromConfig(config) {
    draft = { ...config };
    onDraftChange(draft);
    inputCountRange.value = String(config.count);
    inputCountRange.setAttribute('aria-valuetext', `${config.count} buildings`);
    syncRangeVisual(inputCountRange);
    inputCountNum.value = String(config.count);
    inputDist.value = config.distribution || RANDOM_DEFAULTS.DISTRIBUTION;
    inputMean.value = String(config.mean ?? RANDOM_DEFAULTS.MEAN_HEIGHT);
    inputStdDev.value = String(config.stdDev ?? RANDOM_DEFAULTS.STD_DEV);
    inputMinH.value = String(config.minHeight);
    inputMaxH.value = String(config.maxHeight);
    inputTwoLayers.checked = config.includeBackgroundLayer !== false;
    inputSeed.value = String(config.seed);
    syncDistVisibility();
  }

  return {
    destroy: scope.destroy,
    syncFromConfig,
    readConfig,
    generate,
    /** @param {GeneratorInput} patch */
    updateDraft(patch) {
      syncFromConfig({ ...draft, ...patch });
    },
  };
}
