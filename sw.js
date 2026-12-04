// 오프라인 실행용 서비스 워커. 아이콘 등을 바꾸면 VERSION을 올린다.
const PREFIX = 'saju-app-';
const VERSION = PREFIX + 'v4';
const SHELL = [
  './', 'privacy.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];
// PDF 저장에 쓰는 라이브러리(버전 고정)
const LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
];

async function install() {
  const cache = await caches.open(VERSION);
  await cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
  // 라이브러리를 못 받아도 앱 설치는 계속한다. 이후 사용할 때 다시 저장된다.
  const results = await Promise.allSettled(LIBS.map((u) => cache.add(u)));
  results.filter((r) => r.status === 'rejected').forEach((r) => console.warn('PDF 라이브러리 미리 받기 실패', r.reason));
  await self.skipWaiting();
}

async function activate() {
  // github.io 주소는 다른 저장소와 저장 공간을 함께 쓰므로 이 앱의 옛 캐시만 지운다.
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== VERSION).map((k) => caches.delete(k)));
  await self.clients.claim();
}

async function networkFirst(event) {
  const request = event.request;
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(request, { cache: 'no-cache' });
    if (res.ok) event.waitUntil(cache.put(request, res.clone()));
    return res;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    if (request.mode === 'navigate') return (await cache.match('./')) || Response.error();
    return Response.error();
  }
}

async function cacheFirst(event) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (res.ok || res.type === 'opaque') event.waitUntil(cache.put(event.request, res.clone()));
  return res;
}

self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => e.waitUntil(activate()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (LIBS.includes(e.request.url)) { e.respondWith(cacheFirst(e)); return; }
  if (e.request.url.startsWith(self.registration.scope)) e.respondWith(networkFirst(e));
});
