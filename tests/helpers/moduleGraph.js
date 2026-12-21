import { globSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { dirname, join, sep } from 'node:path';
import { runtimeRequests } from './moduleRequests.js';

export function readModuleGraph(root = '.') {
  const graph = {};
  for (const name of globSync('src/**/*.{js,ts}', { cwd: root })) {
    const file = name.split(sep).join('/');
    graph[file] = runtimeRequests(file, readFileSync(join(root, file), 'utf8'))
      .map(specifier => {
        assert.match(specifier, /^\.{1,2}\//, `Non-relative runtime import in ${file}: ${specifier}`);
        return join(dirname(file), specifier).split(sep).join('/');
      });
  }
  return graph;
}
