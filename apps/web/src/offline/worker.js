/* global FILES, VERSION, DISABLED */
// Constantes injetadas pelo build. A instalação só termina com todas as telas.
const prefix = 'fluengo-shell-';
const current = prefix + VERSION;
self.addEventListener('install', (event) => {
  event.waitUntil(
    DISABLED
      ? self.skipWaiting()
      : caches
          .open(current)
          .then((cache) =>
            cache.addAll(
              FILES.map((path) => new Request(path, { cache: 'reload', credentials: 'omit' })),
            ),
          )
          // A versão publicada vale na hora, sem esperar o toque em "atualizar".
          .then(() => self.skipWaiting()),
  );
});
self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
});
/** Quem está numa lição não é recarregado: a resposta em andamento se perderia. */
const inLesson = (tab) => String(tab.url).includes('/licao/');
async function activate() {
  const tabs = await self.clients.matchAll({ includeUncontrolled: true });
  // Mesmo depois da troca outra aba pode pedir chunks da versão anterior.
  const names = await caches.keys();
  const oldShells = names.filter(
    (name) => name.startsWith(prefix) && (DISABLED || name !== current),
  );
  // A cópia pública antiga sai sempre: o site agora precisa de internet.
  const deletions = [caches.delete('fluengo-public-v1')];
  if (DISABLED || !tabs.some(inLesson)) {
    deletions.push(...oldShells.map((name) => caches.delete(name)));
  }
  await Promise.all(deletions);
  if (DISABLED) return self.registration.unregister();
  await self.clients.claim();
  // Só numa troca de versão (na primeira visita não há casca antiga).
  if (!oldShells.length) return;
  // Sem esperar: a navegação só termina depois que este worker acaba de ativar.
  for (const tab of tabs) {
    if (!inLesson(tab)) void tab.navigate?.(tab.url)?.catch(() => undefined);
  }
}
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (DISABLED || request.method !== 'GET') return;
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin || /^\/api(?:\/|$)/.test(pathname)) return;
  const path = request.mode === 'navigate' ? '/index.html' : pathname;
  const known = FILES.includes(path);
  if (!known && !path.startsWith('/assets/')) return;
  event.respondWith(
    (known ? caches.match(path, { cacheName: current }) : caches.match(path))
      .catch(() => undefined)
      .then((hit) => hit || fetch(request)),
  );
});
