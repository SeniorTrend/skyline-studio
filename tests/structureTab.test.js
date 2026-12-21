import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStructureTabController } from '../src/ui/editor/structureTab.js';
import { makeBuilding } from './helpers/fixtures.js';
import { PanelElement, setupPanel } from './helpers/panelElements.js';

function mount(t) {
  const doc = setupPanel(t);
  const fields = [
    'inputBhWidth', 'inputBhHeight', 'inputBhOffset', 'btnBhLeft', 'btnBhCenter', 'btnBhRight',
    'inputBhApex', 'inputBhIntegrateEq', 'taperGroupsListEl',
  ];
  const controls = Object.fromEntries(fields.map(key => [key, new PanelElement()]));
  const edits = [];
  const tab = createStructureTabController({
    ...controls,
    getCurrentBuildingKey: () => 'test',
    callbacks: {
      onUpdate: patch => edits.push(patch),
      onUpdateTaperGroup: (key, patch) => edits.push([key, patch]),
    },
  });
  return { doc, ...controls, edits, tab };
}

describe('Shared Structure tab', () => {
  test('closing a Structure controller detaches its bulkhead controls', t => {
    const { tab, inputBhHeight, edits } = mount(t);
    tab.render(makeBuilding());
    tab.destroy();
    inputBhHeight.value = '9';
    inputBhHeight.fire('input');
    assert.deepEqual(edits, []);
  });

  test('the selected taper set receives changes to its angles', t => {
    const { tab, taperGroupsListEl, edits } = mount(t);
    tab.render(makeBuilding({
      taperGroups: [{ key: 'set', mode: 'angle', symmetric: true, taperLeftDeg: 1 }],
      zones: [
        { key: 'base', kind: 'lobby', floors: 1, floorHeight: 9 },
        { key: 'top', kind: 'mechanical', floors: 2, floorHeight: 6, followBelow: true,
          taperGroupKey: 'set', mechStyle: 'bar' },
      ],
    }));
    const taper = taperGroupsListEl.querySelector('.tg-left-deg-input');
    taper.value = '2';
    taper.fire('input');
    assert.deepEqual(edits, [['set', { taperLeftDeg: 2 }]]);
  });

  test('choosing a triangular crown clears integrated crown settings', t => {
    const { tab, inputBhApex, edits } = mount(t);
    tab.render(makeBuilding());
    inputBhApex.checked = true;
    inputBhApex.fire('change');
    assert.deepEqual(edits, [{ bulkhead: { apexTriangle: true, integrateEquilateral: false, integratedFloors: 0 } }]);
  });
});
