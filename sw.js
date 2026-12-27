// ===================================================
// Service Worker — عشان الموقع يفتح من غير نت
//
// تلات مخازن (caches):
//   shell : صفحات الموقع والـ CSS والـ JS والأيقونات
//           ← بتتحمّل أول مرة، وبعد كده بتفتح من الجهاز فوراً
//             وبتتحدّث في الخلفية (stale-while-revalidate)
//   data  : ملفات القرآن والتفسير والبحث (JSON)
//           ← أي سورة بتفتحها بتتحفظ لوحدها، ومن الإعدادات تقدر تنزّل المصحف كله.
//             نص القرآن ما بيتغيرش، فبنقرا من الجهاز الأول (cache-first)
//   sounds: الأذان وأذان الفجر (بيتنزلوا في الخلفية من js/offline.js)
//
// الصوت (EveryAyah) مش بيعدّي على هنا خالص: بيتشغل من النت مباشرة.
//
// لو غيّرت قايمة SHELL_FILES أو اتغيرت ملفات JSON (build-data من جديد)،
// زوّد رقم النسخة اللي تحت عشان الأجهزة تاخد النسخة الجديدة.
// ===================================================

const VERSION = 'v5'; // v5: صوت أذان جديد
const SHELL_CACHE = `shell-${VERSION}`;
const DATA_CACHE = 'quran-data-v1'; // نفس الاسم في js/offline.js
const SOUND_CACHE = 'sounds-v2'; // نفس الاسم في js/offline.js. زوّد الرقم لو ملف أذان اتغير
const KEEP = [SHELL_CACHE, DATA_CACHE, SOUND_CACHE];

// كل ملفات الواجهة (مسارات نسبية لمكان sw.js)
const SHELL_FILES = [
  './',
  'index.html',
  'surah.html',
  'prayer.html',
  'settings.html',
  'about.html',
  'khatma.html',
  'azkar.html',
  'bookmarks.html',
  'manifest.webmanifest',
  'css/style.css',
  'fonts/fonts.css',
  'fonts/amiri-arabic-400-normal.woff2',
  'fonts/amiri-arabic-700-normal.woff2',
  'fonts/amiri-latin-400-normal.woff2',
  'fonts/amiri-latin-700-normal.woff2',
  'fonts/amiri-quran-arabic-400-normal.woff2',
  'fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2',
  'fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2',
  'fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2',
  'fonts/ibm-plex-sans-arabic-latin-400-normal.woff2',
  'fonts/ibm-plex-sans-arabic-latin-500-normal.woff2',
  'fonts/ibm-plex-sans-arabic-latin-600-normal.woff2',
  'logo/logo.svg',
  'logo/logo-light.svg',
  'js/vendor/adhan.min.js',
  'js/native.js',
  'js/prayer-times.js',
  'js/theme.js',
  'js/config.js',
  'js/layout.js',
  'js/data.js',
  'js/storage.js',
  'js/utils.js',
  'js/normalize.js',
  'js/search.js',
  'js/audio.js',
  'js/reciters.js',
  'js/offline.js',
  'js/toast.js',
  'js/share.js',
  'js/khatma.js',
  'js/pages/home.js',
  'js/pages/surah.js',
  'js/pages/settings.js',
  'js/pages/about.js',
  'js/pages/khatma.js',
  'js/pages/prayer.js',
  'js/pages/azkar.js',
  'js/pages/bookmarks.js',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
];

const scopeUrl = (path) => new URL(path, self.registration.scope).href;

// ---------- التثبيت: نحمّل الواجهة + فهرس السور + الأذكار ----------
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    await shell.addAll(SHELL_FILES.map((p) => new Request(scopeUrl(p), { cache: 'reload' })));
    const data = await caches.open(DATA_CACHE);
    await data.addAll(['data/meta.json', 'data/azkar.json'].map((p) => new Request(scopeUrl(p), { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

// ---------- التفعيل: نمسح المخازن القديمة ----------
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => !KEEP.includes(n)).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// ---------- الطلبات ----------
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // أي موقع تاني (زي EveryAyah): من غير تدخل
  if (url.origin !== self.location.origin) return;

  // الأذان
  if (url.pathname.includes('/sounds/')) {
    event.respondWith(cacheFirst(SOUND_CACHE, req));
    return;
  }

  // بيانات القرآن
  if (url.pathname.includes('/data/')) {
    // meta و azkar ممكن يتعدلوا (تعديل في الأذكار مثلاً): من الجهاز ونحدّث في الخلفية
    if (/\/(meta|azkar)\.json$/.test(url.pathname)) event.respondWith(staleWhileRevalidate(event, DATA_CACHE, req));
    else event.respondWith(cacheFirst(DATA_CACHE, req));
    return;
  }

  // الصفحات: surah.html?s=2 و surah.html?page=5 نفس الملف، فبنخزّن من غير ?
  if (req.mode === 'navigate') {
    const key = new Request(url.origin + url.pathname);
    event.respondWith(staleWhileRevalidate(event, SHELL_CACHE, req, key, scopeUrl('index.html')));
    return;
  }

  // CSS و JS والأيقونات
  event.respondWith(staleWhileRevalidate(event, SHELL_CACHE, req));
});

// نحفظ الرد بس لو سليم
const cacheable = (res) => res && res.ok && (res.type === 'basic' || res.type === 'cors');

// من الجهاز الأول، ولو مش موجود من النت ونحفظه
async function cacheFirst(cacheName, req) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (cacheable(res) && res.status === 200) cache.put(req, res.clone());
  return res;
}

// من الجهاز فوراً، ونحدّث النسخة المحفوظة من النت في الخلفية
async function staleWhileRevalidate(event, cacheName, req, key = req, offlineFallback = null) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(key);
  const network = fetch(req)
    .then((res) => {
      if (cacheable(res)) cache.put(key, res.clone());
      return res;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  if (res) return res;
  // مفيش نت ومفيش نسخة: نفتح الرئيسية لو دي صفحة
  if (offlineFallback) {
    const fallback = await cache.match(offlineFallback);
    if (fallback) return fallback;
  }
  return Response.error();
}
