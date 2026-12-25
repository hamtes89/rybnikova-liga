const CACHE_NAME = 'rybnikova-liga-v19';
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './css/styles.css',
    './css/cards.css',
    './js/config.js',
    './js/supabaseClient.js',
    './js/auth.js',
    './js/app.js',
    './js/utils/offlineQueue.js',
    './js/utils/spayd.js',
    './js/utils/icsExport.js',
    './js/utils/avatarSvg.js',
    './js/utils/shareCanvas.js',
    './js/views/dashboard.js',
    './js/views/finances.js',
    './js/views/rosterStats.js',
    './js/views/admin.js',
    './js/views/board.js',
    './js/views/liveScorer.js',
    './js/views/liveTicker.js'

];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => { })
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
    const url = event.request.url;
    if (event.request.method !== 'GET' || !url.startsWith('http') || url.includes('supabase.co')) {
        return;
    }
    event.respondWith(
        fetch(event.request)
            .then((response) => {
                if (response.ok) {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                }
                return response;
            })
            .catch(() => caches.match(event.request))
    );
});
