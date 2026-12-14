// Service worker: deixa o app abrir e funcionar sem sinal.
// Ao publicar uma versão nova do app, aumente o número abaixo.
const VERSAO = 'ficha-campo-v2';
const ARQUIVOS = [
  './', 'index.html', 'app.js', 'config.js', 'manifest.webmanifest',
  'logo-consorcio.png', 'logo-pd.png',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'
];
const EXTERNOS = 'ficha-campo-externos';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSAO && k !== EXTERNOS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return; // envios ao servidor passam direto
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // Abre na hora com a cópia guardada e atualiza em segundo plano
    // (a versão nova aparece na próxima vez que o app for aberto).
    e.respondWith((async () => {
      const cache = await caches.open(VERSAO);
      const hit = (await cache.match(req, { ignoreSearch: true })) ||
                  (req.mode === 'navigate' ? await cache.match('index.html') : null);
      const rede = fetch(req).then(r => { if (r.ok) cache.put(req, r.clone()); return r; });
      if (hit) { e.waitUntil(rede.catch(() => {})); return hit; }
      return rede.catch(() => Response.error());
    })());
  } else if (url.hostname === 'cdnjs.cloudflare.com') {
    // Biblioteca do Excel: guarda depois do primeiro uso.
    e.respondWith(caches.open(EXTERNOS).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r;
    }));
  }
});
