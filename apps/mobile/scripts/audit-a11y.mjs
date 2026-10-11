import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditSource } from './a11y-rules.mjs';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const srcDir = join(root, 'src');

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx$/.test(path) && !/\.test\.tsx$/.test(path) ? [path] : [];
  });
}

let total = 0;
for (const file of walk(srcDir)) {
  const issues = auditSource(readFileSync(file, 'utf8'));
  for (const issue of issues) {
    total += 1;
    console.error(`${relative(root, file)}:${issue.line} [${issue.rule}] ${issue.message}`);
  }
}

if (total > 0) {
  console.error(`\naudit:a11y encontrou ${total} problema(s).`);
  process.exit(1);
}
console.log('audit:a11y: nenhum problema encontrado.');
