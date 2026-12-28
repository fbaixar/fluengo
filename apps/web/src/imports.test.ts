/// <reference types="node" />
// A imagem do site não leva brand, design nem docs: produção só importa de dentro de apps/web.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const web = resolve(import.meta.dirname, '..');
const src = join(web, 'src');
const root = resolve(web, '../..');
const forbidden = new Set(['brand', 'content', 'design', 'docs']);
const codeExtensions = new Set(['.css', '.js', '.jsx', '.mjs', '.ts', '.tsx']);

function isTest(path: string): boolean {
  const rel = relative(src, path).replaceAll(sep, '/');
  return (
    /\.(test|spec)\.[^.]+$/.test(rel) ||
    /(^|\/)testing(\/|\.[^.]+$)/.test(rel) ||
    /(^|\/)test-utils\.[^.]+$/.test(rel)
  );
}

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(path));
    else if (codeExtensions.has(extname(entry.name)) && !isTest(path)) files.push(path);
  }
  return files;
}

function specifiers(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/\b(?:from|import|require)\s*(?:\(\s*)?['"]([^'"]+)['"]/g)) {
    found.push(match[1]!);
  }
  for (const match of text.matchAll(/import\.meta\.glob\s*\(\s*['"]([^'"]+)['"]/g)) {
    found.push(match[1]!);
  }
  for (const match of text.matchAll(/url\(\s*['"]?([^'")]+?)['"]?\s*\)/g)) {
    found.push(match[1]!);
  }
  return found;
}

function escapesWeb(spec: string, file: string): boolean {
  const clean = spec.split(/[?#]/, 1)[0]!;
  if (!clean || /^(?:[a-z]+:)?\/\//i.test(clean) || clean.startsWith('#')) return false;
  const target = clean.startsWith('.')
    ? resolve(dirname(file), clean)
    : clean.startsWith('/')
      ? resolve(web, `.${clean}`)
      : null;
  if (!target) return false;
  const [top] = relative(root, target).split(sep);
  return forbidden.has(top ?? '');
}

describe('imports de produção de apps/web', () => {
  it('não importa brand, content, design ou docs de fora de apps/web', () => {
    const files = sourceFiles(src);
    expect(files.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of files) {
      for (const spec of specifiers(readFileSync(file, 'utf8'))) {
        if (escapesWeb(spec, file)) {
          offenders.push(`${relative(root, file).replaceAll(sep, '/')}: ${spec}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
