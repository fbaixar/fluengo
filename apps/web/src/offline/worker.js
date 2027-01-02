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
/**
 * Só telas sem nada em andamento podem ser recarregadas. Lição, teste de nível, jogo,
 * história, conversa e formulários guardam o que a pessoa está fazendo só na memória.
 */
const idlePaths =
  /^\/(?:idiomas|curso\/[^/]+|praticar|historias|ninho|ranking|privacidade|termos)?\/?$/;
const presentation =
  /^\/(?:aprender-ingles|aprender-espanhol-colombiano|como-funciona|perguntas-frequentes|es(?:\/[a-z-]+)?|en(?:\/(?:learn-spanish|learn-portuguese|how-it-works|faq))?|it(?:\/(?:learn-spanish|learn-portuguese|how-it-works|faq))?)\/?$/;
const busy = (tab) => !idlePaths.test(new URL(tab.url).pathname);
async function activate() {
  const tabs = await self.clients.matchAll({ includeUncontrolled: true });
  // Mesmo depois da troca outra aba pode pedir chunks da versão anterior.
  const names = await caches.keys();
  const oldShells = names.filter(
    (name) => name.startsWith(prefix) && (DISABLED || name !== current),
  );
  // A cópia pública antiga sai sempre: o site agora precisa de internet.
  const deletions = [caches.delete('fluengo-public-v1')];
  if (DISABLED || !tabs.some(busy)) {
    deletions.push(...oldShells.map((name) => caches.delete(name)));
  }
  await Promise.all(deletions);
  if (DISABLED) return self.registration.unregister();
  await self.clients.claim();
  // Só numa troca de versão (na primeira visita não há casca antiga).
  if (!oldShells.length) return;
  // Sem esperar: a navegação só termina depois que este worker acaba de ativar.
  for (const tab of tabs) {
    if (!busy(tab)) void tab.navigate?.(tab.url)?.catch(() => undefined);
  }
}
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (DISABLED || request.method !== 'GET') return;
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin || /^\/api(?:\/|$)/.test(pathname)) return;
  // Arquivos das páginas de apresentação e o APK vêm sempre do servidor.
  if (/^\/(?:site\/|baixar\/|robots\.txt|sitemap\.xml)/.test(pathname)) return;
  // As páginas de apresentação também; sem internet, cai no app, que avisa.
  if (request.mode === 'navigate' && presentation.test(pathname)) {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html', { cacheName: current })),
    );
    return;
  }
  const path = request.mode === 'navigate' ? '/index.html' : pathname;
  const known = FILES.includes(path);
  if (!known && !path.startsWith('/assets/')) return;
  event.respondWith(
    (known ? caches.match(path, { cacheName: current }) : caches.match(path))
      .catch(() => undefined)
      .then((hit) => hit || fetch(request)),
  );
});
