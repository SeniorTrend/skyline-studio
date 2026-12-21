import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { globSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { readBrowserModule } from './browserModules.mjs';

const root = resolve(import.meta.dirname, '..');
const assets = ['index.html', 'ribbon.html', 'styles.css', 'ribbon.css', 'LICENSE', 'NOTICE'];

export async function packageSite(output) {
  await mkdir(output, { recursive: true });
  for (const file of assets) await copyFile(join(root, file), join(output, file));
  for (const file of globSync('src/**/*.js', { cwd: root })) {
    const target = join(output, file);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, await readBrowserModule(join(root, file)));
  }
}

if (import.meta.main) {
  const output = join(root, 'dist');
  await rm(output, { recursive: true, force: true });
  await packageSite(output);
}
