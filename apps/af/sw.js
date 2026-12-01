const CACHE_NAME = 'infoagro-biometrico-v3';
const MODELS = 'https://justadudewhohacks.github.io/face-api.js/models/';
const CORE_ASSETS = [
  './',
  './af.html',
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css',
  'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css',
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js',
  'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js',
  MODELS + 'tiny_face_detector_model-weights_manifest.json',
  MODELS + 'tiny_face_detector_model-shard1',
  MODELS + 'face_landmark_68_model-weights_manifest.json',
  MODELS + 'face_landmark_68_model-shard1',
  MODELS + 'face_recognition_model-weights_manifest.json',
  MODELS + 'face_recognition_model-shard1',
  MODELS + 'face_recognition_model-shard2'
];

// Solo estos orígenes se cachean. Odoo y Data API Builder (Exactus) NUNCA:
// los datos de asistencia deben ir siempre a la red.
const STATIC_HOSTS = ['cdn.jsdelivr.net', 'justadudewhohacks.github.io'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      // add individual: si un recurso falla no se pierde toda la instalación
      Promise.all(CORE_ASSETS.map(url => cache.add(url).catch(err => console.warn('SW no cacheó', url, err))))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // App propia (mismo origen): red primero para recibir actualizaciones, caché como respaldo offline.
  // Se excluye /api (DAB servido en el mismo origen).
  if (url.origin === self.location.origin) {
    if (url.pathname.includes('/api/') || url.pathname.endsWith('/api')) return;
    event.respondWith(
      Promise.race([
        fetch(req),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))
      ])
        .then(res => { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./af.html')))
    );
    return;
  }

  // CDN y modelos de face-api: caché primero (no cambian).
  if (STATIC_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.match(req).then(cached => cached || fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
        return res;
      }))
    );
  }
  // Cualquier otro origen (Odoo, DAB, túneles): no se intercepta.
});
