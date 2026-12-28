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
          ),
  );
});
let updatingTab;
self.addEventListener('message', (event) => {
  if (event.data === 'activate') {
    updatingTab = event.source?.id;
    self.skipWaiting();
  }
});
async function activate() {
  const tabs = await self.clients.matchAll({ includeUncontrolled: true });
  // Mesmo depois da troca outra aba pode pedir chunks da versão anterior.
  const names = await caches.keys();
  const oldShells = names.filter(
    (name) => name.startsWith(prefix) && (DISABLED || name !== current),
  );
  // A cópia pública antiga sai sempre: o site agora precisa de internet.
  const deletions = [caches.delete('fluengo-public-v1')];
  if (DISABLED || tabs.every((tab) => tab.id === updatingTab)) {
    deletions.push(...oldShells.map((name) => caches.delete(name)));
  }
  await Promise.all(deletions);
  if (DISABLED) await self.registration.unregister();
  else await self.clients.claim();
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
