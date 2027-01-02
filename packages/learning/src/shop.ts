import { type LearnerLocale, shopCatalogSchema } from '@fluengo/contracts';
import italian from './shop-it-IT.json' with { type: 'json' };
import english from './shop-en-US.json' with { type: 'json' };
import spanish from './shop-es-CO.json' with { type: 'json' };
import catalog from './shop-catalog.json' with { type: 'json' };

/** Catálogo validado ao carregar. */
export const shopCatalog = shopCatalogSchema.parse(catalog).items;

const translations: Record<string, { name: string; description: string }> = spanish;
const translated = shopCatalogSchema.parse({
  items: shopCatalog.map((item) => {
    const copy = translations[item.id];
    if (!copy) throw new Error('Falta tradução de ' + item.id);
    return { ...item, name: copy.name, description: copy.description };
  }),
}).items;

const englishTranslations: Record<string, { name: string; description: string }> = english;
export const shopCatalogEn = shopCatalogSchema.parse({
  items: shopCatalog.map((item) => {
    const copy = englishTranslations[item.id];
    if (!copy) throw new Error('Missing translation for ' + item.id);
    return { ...item, name: copy.name, description: copy.description };
  }),
}).items;
const italianTranslations: Record<string, { name: string; description: string }> = italian;
export const shopCatalogIt = shopCatalogSchema.parse({
  items: shopCatalog.map((item) => {
    const copy = italianTranslations[item.id];
    if (!copy) throw new Error('Missing translation for ' + item.id);
    return { ...item, name: copy.name, description: copy.description };
  }),
}).items;
export function shopCatalogFor(locale: LearnerLocale = 'pt-BR') {
  if (locale === 'it-IT') return shopCatalogIt;
  return locale === 'en-US' ? shopCatalogEn : locale === 'es-CO' ? translated : shopCatalog;
}
