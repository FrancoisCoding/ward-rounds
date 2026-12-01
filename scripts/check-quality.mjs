import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const errors = [];
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
for (const file of tracked) {
  if (/(?:^|\/)(?:debug\.log|(?:npm-debug|yarn-debug|yarn-error|pnpm-debug)\.log.*)$/.test(file)) {
    errors.push(file + ' is a tracked debug log');
  }
}

function inspect(file) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  function visit(node) {
    const assertion = ts.isAsExpression(node) || ts.isTypeAssertionExpression(node);
    const property = ts.isPropertyAccessExpression(node);
    const message = node.kind === ts.SyntaxKind.AnyKeyword || node.kind === ts.SyntaxKind.UnknownKeyword
      ? 'use a concrete type'
      : assertion && (ts.isAsExpression(node.expression) || ts.isTypeAssertionExpression(node.expression))
        ? 'replace double assertions with type validation'
        : property && node.expression.getText(source) === 'z'
          && ['any', 'unknown', 'looseObject'].includes(node.name.text)
          ? 'use a validated schema'
          : property && node.expression.getText(source) === 'console' && node.name.text === 'debug'
            ? 'remove debug logging' : null;
    if (message) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      errors.push(file + ':' + line + ' ' + message);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

function scan(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) scan(path);
    else if (/\.(?:ts|tsx|mjs)$/.test(entry.name)) inspect(path);
  }
}

for (const directory of ['app', 'lib', 'scripts', 'tests']) scan(directory);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Repository type and log checks passed.');
}
