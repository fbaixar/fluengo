import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { App } from './App.tsx';

it('mostra o nome do produto', () => {
  expect(renderToStaticMarkup(<App />)).toContain('<h1>Fluengo</h1>');
});
