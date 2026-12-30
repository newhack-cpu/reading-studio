const CACHE_NAME = 'tablet-reading-pwa-v25.6';
const CORE_ASSETS = [
  './',
  './index.html',
  './reading.css',
  './reading.js',
  './live-coach.js',
  './course-index-public.js',
  './cs408-lab.js',
  './today-course.js',
  './reading-bank.js',
  './kaoyan-intensive-2012-2015.js',
  './listening-bank.js',
  './listening.js',
  './manifest.webmanifest',
  './lib/favicon.svg',
  './lib/deck.js',
  './lib/kaoyan-new-syllabus.js',
  './lib/kaoyan-contexts.js',
  './lib/lookup-model.js',
  './lib/sync-model.js',
  './lib/review-model.js',
  './lib/study-hub-model.js',
  './lib/vocab-verify-engine.js', './lib/english-data.js', './lib/english-lab.js', './lib/morning.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS.map(path => new Request(path, {cache: 'reload'})))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k.startsWith('tablet-reading-pwa-') && k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isOtaBypassPath(pathname) {
  const p = String(pathname || '').toLowerCase();
  return (
    p === '/apk-version.json' ||
    p.endsWith('/apk-version.json') ||
    p === '/studynote-version.json' ||
    p.endsWith('/studynote-version.json') ||
    p.includes('/downloads/') ||
    p.endsWith('.apk')
  );
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  // Never cache GitHub API, DeepSeek API, or non-GET requests
  if (url.origin !== self.location.origin || req.method !== 'GET') return;

  // CRITICAL: Never cache or intercept OTA version manifest or APK downloads!
  // Bypass directly to native fresh network fetch so phones/tablets always see newest version immediately.
  if (isOtaBypassPath(url.pathname)) return;

  const isRange = req.headers.has('range');
  event.respondWith(
    fetch(req)
      .then(res => {
        // Strictly cache only complete HTTP 200 same-origin basic responses (never HTTP 206 Partial Content)
        if (!isRange && res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit => {
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return new Response('Offline resource unavailable', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }))
  );
});
