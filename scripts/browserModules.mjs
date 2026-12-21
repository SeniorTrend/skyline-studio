import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { basename } from 'node:path';

// Node follows this facade directly. Browsers receive the same implementation
// at its existing .js URL, with only erasable TypeScript syntax removed.
export function nodeFacade(file) {
  return `export * from './${basename(file, '.js')}.ts';`;
}

export async function readBrowserModule(file) {
  const source = await readFile(file, 'utf8');
  if (source.trim() !== nodeFacade(file)) return source;
  const implementation = await readFile(file.slice(0, -3) + '.ts', 'utf8');
  return stripTypeScriptTypes(implementation, { mode: 'strip' });
}
