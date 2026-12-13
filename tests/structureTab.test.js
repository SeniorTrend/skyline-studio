import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStructureTabController } from '../src/ui/editor/structureTab.js';
import { makeBuilding } from './helpers/fixtures.js';
import { PanelElement, setupPanel } from './helpers/panelElements.js';

function mount(t) {
  const doc = setupPanel(t);
  const fields = [
    'inputBhWidth', 'inputBhHeight', 'inputBhOffset', 'btnBhLeft', 'btnBhCenter', 'btnBhRight',
    'inputBhApex', 'inputBhIntegrateEq', 'btnAddZone', 'btnAddMech', 'zonesListEl', 'taperGroupsListEl',
  ];
  const controls = Object.fromEntries(fields.map(key => [key, new PanelElement()]));
  const edits = [];
  const tab = createStructureTabController({
    ...controls,
    getCurrentBuildingKey: () => 'test',
    getZonePositionMode: () => 'both',
    callbacks: {
      onUpdate: patch => edits.push(patch),
      onUpdateZone: (key, patch) => edits.push([key, patch]),
      onUpdateTaperGroup: (key, patch) => edits.push([key, patch]),
    },
  });
  return { doc, ...controls, edits, tab };
}

describe('Shared Structure tab', () => {
  test('closing a Structure controller detaches its bulkhead controls and zone cards', t => {
    const { tab, inputBhHeight, zonesListEl, edits } = mount(t);
    tab.render(makeBuilding());
    tab.destroy();
    inputBhHeight.value = '9';
    inputBhHeight.fire('input');
    assert.deepEqual(edits, []);
    assert.equal(zonesListEl.children.length, 0);
  });

  test('roof-first cards retain focused values, protect the lobby and update the intended zone', t => {
    const { doc, tab, zonesListEl, edits } = mount(t);
    tab.render(makeBuilding());
    const [roof, lobby] = zonesListEl.children;
    assert.equal(roof.dataset.kind, 'occupied');
    assert.equal(lobby.dataset.kind, 'lobby');
    assert.equal(lobby.querySelector('.btn-danger').disabled, true);
    assert.equal(lobby.querySelector('.zone-follow-below-input'), null);
    const count = roof.querySelector('.zone-floors-input');
    doc.activeElement = count;
    count.value = '17';
    count.fire('input');
    tab.render(makeBuilding());
    assert.equal(zonesListEl.querySelector('.zone-floors-input'), count);
    assert.equal(count.value, '17');
    const divider = roof.querySelector('.zone-divider-select');
    divider.value = 'both';
    divider.fire('change');
    assert.deepEqual(edits, [['z2', { floors: 17 }], ['z2', { dividerMode: 'both' }]]);
  });

  test('adding a zone above a focused row retains the control and updates movement availability', t => {
    const { doc, tab, zonesListEl } = mount(t);
    const tower = makeBuilding();
    tab.render(tower);
    const count = zonesListEl.querySelector('.zone-floors-input');
    doc.activeElement = count;
    count.value = '28';
    tab.render(makeBuilding({
      zones: [...tower.zones, { key: 'top', kind: 'mechanical', floors: 1, floorHeight: 6 }],
    }));
    const [top, middle] = zonesListEl.children;
    assert.equal(middle.querySelector('.zone-floors-input'), count);
    assert.equal(count.value, '28');
    assert.equal(top.querySelector('.zone-card-controls').children[0].disabled, true);
    assert.equal(middle.querySelector('.zone-card-controls').children[0].disabled, false);
  });

  test('flush joins lock the footprint while taper sets own the manual angles', t => {
    const { tab, zonesListEl, taperGroupsListEl, edits } = mount(t);
    tab.render(makeBuilding({
      taperGroups: [{ key: 'set', mode: 'angle', symmetric: true, taperLeftDeg: 1 }],
      zones: [
        { key: 'base', kind: 'lobby', floors: 1, floorHeight: 9 },
        { key: 'top', kind: 'mechanical', floors: 2, floorHeight: 6, followBelow: true,
          taperGroupKey: 'set', mechStyle: 'bar' },
      ],
    }));
    const roof = zonesListEl.children[0];
    for (const field of ['width', 'left-offset', 'right-offset', 'align', 'taper-left', 'taper-right']) {
      assert.equal(roof.querySelector('.zone-' + field + '-input').disabled, true, field);
    }
    const slider = roof.querySelector('.mech-bar-w-range');
    slider.value = '78';
    slider.fire('input');
    const taper = taperGroupsListEl.querySelector('.tg-left-deg-input');
    taper.value = '2';
    taper.fire('input');
    assert.deepEqual(edits, [['top', { barWidthRatio: 0.78 }], ['set', { taperLeftDeg: 2 }]]);
  });

  test('choosing a triangular crown clears integrated crown settings', t => {
    const { tab, inputBhApex, edits } = mount(t);
    tab.render(makeBuilding());
    inputBhApex.checked = true;
    inputBhApex.fire('change');
    assert.deepEqual(edits, [{ bulkhead: { apexTriangle: true, integrateEquilateral: false, integratedFloors: 0 } }]);
  });
});
