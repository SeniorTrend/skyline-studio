import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { graph } from './helpers/moduleGraph.js';
import { matchesGlob } from 'node:path';
import { domainModules } from './helpers/domainModules.js';

function walk(edges, roots, check = () => {}) {
  const complete = new Set();
  function visit(file, route) {
    if (complete.has(file)) return;
    const path = [...route, file];
    assert.ok(!route.includes(file), 'Circular dependency: ' + path.join(' → '));
    check(file, path.join(' → '));
    assert.ok(Object.hasOwn(edges, file), 'Unresolved module: ' + path.join(' → '));
    for (const dependency of edges[file]) visit(dependency, path);
    complete.add(file);
  }
  for (const root of roots) visit(root, []);
}

describe('Application architecture', () => {
  const files = Object.keys(graph);
  test('static imports and re-exports are acyclic', () => {
    assert.ok(files.includes('src/app.js'));
    walk(graph, files);
  });

  test('read-only viewing is independent of editing and browser persistence', () => {
    walk(graph, ['src/render/scene.js', 'src/interaction/cameraNavigation.js', 'src/storage/document.js'], (file, path) => {
      assert.doesNotMatch(file, /^src\/(?:ui\/|history\/|app\/|render\/(?:handles|overlays)\.js|(?:app|interaction|renderer|storage|uiPrefs)\.js$)/, path);
    });
  });

  test('domain modules cannot reach UI or rendering code, even through a facade', () => {
    const roots = files.filter(file => domainModules.some(pattern => matchesGlob(file, pattern)));
    assert.ok(roots.includes('src/app/skylineCommands.js'));
    assert.ok(roots.includes('src/history/timeline.js'));
    walk(graph, roots, (file, path) => {
      assert.doesNotMatch(file, /^src\/(?:ui\/|render\/|renderer\.js$|app\.js$)/, path);
    });
  });
});
