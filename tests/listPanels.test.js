import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createBuildingListController } from '../src/ui/buildingList.js';
import { createFilesPanelController } from '../src/ui/filesPanel.js';
import { makeBuilding } from './helpers/fixtures.js';
import { PanelElement, setupPanel } from './helpers/panelElements.js';

describe('Lists shared by Classic and Ribbon', () => {
  test('disposing the Outliner detaches persistent controls and removes its rows', t => {
    setupPanel(t);
    const list = new PanelElement();
    const clear = new PanelElement();
    let requests = 0;
    const panel = createBuildingListController({
      listContainerEl: list, countEl: {}, emptyEl: {}, filterBtns: [], allModeBtns: [],
      allModeRowEl: {}, btnClearAll: clear, onRequestClearAll: () => requests++,
    });
    panel.render([makeBuilding()], null);
    panel.destroy();
    clear.fire('click');
    assert.equal(requests, 0);
    assert.equal(list.children.length, 0);
  });

  test('Outliner retains connected controls and uses current building data after edits', t => {
    setupPanel(t);
    const list = new PanelElement();
    const menus = [];
    const panel = createBuildingListController({
      listContainerEl: list, countEl: {}, emptyEl: {}, filterBtns: [], allModeBtns: [],
      allModeRowEl: {}, btnClearAll: new PanelElement(), onContextMenu: building => menus.push(building),
    });
    const tower = makeBuilding({ name: '2nd & Seneca', x: 200 });
    const other = makeBuilding({ key: 'other', x: 50 });
    panel.render([tower, other], other.key);
    const [first, second] = list.querySelectorAll('.roster-item-btn');
    assert.equal(first.querySelector('.roster-name').textContent, other.name);
    const updated = { ...tower, locked: true, hasMechanical: true, height: 918 };
    panel.render([updated, other], tower.key);
    assert.equal(list.querySelectorAll('.roster-item-btn')[1], second);
    assert.equal(second.getAttribute('aria-current'), 'true');
    assert.match(second.getAttribute('aria-label'), /2nd & Seneca.*918.*mechanical.*locked/);
    second.fire('contextmenu');
    assert.deepEqual(menus, [updated]);
    panel.render([{ ...updated, x: 10 }, other], null);
    assert.equal(list.querySelector('.roster-item-btn'), second);
    panel.render([other], null);
    assert.deepEqual(list.querySelectorAll('.roster-item-btn'), [first]);
  });

  test('a late file read cannot import into a new document or show a stale diagnostic', async t => {
    setupPanel(t);
    const input = new PanelElement('input');
    const pending = Promise.withResolvers();
    input.files = [{ text: () => pending.promise }];
    const messages = [];
    const panel = createFilesPanelController({
      savesListEl: new PanelElement(), inputSaveName: new PanelElement(), inputImportFile: input,
      callbacks: { onAnnounce: error => messages.push(error), onImportJson: text => messages.push(text) },
    });
    const saves = [{ key: 'a', buildings: [] }, { key: 'b', buildings: [] }];
    panel.render({ saves, activeSaveKey: 'a' });
    input.fire('change');
    panel.render({ saves, activeSaveKey: 'b' });
    panel.render({ saves, activeSaveKey: 'a' });
    pending.resolve('invalid JSON');
    await pending.promise;
    assert.deepEqual(messages, []);
    panel.destroy();
  });

  test('disposing Files detaches handlers and ignores pending import completion', async t => {
    const doc = setupPanel(t);
    const input = new PanelElement('input');
    const menu = new PanelElement();
    const save = new PanelElement('button');
    const actions = [];
    const pending = Promise.withResolvers();
    input.files = [{ text: () => pending.promise }];
    const panel = createFilesPanelController({
      savesListEl: new PanelElement(), btnSaveNow: save, inputImportFile: input, exportSubmenuEl: menu,
      callbacks: { onSaveNow: () => actions.push('save'), onAnnounce: () => actions.push('error') },
    });
    input.fire('change');
    panel.destroy();
    menu.hidden = false;
    doc.dispatchEvent(new Event('click'));
    save.fire('click');
    pending.resolve('invalid JSON');
    await pending.promise;
    assert.deepEqual(actions, []);
    assert.equal(menu.hidden, false);
  });

  test('savefile rows retain checked controls and update actions after switching and sorting', t => {
    setupPanel(t);
    const list = new PanelElement();
    const actions = [];
    const panel = createFilesPanelController({
      savesListEl: list, inputSaveName: new PanelElement('input'),
      callbacks: {
        onSwitchSave: key => actions.push(key),
        onReorderSave: (key, index) => actions.push([key, index]),
      },
    });
    const a = { key: 'a', name: 'A', buildings: [] };
    const b = { key: 'b', name: 'B', buildings: [] };
    panel.render({ activeSaveKey: 'a', saves: [a, b] });
    const row = list.children[0];
    const checkbox = row.querySelector('.save-select-cb');
    checkbox.checked = true;
    checkbox.fire('change');
    panel.render({ activeSaveKey: 'b', saves: [b, a] });
    assert.equal(list.children[1], row);
    assert.equal(row.querySelector('.save-select-cb'), checkbox);
    assert.equal(checkbox.checked, true);
    row.querySelector('.save-item-btn').fire('click');
    row.querySelector('.save-mini-btn').fire('click');
    assert.deepEqual(actions, ['a', ['a', 0]]);
    panel.render({ activeSaveKey: 'b', saves: [b] });
    assert.deepEqual(panel.getSelectedKeys(), []);
    assert.equal(list.querySelector('.roster-delete-btn').disabled, true);
  });
});
