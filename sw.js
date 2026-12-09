/* Service worker: permite instalar la app y abrirla sin conexión.
   Si cambias algún archivo y no ves el cambio en el móvil, sube el número de CACHE. */
const CACHE = 'casa-v4-2';
const ARCHIVOS = [
  './', './index.html', './styles.css', './app.js', './config.js', './zonas.js', './datos-iniciales.js', './secciones.js', './platos.js',
  './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  // cache: 'reload' → descarga los archivos de verdad, sin usar copias viejas del navegador
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Archivos de la app: primero red (para tener siempre la última versión), si no hay red, la copia guardada
  if (url.origin === location.origin) {
    e.respondWith(
      // 'no-cache': siempre pregunta a GitHub si el archivo ha cambiado (así las actualizaciones llegan al momento)
      fetch(req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache' }) : new Request(req, { cache: 'no-cache' }))
        .then(res => { const copia = res.clone(); caches.open(CACHE).then(c => c.put(req, copia)); return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // Librería de Firebase: se guarda la primera vez y luego se usa la copia
  if (url.hostname === 'www.gstatic.com') {
    e.respondWith(
      caches.match(req).then(r => r || fetch(req).then(res => {
        const copia = res.clone(); caches.open(CACHE).then(c => c.put(req, copia)); return res;
      }))
    );
  }
  // Todo lo demás (la base de datos en tiempo real) pasa directo, sin tocar.
});
