// Small event-capable control doubles for Node. Layout and native focus remain browser checks.
export class PanelElement extends EventTarget {
  constructor(tag = 'div') {
    super();
    this.tagName = tag.toUpperCase();
  }
  children = [];
  className = '';
  dataset = {};
  attributes = new Map();
  style = { setProperty() {} };
  classList = {
    add: name => { this.className += ' ' + name; },
    toggle: (name, enabled) => {
      const names = new Set(this.className.split(' '));
      if (enabled) names.add(name);
      else names.delete(name);
      this.className = [...names].join(' ');
    },
  };
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  append(...children) { for (const child of children) this.appendChild(child); }
  appendChild(child) { return this.insertBefore(child, null); }
  insertBefore(child, ref) {
    child.remove();
    const index = ref ? this.children.indexOf(ref) : this.children.length;
    this.children.splice(index, 0, child);
    child.parentElement = this;
    return child;
  }
  contains(node) { return node === this || this.children.some(child => child.contains(node)); }
  remove() {
    if (!this.parentElement) return;
    const siblings = this.parentElement.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentElement = null;
  }
  replaceChildren(...children) {
    for (const child of [...this.children]) child.remove();
    this.append(...children);
  }
  set innerHTML(_html) { this.replaceChildren(); }
  matches(selector) {
    if (selector.startsWith('.')) return this.className.split(' ').includes(selector.slice(1));
    return this.tagName === selector.toUpperCase();
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  querySelectorAll(selector) {
    const selectors = selector.split(', ');
    const result = [];
    for (const child of this.children) {
      if (selectors.some(part => child.matches(part))) result.push(child);
      result.push(...child.querySelectorAll(selector));
    }
    return result;
  }
  fire(event) { this.dispatchEvent(new Event(event)); }
}

export function setupPanel(t) {
  const doc = new EventTarget();
  doc.createElement = tag => new PanelElement(tag);
  globalThis.document = doc;
  t.after(() => { delete globalThis.document; });
  return doc;
}
