// Política de Privacidade e Termos de Uso: abrem sem conta e nos idiomas da interface.
import { uiLocale } from '../language/locale.ts';
import { copy } from '../language/messages/legal.ts';
import { Page } from '../ui/Page.tsx';
import { Title } from '../ui/Title.tsx';
import { identity as current, legalReady, legalValues, type LegalIdentity } from './identity.ts';
import { bold, parse } from './markdown.ts';
import privacidadeIt from './privacidade.it.md?raw';
import termosIt from './termos.it.md?raw';
import privacidadeEn from './privacidade.en.md?raw';
import privacidadeEs from './privacidade.es.md?raw';
import privacidadePt from './privacidade.pt.md?raw';
import termosEn from './termos.en.md?raw';
import termosEs from './termos.es.md?raw';
import termosPt from './termos.pt.md?raw';
import './legal.css';

export type LegalDocument = 'privacidade' | 'termos';
export const legalSources = {
  privacidade: { pt: privacidadePt, es: privacidadeEs, it: privacidadeIt, en: privacidadeEn },
  termos: { pt: termosPt, es: termosEs, it: termosIt, en: termosEn },
};

const Text = ({ children }: { children: string }) =>
  bold(children).map((piece, index) => (index % 2 ? <strong key={index}>{piece}</strong> : piece));

export function LegalPage({
  document,
  identity = current,
}: {
  document: LegalDocument;
  identity?: LegalIdentity;
}) {
  const locale = uiLocale();
  const language =
    locale === 'it-IT' ? 'it' : locale === 'en-US' ? 'en' : locale === 'es-CO' ? 'es' : 'pt';
  const values = legalValues(identity, language);
  if (!values || !legalReady(identity))
    return (
      <Page narrow>
        <Title>{document === 'termos' ? copy().termos : copy().privacidade}</Title>
        <p>{copy().emPreparacao}</p>
      </Page>
    );
  return (
    <Page narrow>
      <article className="legal">
        {parse(legalSources[document][language], values).map((block, index) => {
          if (block.kind === 'h1') return <Title key={index}>{block.text}</Title>;
          if (block.kind === 'ul')
            return (
              <ul key={index}>
                {block.items.map((item, position) => (
                  <li key={position}>
                    <Text>{item}</Text>
                  </li>
                ))}
              </ul>
            );
          const Tag = block.kind;
          return (
            <Tag key={index}>
              <Text>{block.text}</Text>
            </Tag>
          );
        })}
      </article>
    </Page>
  );
}
