import ts from 'typescript';
import { expect, it } from 'vitest';
it('mantém texto visível e rótulos no catálogo', () => {
  const files = import.meta.glob(['../**/*.tsx', '!../**/*.test.tsx', '!../language/**'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const matches: string[] = [];
  for (const [file, source] of Object.entries(files)) {
    const tree = ts.createSourceFile(file, String(source), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node) {
      if (
        ts.isJsxText(node) &&
        /\p{L}/u.test(node.text) &&
        !['Hello!', 'Bye!', 'XP', 'min', 'Tab'].includes(node.text.trim())
      )
        matches.push(file + ' ' + node.text);
      if (
        ts.isJsxAttribute(node) &&
        /^(aria-label|placeholder|title|alt|label|message)$/.test(node.name.getText()) &&
        node.initializer &&
        ts.isStringLiteral(node.initializer) &&
        /\p{L}/u.test(node.initializer.text)
      )
        matches.push(file + ' ' + node.getText());
      if (
        ts.isJsxExpression(node) &&
        node.expression &&
        (ts.isStringLiteralLike(node.expression) || ts.isTemplateExpression(node.expression))
      ) {
        const content = ts.isTemplateExpression(node.expression)
          ? [
              node.expression.head.text,
              ...node.expression.templateSpans.map((span) => span.literal.text),
            ].join(' ')
          : node.expression.text;
        if (
          /\p{L}/u.test(content) &&
          (!ts.isJsxAttribute(node.parent) ||
            /^(aria-label|title|label|placeholder|alt|message)$/.test(node.parent.name.getText()))
        )
          matches.push(file + ' ' + content);
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
  expect(matches).toEqual([]);
});
