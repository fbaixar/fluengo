import { shopCatalogSchema } from '@fluengo/contracts';
import catalog from './shop-catalog.json' with { type: 'json' };

/** Catálogo validado ao carregar. */
export const shopCatalog = shopCatalogSchema.parse(catalog).items;
