import ts from 'typescript';

// With verbatimModuleSyntax, only whole import type and export type statements disappear.
export function runtimeRequests(file, source) {
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
  const requests = [];
  for (const node of parsed.statements) {
    if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)) continue;
    if (!node.moduleSpecifier || node.isTypeOnly || node.importClause?.isTypeOnly) continue;
    requests.push(node.moduleSpecifier.text);
  }
  return requests;
}
