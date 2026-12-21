// Check named runtime imports across native JS and TypeScript implementations.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

function* runtimeImports(source) {
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || statement.importClause?.isTypeOnly) continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    const names = bindings.elements
      .filter(binding => !binding.isTypeOnly)
      .map(binding => (binding.propertyName || binding.name).text);
    yield { specifier: statement.moduleSpecifier.text, names };
  }
}

describe('ES module import/export integrity', () => {
  test('every named import resolves to an exported symbol in its target module', () => {
    const files = globSync('src/**/*.{js,ts}');
    const program = ts.createProgram(files, { allowJs: true, noLib: true, noEmit: true, types: [] });
    const checker = program.getTypeChecker();
    const errors = [];
    for (const file of files) {
      const source = program.getSourceFile(file);
      for (const { specifier, names } of runtimeImports(source)) {
        const target = program.getSourceFile(resolve(dirname(file), specifier));
        const symbol = target && checker.getSymbolAtLocation(target);
        if (!symbol) {
          errors.push(`Missing module: ${file} -> ${specifier}`);
          continue;
        }
        const exported = new Set(checker.getExportsOfModule(symbol).map(entry => entry.name));
        for (const name of names) {
          if (!exported.has(name)) errors.push(`Missing export: ${file} imports "${name}" from ${specifier}`);
        }
      }
    }
    assert.deepEqual(errors, []);
  });
});
