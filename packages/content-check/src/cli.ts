import { resolve } from 'node:path';
import { checkContent } from './check.ts';

const root = resolve(process.argv[2] ?? 'content');
const { files, errors } = checkContent(root);
for (const { file, step, reason } of errors) {
  console.error(`${file}${step ? ` [passo ${step}]` : ''}: ${reason}`);
}
console.log(`content:check: ${files} arquivo(s) JSON, ${errors.length} erro(s).`);
if (errors.length > 0) process.exitCode = 1;
