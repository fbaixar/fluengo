// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { LanguageProvider } from '../language/LanguageProvider.tsx';
import { identity, legalReady, legalValues, type LegalIdentity } from './identity.ts';
import { LegalAcceptance, LegalLinks } from './LegalLinks.tsx';
import { LegalPage, legalSources, type LegalDocument } from './LegalPage.tsx';
import { parse } from './markdown.ts';

const complete: LegalIdentity = {
  responsavel: 'Empresa de Exemplo',
  documento: '00.000.000/0000-00',
  endereco: 'Rua de Exemplo, 1',
  email: 'contato@example.com',
  telefone: '(00) 0000-0000',
  encarregado: 'Pessoa de Exemplo',
  vigencia: '2027-01-15',
  provedor_email: 'Correio de Exemplo',
  transferencia_email: {
    pt: 'regra em português',
    es: 'regla en español',
    en: 'Text',
    it: 'Testo',
  },
};
const documents: LegalDocument[] = ['privacidade', 'termos'];
const fields = (text: string) => [...new Set(text.match(/\{\{\w+\}\}/g))].sort();
const show = (document: LegalDocument, from: LegalIdentity) =>
  render(
    <MemoryRouter>
      <LanguageProvider pathname={`/${document}`}>
        <LegalPage document={document} identity={from} />
      </LanguageProvider>
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('textos legais', () => {
  it.each(documents)(
    '%s tem a mesma estrutura e os mesmos campos em português, espanhol e italiano',
    (document) => {
      const { pt, es, en, it: italian } = legalSources[document];
      const shape = (text: string, language: 'pt' | 'es' | 'it' | 'en') =>
        parse(text, legalValues(complete, language)!).map((block) =>
          block.kind === 'ul' ? `ul${block.items.length}` : block.kind,
        );
      expect(shape(es, 'es')).toEqual(shape(pt, 'pt'));
      expect(fields(es)).toEqual(fields(pt));
      // As traduções inglesa e italiana incluem um aviso sobre a versão original.
      expect(shape(italian, 'it')).toEqual(shape(en, 'en'));
      expect(fields(italian)).toEqual(fields(pt));
    },
  );

  it.each(documents)('%s sai sem campo aberto nem marca de Markdown', (document) => {
    localStorage.setItem('fluengo-locale', 'pt-BR');
    show(document, complete);
    const text = window.document.body.textContent!;
    expect(text).toContain('15 de janeiro de 2027');
    expect(text).toContain('contato@example.com');
    expect(text).not.toMatch(/\{\{|\*\*|^#/m);
  });

  it('com um campo faltando, não mostra texto com lacuna nem pede aceite', () => {
    for (const key of Object.keys(complete) as (keyof LegalIdentity)[]) {
      const missing = {
        ...complete,
        [key]: key === 'transferencia_email' ? { pt: 'só um idioma', es: '' } : '',
      };
      expect(legalReady(missing), key).toBe(false);
    }
    for (const vigencia of ['2027-02-30', '2027-13-01', '15/01/2027'])
      expect(legalReady({ ...complete, vigencia }), vigencia).toBe(false);
    localStorage.setItem('fluengo-locale', 'pt-BR');
    show('termos', {
      ...complete,
      transferencia_email: { pt: 'só um idioma', es: '', en: 'Text' },
    });
    expect(screen.getByText(/em preparação|en preparación/)).toBeTruthy();
    cleanup();
    render(<LegalAcceptance ready={false} />);
    render(<LegalLinks ready={false} />);
    expect(screen.queryAllByRole('link')).toEqual([]);
  });

  it('pronto, o cadastro leva aos dois textos', () => {
    render(<LegalAcceptance ready />);
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/termos',
      '/privacidade',
    ]);
    expect(window.document.body.textContent).toMatch(/18/);
  });

  it('o CNPJ publicado tem dígitos verificadores certos', () => {
    const digits = identity.documento.replace(/\D/g, '');
    expect(digits).toHaveLength(14);
    for (const size of [12, 13]) {
      const sum = [...digits.slice(0, size)].reduce(
        (total, digit, index) => total + Number(digit) * (((size - 1 - index) % 8) + 2),
        0,
      );
      expect(Number(digits[size])).toBe(sum % 11 < 2 ? 0 : 11 - (sum % 11));
    }
  });
});
