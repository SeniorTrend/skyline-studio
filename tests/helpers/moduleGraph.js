import { globSync, readFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { runtimeRequests } from './moduleRequests.js';

const files = new Set(globSync('src/**/*.{js,ts}').map(file => file.split(sep).join('/')));
export const graph = {};

for (const file of files) {
  graph[file] = runtimeRequests(file, readFileSync(file, 'utf8'))
    .filter(specifier => specifier.startsWith('.'))
    .map(specifier => {
      const path = join(dirname(file), specifier).split(sep).join('/');
      // Only TS importers may refer to a future emitted .js counterpart.
      if (file.endsWith('.ts') && !files.has(path)) return path.replace(/\.js$/, '.ts');
      return path;
    });
}
