import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mountViewMenu } from '../src/ui/studio/mountViewMenu.js';

test('pressing the View label leaves closing to the button click, while outside presses dismiss', t => {
  class Element extends EventTarget {
    contains(target) { return target === this || target.parent === this; }
    setAttribute() {}
  }
  const button = new Element();
  const menu = new Element();
  menu.hidden = false;
  const documentStub = new Element();
  const controls = new Map([['btn-view-menu', button], ['view-menu-dropdown', menu]]);
  documentStub.getElementById = key => controls.get(key);
  for (const [key, value] of Object.entries({ document: documentStub, window: new Element(), Node: Element })) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, key, prior);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  let press;
  mountViewMenu({
    windows: {},
    scope: { listen(target, type, handler) {
      if (type === 'pointerdown') press = handler;
      else target?.addEventListener(type, handler);
    } },
  });
  press({ target: Object.assign(new Element(), { parent: button }) });
  assert.equal(menu.hidden, false);
  button.dispatchEvent(new Event('click'));
  assert.equal(menu.hidden, true);
  menu.hidden = false;
  press({ target: new Element() });
  assert.equal(menu.hidden, true);
});
