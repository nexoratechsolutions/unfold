/* One worker does two jobs, because only one can own a scope:
     1. add COOP/COEP/CORP to same-origin responses, so the page is
        crossOriginIsolated and SharedArrayBuffer exists (WASM threads);
     2. cache the app shell so the demo works offline.
   Static hosts like GitHub Pages cannot set headers, so this is the only way
   to keep multi-threaded inference there.

   What is precached is the whole app shell: HTML, CSS, the JavaScript module
   graph, the small vendored TTS/OCR runtimes and the demo samples. Installing
   the worker happens after first paint, so this never blocks the page. Model
   weights stay out of the shell and are cached once in their own buckets
   (`unfold-models` for OCR, `unfold-tts` for voices), which activation never
   removes. Pinned CDN scripts are cached once in `unfold-cdn`. */

const SHELL = 'unfold-v29';
const SHELL_ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/highlight.js',
  './js/doclang.js',
  './js/engines.js',
  './js/worker.js',
  './js/liteparse-worker.js',
  './js/ocr-urdu-worker.js',
  './js/speak.js',
  './js/tts-urdu.js',
  './js/tts-worker.js',
  './js/sanotts-worker.js',
  './js/model-cache.js',
  './js/tts/en-normalize.js',
  './tts/sanotts/heartnano_dsp.js',
  './tts/sanotts/snt_g2p.js',
  './tts/sanotts/snt_g2p.wasm',
  './tts/sanotts/snt_g2p.data',
  './tts/sanotts/snt_voice.js',
  './tts/sanotts/snt_voice.wasm',
  './tts/sanotts/snt_nano_heart.js',
  './tts/sanotts/snt_nano_heart.wasm',
  './tts/sanotts/snt_nano_heartnano.js',
  './tts/sanotts/snt_nano_heartnano.wasm',
  './tts/sanotts/trellis_frontend.js',
  './tts/espeak-ur.js',
  './tts/espeak-ur.wasm',
  './tts/nano.js',
  './tts/nano.wasm',
  './tts/phones.json',
  './js/studio.js',
  './js/workspace.js',
  './js/library.js',
  './js/assistant.js',
  './js/langid.js',
  './js/tts/catalog.js',
  './js/tts/store.js',
  './js/tts/models.js',
  './js/tts/engine.js',
  './js/tts/custom.js',
  './js/tts/bench.js',
  './js/tts/perf.js',
  './manifest.webmanifest',
  './models.html',
  './offline.html',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/maskable-512.png',
  './assets/apple-touch-icon.png',
  './samples/index.json',
  './samples/report.doclang',
  './samples/report.html',
  './samples/report.png',
  './samples/page1.png',
  './samples/urdu.png',
  './samples/thumbs/report.jpg',
  './samples/thumbs/page1.jpg',
  './samples/thumbs/urdu.jpg',
];

/* Buckets this worker must never delete: transformers.js keeps its own, the
   OCR worker keeps model weights in `unfold-models`, the voice studio keeps
   downloaded voices in `unfold-tts`, and pinned CDN code lives in `unfold-cdn`.
   Only a new deploy (a new service worker whose activation calls the cleanup
   below) removes the previous shell bucket. */
const KEEP = new Set([SHELL, 'transformers-cache', 'unfold-models', 'unfold-tts', 'unfold-cdn']);

/* Pinned CDN code and language data (never model weights: those stay in
   `unfold-models` so they are stored once). Cache API works for cross-origin
   GET responses too, so the same bytes are available offline after one load. */
const CDN_CACHE = 'unfold-cdn';
const CDN_HOST = /^(?:cdn\.jsdelivr\.net|tessdata\.projectnaptha\.com)$/i;
const CDN_FILE = /\.(?:m?js|bcmap|gz)$/i;

async function cdnCacheFirst(req) {
  let cache = null;
  try {
    cache = await caches.open(CDN_CACHE);
    const hit = await cache.match(req.url);
    if (hit) return hit;
  } catch { /* private mode */ }
  try {
    const res = await fetch(req);
    if (cache && res && res.ok && res.status === 200) {
      const copy = res.clone();
      cache.put(req.url, copy).catch(() => {});
    }
    return res;
  } catch {
    if (cache) {
      try {
        const hit = await cache.match(req.url);
        if (hit) return hit;
      } catch {}
    }
    return Response.error();
  }
}

const isolated = (res) => {
  // opaque and redirected responses cannot be re-wrapped with new headers
  if (!res || res.status === 0 || res.type === 'opaque' || res.redirected) return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELL)
      // Add one by one: one missing asset must not drop the whole shell. A
      // reload request makes a new deploy fetch fresh files, not HTTP cache.
      .then((c) => Promise.allSettled(
        SHELL_ASSETS.map((u) => c.add(new Request(u, { cache: 'reload' }))),
      ))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

/* The page asks for an immediate update when it shows the "newer Unfold"
   notice. Old tabs are not killed: nothing is claimed here, the reload is the
   user's click. */
self.addEventListener('message', (e) => {
  if (e.data?.type === 'skip-waiting') self.skipWaiting();
  if (e.data?.type === 'version') e.source?.postMessage({ type: 'version', shell: SHELL, files: SHELL_ASSETS.length });
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);

  if (req.method !== 'GET') return;
  // Cross-origin: model weights and voices are left alone (their own caches,
  // with resume support, keep them once). Small pinned CDN code and Tesseract
  // language data are cached here so a second load works offline.
  if (url.origin !== location.origin) {
    if (CDN_HOST.test(url.hostname) && CDN_FILE.test(url.pathname) && !req.headers.has('range')) {
      e.respondWith(cdnCacheFirst(req));
    }
    return;
  }
  // a cache-only request cannot be satisfied by a network-first path
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  // Range requests (resumable voice downloads) must reach the server.
  if (req.headers.has('range')) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            // Key by the real path: caching /models.html under ./index.html
            // used to make every later navigation serve the wrong page.
            caches.open(SHELL).then((c) => c.put(req, copy)).catch(() => {});
          }
          return isolated(res);
        })
        .catch(async () => {
          const hit = await caches.match(req);
          if (hit) return isolated(hit);
          return (await caches.match('./index.html')) || (await caches.match('./offline.html')) || Response.error();
        }),
    );
    return;
  }

  // Code is network-first: a deploy lands on the next load, not the one after.
  // Weights and samples are cache-first: they never change under a URL, and a
  // phone on one bar should not re-download a 9 MB voice to say it is current.
  const code = /\.(?:js|mjs|css|html|webmanifest)$/.test(url.pathname) || url.pathname === '/';
  const store = (res) => {
    if (res.ok && res.type === 'basic') {
      caches.open(SHELL).then((c) => c.put(req, res.clone())).catch(() => {});
    }
    return res;
  };

  if (code) {
    e.respondWith(
      fetch(req)
        .then((res) => isolated(store(res)))
        .catch(() => caches.match(req).then((hit) => hit ? isolated(hit) : Response.error())),
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return url.pathname.endsWith('.png') ? hit : isolated(hit);
      return fetch(req)
        .then((res) => {
          const stored = store(res);
          return url.pathname.endsWith('.png') ? stored : isolated(stored);
        })
        .catch(() => Response.error());
    }),
  );
});
