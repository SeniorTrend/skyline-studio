import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runtimeRequests } from './helpers/moduleRequests.js';

test('only runtime references count as loading the editor', () => {
  assert.deepEqual(runtimeRequests('example.ts', `
    import type { Editor } from './ui/editor.js';
    import type { Store } from './store.js';
    export type { Scene } from './scene.js';
    import { draw, type Options } from './draw.js';
    export { render } from './render.js';
    import './init.js';
  `), ['./draw.js', './render.js', './init.js']);
});

test('inline type specifiers leave a runtime request under verbatimModuleSyntax', () => {
  assert.deepEqual(runtimeRequests('example.ts', `
    import { type Panel } from './panels.js';
    export { type Shape } from './geometry.js';
    export type * from './document.js';
    export * from './commands.js';
  `), ['./panels.js', './geometry.js', './commands.js']);
});

test('JSDoc imports and example code never request browser modules', () => {
  assert.deepEqual(runtimeRequests('runtime.js', `
    /** @import { Building } from './types/domain.js' */
    // import { stale } from './retired.js'
    import { real as alias } from './active.js';
  `), ['./active.js']);
});
