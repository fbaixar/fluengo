import type { LearnerLocale } from '@fluengo/contracts';
import spanish from './shop-es-CO.json' with { type: 'json' };
import { shopCatalogSchema } from '@fluengo/contracts';
import catalog from './shop-catalog.json' with { type: 'json' };

/** Catálogo validado ao carregar. */
export const shopCatalog = shopCatalogSchema.parse(catalog).items;

const translations: Record<string, { name: string; description: string }> = spanish;
const translated = shopCatalogSchema.parse({
  items: shopCatalog.map((item) => {
    const copy = translations[item.id];
    if (!copy) throw new Error('Falta tradução de ' + item.id);
    return { ...item, ...copy };
  }),
}).items;
export function shopCatalogFor(locale: LearnerLocale = 'pt-BR') {
  return locale === 'es-CO' ? translated : shopCatalog;
}
