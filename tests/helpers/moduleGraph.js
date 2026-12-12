// Run with --experimental-vm-modules so Node parses imports and re-exports
// without executing browser modules or requiring npm packages for npm test.
import { globSync, readFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { SourceTextModule } from 'node:vm';

const graph = {};
for (const file of globSync('src/**/*.js')) {
  // eslint-disable-next-line sonarjs/code-eval -- Read static imports only. No module is linked or evaluated.
  const module = new SourceTextModule(readFileSync(file, 'utf8'), { identifier: file });
  const requests = module.moduleRequests?.map(request => request.specifier) ?? module.dependencySpecifiers;
  graph[file.split(sep).join('/')] = requests
    .filter(specifier => specifier.startsWith('.'))
    .map(specifier => join(dirname(file), specifier).split(sep).join('/'));
}
process.stdout.write(JSON.stringify(graph));
