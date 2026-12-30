import ts from 'typescript';
import { expect, it } from 'vitest';

const structural = new Set([
  'accept',
  'as',
  'autoCapitalize',
  'autoComplete',
  'className',
  'clipRule',
  'cx',
  'cy',
  'd',
  'encType',
  'enterKeyHint',
  'fill',
  'fillRule',
  'focusable',
  'form',
  'height',
  'href',
  'htmlFor',
  'id',
  'inputMode',
  'key',
  'lang',
  'method',
  'name',
  'pattern',
  'points',
  'preserveAspectRatio',
  'rel',
  'role',
  'rx',
  'ry',
  'spellCheck',
  'stroke',
  'strokeLinecap',
  'strokeLinejoin',
  'strokeWidth',
  'style',
  'target',
  'to',
  'transform',
  'type',
  'version',
  'viewBox',
  'width',
  'x',
  'xmlns',
  'xmlnsXlink',
  'xlinkHref',
  'y',
]);
const allowedText = new Set([
  'Hello!',
  'Bye!',
  'Hi!',
  'Yes!',
  '¡Hola!',
  '¡Buenas!',
  '¡Sí!',
  'Enter',
  'XP',
  'min',
  'Tab',
]);
const allowedProse = [
  /^[MmLlHhVvCcSsQqTtAaZz0-9\s.,()+\-*/]+$/,
  /^(?:translate|scale|rotate|matrix|none|var\(|calc\(|hsl|rgb|url\()/,
  /^\((?:prefers|min-width|max-width)/,
  /^[a-z-]+: $/,
  /^\.[\w-]+(?:[\s,>+~]+\.[\w-]+)*$/,
];

function isStructuralAttribute(name: string) {
  if (name.startsWith('data-')) return true;
  if (name.startsWith('aria-') && name !== 'aria-label' && name !== 'aria-description') return true;
  return structural.has(name) || /^(?:stroke|fill)[A-Z]/.test(name);
}

function insideLoadCall(node: ts.Node, tree: ts.SourceFile) {
  let parent = node.parent;
  while (parent && parent !== tree) {
    if (ts.isCallExpression(parent)) {
      const callee = parent.expression.getText(tree);
      if (callee === 'import' || callee === 'screen') return true;
    }
    if (ts.isFunctionDeclaration(parent) || ts.isSourceFile(parent)) return false;
    parent = parent.parent;
  }
  return false;
}

function insideSkippedAttribute(node: ts.Node, tree: ts.SourceFile) {
  let parent = node.parent;
  while (parent && parent !== tree) {
    if (ts.isJsxAttribute(parent)) return isStructuralAttribute(parent.name.getText(tree));
    if (
      ts.isJsxElement(parent) ||
      ts.isJsxFragment(parent) ||
      ts.isArrowFunction(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isFunctionExpression(parent)
    )
      return false;
    parent = parent.parent;
  }
  return false;
}

function looksLikeProse(text: string) {
  const trimmed = text.trim();
  if (!/\p{L}/u.test(trimmed)) return false;
  if (allowedProse.some((pattern) => pattern.test(trimmed))) return false;
  if (allowedText.has(trimmed)) return false;
  // Frase com duas palavras, palavra capitalizada (inclusive depois de símbolo) ou acento português.
  return (
    /\p{L}{2,}[^\n]*?\s+\S*\p{L}{2,}/u.test(trimmed) ||
    /(?:^|[^\p{L}])\p{Lu}\p{Ll}+/u.test(trimmed) ||
    /[ãõçÃÕÇ]/u.test(trimmed)
  );
}

const interfaceFiles = import.meta.glob(
  ['../**/*.tsx', '!../**/*.test.tsx', '!../language/**', '!../**/testing.tsx'],
  { query: '?raw', import: 'default', eager: true },
);

it('mantém texto visível e rótulos no catálogo', () => {
  const matches: string[] = [];
  for (const [file, source] of Object.entries(interfaceFiles)) {
    const tree = ts.createSourceFile(file, String(source), ts.ScriptTarget.Latest, true);
    function report(text: string) {
      matches.push(file + ' ' + JSON.stringify(text));
    }
    function visit(node: ts.Node) {
      if (ts.isJsxText(node)) {
        const text = node.text.trim();
        if (/\p{L}/u.test(text) && !allowedText.has(text)) report(node.text);
      } else if (ts.isJsxAttribute(node)) {
        const name = node.name.getText(tree);
        if (!isStructuralAttribute(name) && node.initializer) {
          if (ts.isStringLiteral(node.initializer) && looksLikeProse(node.initializer.text))
            report(node.initializer.text);
        }
      } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        const parent = node.parent;
        if (
          !ts.isImportDeclaration(parent) &&
          !ts.isExportDeclaration(parent) &&
          !insideSkippedAttribute(node, tree) &&
          !insideLoadCall(node, tree) &&
          looksLikeProse(node.text)
        )
          report(node.text);
      } else if (ts.isTemplateExpression(node)) {
        if (!insideSkippedAttribute(node, tree) && !insideLoadCall(node, tree)) {
          const chunks = [node.head, ...node.templateSpans.map((s) => s.literal)];
          for (const chunk of chunks) {
            if (looksLikeProse(chunk.text)) report(chunk.text);
          }
        }
        visit(node.head);
        for (const span of node.templateSpans) visit(span.expression);
        return;
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
  expect(matches).toEqual([]);
});

const sourceFiles = import.meta.glob(
  [
    '../**/*.{ts,tsx}',
    '!../**/*.test.{ts,tsx}',
    '!../**/*.d.ts',
    '!../language/**',
    '!../**/testing.{ts,tsx}',
    '!../**/test-utils.ts',
    // Nome próprio e endereço de quem responde pelo Fluengo: não se traduzem.
    '!../legal/identity.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
);
const portuguese =
  /[ãõçÃÕÇ]|\b(voc[eê]|tamb[eé]m|obrigad[oa]|carinho|semente|estudo|filhote|express[aã]o|cora[cç][aã]o|p[aá]gina|b[oô]nus)\b/i;

it('não deixa português fixo fora do catálogo', () => {
  const matches: string[] = [];
  for (const [file, source] of Object.entries(sourceFiles)) {
    const tree = ts.createSourceFile(file, String(source), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node) {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        const parent = node.parent;
        if (
          !ts.isImportDeclaration(parent) &&
          !ts.isExportDeclaration(parent) &&
          portuguese.test(node.text)
        )
          matches.push(file + ' ' + JSON.stringify(node.text));
      } else if (ts.isTemplateExpression(node)) {
        const text = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(' ');
        if (portuguese.test(text)) matches.push(file + ' ' + JSON.stringify(text));
        visit(node.head);
        for (const span of node.templateSpans) visit(span.expression);
        return;
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
  expect(matches).toEqual([]);
});
