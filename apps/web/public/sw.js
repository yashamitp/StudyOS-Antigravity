// StudyOS Service Worker — caches static app shell only.
// NEVER caches authenticated /api/* responses in shared CacheStorage.
const CACHE_NAME = 'studyos-shell-v1';
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/assets/studyos.svg',
  '/assets/Lookout-Day.png',
  '/assets/Lookout-Night.png',
  '/assets/fonts/geist.woff2',
  '/assets/fonts/inter.woff2',
  '/assets/fonts/dm-mono.ttf',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/') || event.request.method !== 'GET') {
    return; // Never cache authenticated API traffic
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((res) => {
          if (res.ok && url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match('/'));
    })
  );
});

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : { title: 'StudyOS', body: 'You have a study reminder.' };
  event.waitUntil(
    self.registration.showNotification(data.title || 'StudyOS', {
      body: data.body || '',
      icon: '/assets/studyos.svg',
      data: { href: data.href || '/dashboard' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const href = event.notification.data?.href || '/dashboard';
  event.waitUntil(self.clients.openWindow(href));
});
