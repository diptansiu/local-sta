// Local STL Studio Service Worker — Automatic Full-Site Local Caching
// Precaches every built component (HTML, JS, CSS, self-hosted fonts, icons, manifest)
// and serves same-origin requests straight from local Cache Storage.
// Never intercepts or caches user-uploaded local files, blob:/data: URLs, or IndexedDB data.

const CACHE_PREFIX = 'local-stl-studio-';
const CACHE_VERSION = '__SW_CACHE_VERSION__';
const IS_DEV_MODE = CACHE_VERSION === '__SW_CACHE_' + 'VERSION__' || CACHE_VERSION === 'dev';
const CACHE_NAME = `${CACHE_PREFIX}${IS_DEV_MODE ? 'dev' : CACHE_VERSION}`;

const DEFAULT_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/pwa-192x192.png',
  '/icons/pwa-512x512.png',
  '/icons/pwa-maskable-512x512.png',
  '/icons/apple-touch-icon.png',
];

const INJECTED_ASSETS = /*__SW_PRECACHE_ASSETS__*/ [];
const PRECACHE_ASSETS = Array.from(new Set([...DEFAULT_SHELL, ...INJECTED_ASSETS]));

function isCacheableRequest(request, url) {
  if (request.method !== 'GET') return false;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.origin !== self.location.origin) return false;
  // Never cache Vite HMR websocket/polling endpoints or the SW script itself
  if (url.pathname === '/sw.js' || url.pathname === '/precache-manifest.json') return false;
  if (url.searchParams.has('token')) return false;
  if (url.pathname.startsWith('/@vite/') && url.pathname.includes('client')) return false;
  return true;
}

function isImmutableAsset(url) {
  // Vite hashed build outputs (e.g., /assets/index-Ab12Cd34.js, .css, .woff2)
  return (
    url.pathname.startsWith('/assets/') &&
    /[-_.][A-Za-z0-9_-]{6,}\.(js|mjs|css|woff2?|ttf|png|svg|webp|jpg|wasm)$/i.test(url.pathname)
  );
}

function isDevSourceRequest(url) {
  return (
    IS_DEV_MODE &&
    (url.pathname.startsWith('/src/') ||
      url.pathname.startsWith('/@fs/') ||
      url.pathname.startsWith('/@react-refresh') ||
      url.pathname.startsWith('/node_modules/'))
  );
}

async function cacheUrls(cache, urls, forceReload = false) {
  const unique = Array.from(
    new Set(
      urls.filter((raw) => {
        try {
          const parsed = new URL(raw, self.location.origin);
          return parsed.origin === self.location.origin && parsed.pathname !== '/sw.js';
        } catch {
          return false;
        }
      })
    )
  );

  await Promise.all(
    unique.map(async (raw) => {
      try {
        const req = new Request(raw, {
          credentials: 'same-origin',
          cache: forceReload ? 'reload' : 'default',
        });
        if (!forceReload) {
          const existing = await cache.match(req);
          if (existing) return;
        }
        const response = await fetch(req);
        if (response && response.ok && response.type !== 'opaque') {
          await cache.put(req, response.clone());
        }
      } catch {
        // Resilient precache: skip transiently unreachable dev URLs without aborting install
      }
    })
  );
}

async function computeCacheStatus() {
  const cache = await caches.open(CACHE_NAME);
  const keys = await cache.keys();
  let totalBytes = 0;

  await Promise.all(
    keys.map(async (req) => {
      try {
        const res = await cache.match(req);
        if (!res) return;
        const cl = res.headers.get('content-length');
        if (cl && Number.isFinite(Number(cl))) {
          totalBytes += Number(cl);
        } else {
          const buf = await res.clone().arrayBuffer();
          totalBytes += buf.byteLength;
        }
      } catch {
        // Ignore unreadable entry
      }
    })
  );

  return {
    type: 'CACHE_STATUS',
    version: IS_DEV_MODE ? 'dev' : CACHE_VERSION,
    cacheName: CACHE_NAME,
    cachedCount: keys.length,
    expectedCount: PRECACHE_ASSETS.length,
    totalBytes,
    isDevMode: IS_DEV_MODE,
  };
}

