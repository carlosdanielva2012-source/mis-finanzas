// Mis Finanzas - permite abrir la app sin internet.
// Los datos NO se guardan aquí: viven en IndexedDB y en tu hoja de Google.
const CACHE = 'mis-finanzas-v1';
const APP = ['./', 'privacidad.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js',
  'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(APP);
    await Promise.allSettled(LIBS.map((u) => c.add(u))); // si una falla, la app se instala igual
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('mis-finanzas-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const esLib = LIBS.includes(request.url);
  // Google (inicio de sesión, Drive, Sheets) siempre va directo a la red
  if (!esLib && !request.url.startsWith(self.registration.scope)) return;

  if (esLib) {
    e.respondWith(caches.match(request.url).then((r) => r || fetch(request)));
    return;
  }

  // Archivos de la app: primero la red, para recibir tus cambios; sin conexión, la copia guardada
  // Solo la app usa la copia './'; otras páginas (privacidad.html) se guardan aparte para no reemplazarla
  const ruta = request.url.split(/[?#]/)[0].slice(self.registration.scope.length);
  const clave = request.mode === 'navigate' && (ruta === '' || ruta === 'index.html') ? './' : request;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const red = fetch(request, { cache: 'no-cache' }).then(async (r) => {
      if (r.ok) await c.put(clave, r.clone());
      return r;
    });
    red.catch(() => {});
    const guardado = await c.match(clave);
    if (!guardado) return red;
    const espera = new Promise((ok) => setTimeout(() => ok(guardado), 4000));
    return Promise.race([red.catch(() => guardado), espera]);
  })());
});
