import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { matchesGlob } from 'node:path';
import { domainModules } from './helpers/domainModules.js';

const graph = JSON.parse(execFileSync(process.execPath, [
  '--experimental-vm-modules', '--disable-warning=ExperimentalWarning', 'tests/helpers/moduleGraph.js',
], { cwd: new URL('../', import.meta.url), encoding: 'utf8' }));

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

  test('domain modules cannot reach UI or rendering code, even through a facade', () => {
    const roots = files.filter(file => domainModules.some(pattern => matchesGlob(file, pattern)));
    assert.ok(roots.includes('src/app/skylineCommands.js'));
    assert.ok(roots.includes('src/history/timeline.js'));
    walk(graph, roots, (file, path) => {
      assert.doesNotMatch(file, /^src\/(?:ui\/|render\/|renderer\.js$|app\.js$)/, path);
    });
  });
});
