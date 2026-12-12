// Static ES module import/export integrity test across all src/**/*.js files.
// Prevents browser-only boot failures from mismatched named imports in UI modules.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.resolve(__dirname, '../src');

function walkJs(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJs(full, out);
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function collectExports(files) {
  const exportsByFile = new Map();

  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const ex = new Set();
    for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) {
      ex.add(m[1]);
    }
    for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) {
      for (const part of m[1].split(',')) {
        const clean = part.trim().split(/\s+/);
        const name = clean.at(-1);
        if (name) ex.add(name);
      }
    }
    exportsByFile.set(f, ex);
  }
  return exportsByFile;
}

describe('ES module import/export integrity (src/**/*.js)', () => {
  test('every named import resolves to an exported symbol in its target module', () => {
    const files = walkJs(SRC_ROOT);
    const exportsByFile = collectExports(files);

    const errors = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'([^']+)'/g)) {
        const target = path.resolve(path.dirname(f), m[2]);
        const ex = exportsByFile.get(target);
        if (!ex) {
          errors.push(`Missing file: ${path.relative(SRC_ROOT, f)} -> ${m[2]}`);
          continue;
        }
        for (const part of m[1].split(',')) {
          const clean = part.trim().split(/\s+/);
          const name = clean[0].trim();
          if (name && !ex.has(name)) {
            errors.push(
              `Missing export: ${path.relative(SRC_ROOT, f)} imports "${name}" from ${path.relative(SRC_ROOT, target)}`
            );
          }
        }
      }
    }

    assert.deepEqual(errors, []);
  });
});
