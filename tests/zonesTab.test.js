import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createZonesTabController } from '../src/ui/editor/zonesTab.js';
import { zoneSummaries } from '../src/building/zoneHierarchy.js';
import { makeBuilding } from './helpers/fixtures.js';
import { PanelElement, setupPanel } from './helpers/panelElements.js';

function mount(t) {
  const doc = setupPanel(t);
  const fields = ['btnAddZone', 'btnAddMech', 'zonesListEl', 'zoneCount', 'zoneRows', 'zonePrompt',
    'zoneHighlightBarEl', 'zoneHighlightNameEl', 'btnClearZoneHighlight', 'hierarchyEmpty', 'zoneNavigation'];
  const controls = Object.fromEntries(fields.map(key => [key, new PanelElement()]));
  const edits = [];
  let selected = null;
  const tab = createZonesTabController({
    ...controls,
    getZonePositionMode: () => 'both',
    getHighlightedZoneKey: () => selected,
    callbacks: {
      onHighlightZone: key => { selected = key; },
      onUpdateZone: (key, patch) => edits.push([key, patch]),
      onAddZone: kind => edits.push(kind),
    },
  });
  t.after(tab.destroy);
  return { doc, ...controls, edits, tab };
}

describe('Zones tab and hierarchy', () => {
  test('summaries follow resolved floors from roof to base without reversing the authored stack', () => {
    const building = makeBuilding();
    assert.deepEqual(zoneSummaries(building).map(row => [row.key, row.floors, row.elevation]), [
      ['z2', 'Floors 2–41', '9–169 m'], ['z1', 'Floor 1', '0–9 m'],
    ]);
    assert.equal(building.zones[0].key, 'z1');
  });

  test('one detail card follows selection, protects the lobby and clears on reset', t => {
    const { zoneRows, zonesListEl, tab, btnClearZoneHighlight, btnAddZone, edits } = mount(t);
    const building = makeBuilding();
    tab.render(building);
    const [top, lobby] = zoneRows.children;
    assert.equal(zonesListEl.children.length, 0);
    lobby.fire('click');
    tab.render(building);
    assert.equal(lobby.getAttribute('aria-pressed'), 'true');
    assert.equal(zonesListEl.querySelector('.btn-danger').disabled, true);
    assert.equal(zonesListEl.querySelector('.zone-follow-below-input'), null);
    top.fire('click');
    tab.render(building);
    assert.equal(zonesListEl.children.length, 1);
    assert.equal(zonesListEl.children[0].dataset.kind, 'occupied');
    assert.equal(lobby.getAttribute('aria-pressed'), 'false');
    btnClearZoneHighlight.fire('click');
    tab.render(building);
    assert.equal(zonesListEl.children.length, 0);
    tab.destroy();
    assert.equal(zoneRows.children.length, 0);
    btnAddZone.fire('click');
    assert.deepEqual(edits, []);
  });

  test('focused edits stay attached when another zone is added above the selection', t => {
    const { zoneRows, zonesListEl, tab, doc, edits } = mount(t);
    const building = makeBuilding();
    tab.render(building);
    const [roof] = zoneRows.children;
    roof.fire('click');
    tab.render(building);
    const count = zonesListEl.querySelector('.zone-floors-input');
    assert.equal(zonesListEl.querySelector('.zone-move-up').disabled, true);
    doc.activeElement = count;
    count.value = '17';
    count.fire('input');
    tab.render(makeBuilding({ zones: [...building.zones, { key: 'top', kind: 'mechanical', floors: 1, floorHeight: 6 }] }));
    assert.equal(zoneRows.children[1], roof);
    assert.equal(zonesListEl.querySelector('.zone-floors-input'), count);
    assert.equal(count.value, '17');
    assert.equal(zonesListEl.querySelector('.zone-move-up').disabled, false);
    const divider = zonesListEl.querySelector('.zone-divider-select');
    divider.value = 'both';
    divider.fire('change');
    assert.deepEqual(edits, [['z2', { floors: 17 }], ['z2', { dividerMode: 'both' }]]);
  });

  test('flush joins lock the footprint while taper sets own the manual angles', t => {
    const { zoneRows, zonesListEl, tab, edits } = mount(t);
    const building = makeBuilding({
      taperGroups: [{ key: 'set', mode: 'angle', symmetric: true, taperLeftDeg: 1 }],
      zones: [
        { key: 'base', kind: 'lobby', floors: 1, floorHeight: 9 },
        { key: 'top', kind: 'mechanical', floors: 2, floorHeight: 6, followBelow: true,
          taperGroupKey: 'set', mechStyle: 'bar' },
      ],
    });
    tab.render(building);
    zoneRows.children[0].fire('click');
    tab.render(building);
    for (const field of ['width', 'left-offset', 'right-offset', 'align', 'taper-left', 'taper-right']) {
      assert.equal(zonesListEl.querySelector('.zone-' + field + '-input').disabled, true, field);
    }
    const slider = zonesListEl.querySelector('.mech-bar-w-range');
    slider.value = '78';
    slider.fire('input');
    assert.deepEqual(edits, [['top', { barWidthRatio: 0.78 }]]);
  });
});
