// Cache Storage em memória para testar o cache público sem navegador.
type Key = RequestInfo | URL;
const keyOf = (input: Key) =>
  typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

export function memoryCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const entryStore = (name: string) => {
    let store = stores.get(name);
    if (!store) {
      store = new Map();
      stores.set(name, store);
    }
    return store;
  };
  const caches = {
    async open(name: string) {
      const store = entryStore(name);
      return {
        async match(input: Key) {
          return store.get(keyOf(input))?.clone();
        },
        async put(input: Key, response: Response) {
          store.set(keyOf(input), response.clone());
        },
        async delete(input: Key) {
          return store.delete(keyOf(input));
        },
        async keys() {
          return [...store.keys()].map((url) => new URL(url, 'http://localhost'));
        },
      };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
    async match(input: Key) {
      for (const store of stores.values()) {
        const hit = store.get(keyOf(input));
        if (hit) return hit.clone();
      }
      return undefined;
    },
    entries() {
      return Object.fromEntries(
        [...stores.entries()].map(([name, store]) => [name, [...store.keys()].sort()]),
      );
    },
  };
  return caches;
}
