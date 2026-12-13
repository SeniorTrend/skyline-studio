import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRandomConfig } from '../src/buildingSchema.js';
import { createGeneratorPanelController } from '../src/ui/generatorPanel.js';

function createPanel() {
  const controls = {
    inputCountRange: Object.assign(new EventTarget(), {
      style: { setProperty() {} },
      setAttribute() {},
    }),
    inputCountNum: new EventTarget(),
    inputDist: new EventTarget(),
    normalParamsRow: {},
    inputMean: new EventTarget(),
    inputStdDev: new EventTarget(),
    inputMinH: new EventTarget(),
    inputMaxH: new EventTarget(),
    inputTwoLayers: new EventTarget(),
    inputSeed: new EventTarget(),
    btnNewSeed: new EventTarget(),
    btnGenerate: new EventTarget(),
  };
  const generated = [];
  const drafts = [];
  const panel = createGeneratorPanelController({
    ...controls,
    onGenerate: config => generated.push(config),
    onDraftChange: draft => drafts.push(draft),
  });
  return { panel, controls, drafts, generated };
}

describe('Shared generator draft', () => {
  test('a remounted generator submits once and ignores changes after disposal', () => {
    const { panel, controls, drafts, generated } = createPanel();
    panel.destroy();
    const next = createGeneratorPanelController({ ...controls, onGenerate: config => generated.push(config) });
    controls.inputCountNum.dispatchEvent(new Event('input'));
    controls.btnGenerate.dispatchEvent(new Event('click'));
    next.destroy();
    assert.equal(drafts.length, 0);
    assert.equal(generated.length, 1);
  });

  test('Ribbon edits preserve sidebar-only fields and both Generate actions submit the same settings', () => {
    const { panel, controls, drafts, generated } = createPanel();
    const initial = normalizeRandomConfig({ seed: '123456789', count: 7 });
    panel.syncFromConfig(initial);
    controls.inputMean.value = '175';
    controls.inputMean.dispatchEvent(new Event('input'));
    controls.inputTwoLayers.checked = false;
    controls.inputTwoLayers.dispatchEvent(new Event('change'));
    panel.updateDraft({ count: '11' });
    assert.equal(controls.inputCountNum.value, '11');
    assert.equal(controls.inputCountRange.value, '11');
    controls.inputCountRange.value = '12';
    controls.inputCountRange.dispatchEvent(new Event('input'));
    assert.equal(drafts.at(-1).count, 12);
    assert.equal(initial.count, 7);
    assert.equal(generated.length, 0);

    panel.generate();
    controls.btnGenerate.dispatchEvent(new Event('click'));
    const expected = { ...initial, count: 12, mean: 175, includeBackgroundLayer: false };
    assert.deepEqual(generated, [expected, expected]);
  });

  test('switching savefiles replaces unsent settings on both surfaces', () => {
    const { panel, controls, drafts } = createPanel();
    panel.syncFromConfig(normalizeRandomConfig({ seed: '123456789' }));
    panel.updateDraft({ seed: 'temporary', distribution: 'uniform' });
    const next = normalizeRandomConfig({ seed: '987654321', distribution: 'normal' });
    panel.syncFromConfig(next);
    assert.deepEqual(drafts.at(-1), next);
    assert.deepEqual(panel.readConfig(), next);
    assert.equal(controls.inputSeed.value, next.seed);
    assert.equal(controls.normalParamsRow.hidden, false);
  });
});
