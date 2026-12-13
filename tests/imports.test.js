// Check actual JavaScript declarations. JSDoc imports are erased and checked by TypeScript.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

describe('ES module import/export integrity (src/**/*.js)', () => {
  test('every named import resolves to an exported symbol in its target module', () => {
    const files = globSync('src/**/*.js');
    const program = ts.createProgram(files, { allowJs: true, noLib: true, noEmit: true, types: [] });
    const checker = program.getTypeChecker();
    const errors = [];
    for (const file of files) {
      const source = program.getSourceFile(file);
      for (const statement of source.statements) {
        if (!ts.isImportDeclaration(statement)) continue;
        const bindings = statement.importClause?.namedBindings;
        if (!bindings || !ts.isNamedImports(bindings)) continue;
        const specifier = statement.moduleSpecifier.text;
        const target = program.getSourceFile(resolve(dirname(file), specifier));
        const symbol = target && checker.getSymbolAtLocation(target);
        if (!symbol) {
          errors.push(`Missing module: ${file} -> ${specifier}`);
          continue;
        }
        const names = new Set(checker.getExportsOfModule(symbol).map(entry => entry.name));
        for (const binding of bindings.elements) {
          const name = (binding.propertyName || binding.name).text;
          if (!names.has(name)) errors.push(`Missing export: ${file} imports "${name}" from ${specifier}`);
        }
      }
    }
    assert.deepEqual(errors, []);
  });
});