async function broadcastToClients(message) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  for (const client of clients) {
    client.postMessage(message);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cacheUrls(cache, PRECACHE_ASSETS, !IS_DEV_MODE);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
      const status = await computeCacheStatus();
      await broadcastToClients({ ...status, type: 'CACHE_READY' });
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  const port = event.ports && event.ports[0];

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'GET_CACHE_STATUS') {
    event.waitUntil(
      computeCacheStatus().then((status) => {
        if (port) port.postMessage(status);
        else if (event.source) event.source.postMessage(status);
      })
    );
    return;
  }

  if (data.type === 'WARM_CACHE') {
    const extraUrls = Array.isArray(data.urls) ? data.urls : [];
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        await cacheUrls(cache, [...PRECACHE_ASSETS, ...extraUrls], false);
        const status = await computeCacheStatus();
        if (port) port.postMessage({ ...status, type: 'CACHE_WARMED' });
        await broadcastToClients({ ...status, type: 'CACHE_STATUS' });
      })()
    );
    return;
  }

  if (data.type === 'REBUILD_CACHE') {
    const extraUrls = Array.isArray(data.urls) ? data.urls : [];
    event.waitUntil(
      (async () => {
        const stagingName = `${CACHE_NAME}-staging`;
        const staging = await caches.open(stagingName);
        await cacheUrls(staging, [...PRECACHE_ASSETS, ...extraUrls], true);
        const stagedKeys = await staging.keys();

        if (stagedKeys.length > 0) {
          const live = await caches.open(CACHE_NAME);
          const stagedUrlSet = new Set(stagedKeys.map((k) => k.url));
          await Promise.all(
            stagedKeys.map(async (req) => {
              const res = await staging.match(req);
              if (res) await live.put(req, res);
            })
          );
          const oldKeys = await live.keys();
          await Promise.all(
            oldKeys
              .filter((k) => !stagedUrlSet.has(k.url))
              .map((k) => live.delete(k))
          );
        }
        await caches.delete(stagingName);

        const status = await computeCacheStatus();
        if (port) port.postMessage({ ...status, type: 'CACHE_REBUILT' });
        await broadcastToClients({ ...status, type: 'CACHE_STATUS' });
      })()
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-HTTP schemes, cross-origin URLs, non-GET requests, and HMR endpoints
  if (!isCacheableRequest(request, url)) return;

  // Navigation requests: serve locally cached index.html first for instant offline boot,
  // while silently refreshing in the background when online (in production).
  // In dev mode, try network first and fall back to cached shell so edits appear cleanly.
  if (request.mode === 'navigate') {
    if (IS_DEV_MODE) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put('/index.html', copy);
              });
            }
            return response;
          })
          .catch(() =>
            caches
              .match('/index.html', { ignoreSearch: true })
              .then((cached) => cached || caches.match('/', { ignoreSearch: true }))
          )
      );
      return;
    }

    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached =
          (await cache.match('/index.html', { ignoreSearch: true })) ||
          (await cache.match('/', { ignoreSearch: true }));

        if (cached) {
          // Silently update cached shell in background when online
          event.waitUntil(
            fetch(new Request('/index.html', { cache: 'no-cache' }))
              .then((res) => {
                if (res && res.ok) return cache.put('/index.html', res.clone());
              })
              .catch(() => {})
          );
          return cached;
        }

        const fresh = await fetch(request);
        if (fresh && fresh.ok) {
          await cache.put('/index.html', fresh.clone());
        }
        return fresh;
      })()
    );
    return;
  }

  // Dev source modules: network-first with local cache fallback so offline reload still works
  if (isDevSourceRequest(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const fresh = await fetch(request);
          if (fresh && fresh.ok && fresh.type !== 'opaque') {
            cache.put(request, fresh.clone());
          }
          return fresh;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          throw new Error('Offline and resource not cached');
        }
      })()
    );
    return;
  }

  // Immutable hashed assets (/assets/*): pure Cache-First with zero unnecessary network traffic
  if (isImmutableAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh && fresh.ok && fresh.type !== 'opaque') {
          await cache.put(request, fresh.clone());
        }
        return fresh;
      })()
    );
    return;
  }

  // All other same-origin components (icons, manifest, unhashed CSS/JS/fonts/WASM):
  // Cache-First with silent background refresh for instant local loading
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) {
        event.waitUntil(
          fetch(request)
            .then((fresh) => {
              if (fresh && fresh.ok && fresh.type !== 'opaque') {
                return cache.put(request, fresh.clone());
              }
            })
            .catch(() => {})
        );
        return cached;
      }

      const fresh = await fetch(request);
      if (fresh && fresh.ok && fresh.type !== 'opaque') {
        await cache.put(request, fresh.clone());
      }
      return fresh;
    })()
  );
});
