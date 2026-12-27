// ===================================================
// تنزيل المصحف والتفسير على الجهاز للقراءة من غير نت
// بيستخدم نفس المخزن اللي sw.js بيقرا منه (DATA_CACHE)
// ===================================================

// نفس الأسماء في sw.js
const DATA_CACHE = 'quran-data-v1';
const SOUND_CACHE = 'sounds-v2';

const pad3 = (n) => String(n).padStart(3, '0');

// كل ملفات البيانات: فهرس السور، والبحث، والأذكار، و١١٤ سورة، و١١٤ تفسير، وملفين الأذان
function allFiles() {
  const files = ['data/meta.json', 'data/search-index.json', 'data/azkar.json', 'sounds/adhan.mp3', 'sounds/fajr.mp3'];
  for (let n = 1; n <= 114; n++) files.push(`data/surah/${pad3(n)}.json`, `data/tafsir/${pad3(n)}.json`);
  return files.map((p) => new URL(p, location.href).href);
}
const cacheNameOf = (url) => (url.includes('/sounds/') ? SOUND_CACHE : DATA_CACHE);

async function savedUrls() {
  const caches_ = await Promise.all([DATA_CACHE, SOUND_CACHE].map((name) => caches.open(name)));
  const keys = await Promise.all(caches_.map((c) => c.keys()));
  return new Set(keys.flat().map((r) => r.url));
}

// المتصفح بيدعم الحفظ على الجهاز؟
export const offlineSupported = () => 'serviceWorker' in navigator && 'caches' in window;

// عدد الملفات المتنزلة من الكل
export async function offlineStatus() {
  const files = allFiles();
  const saved = await savedUrls();
  return { saved: files.filter((f) => saved.has(f)).length, total: files.length };
}

// تنزيل هادي في الخلفية أول ما الزائر يفتح الموقع، مرة واحدة في الجلسة.
// لو مفعّل «توفير البيانات» بنسيبه ينزّل بنفسه من الإعدادات.
export async function downloadInBackground() {
  if (!offlineSupported() || !navigator.onLine || navigator.connection?.saveData) return;
  if (/(^|-)2g$/.test(navigator.connection?.effectiveType || '')) return;
  try {
    if (sessionStorage.getItem('offline-started') === SOUND_CACHE) return; // ملفات أذان جديدة تنزل على طول
    sessionStorage.setItem('offline-started', SOUND_CACHE);
  } catch { /* التخزين مقفول */ }
  try {
    await navigator.serviceWorker.ready;
    await downloadAll(() => {}, 2);
    navigator.storage?.persist?.(); // نطلب من المتصفح ما يمسحش الملفات لوحده
  } catch { /* هيكمّل المرة الجاية */ }
}

// تنزيل اللي ناقص بس، كام ملف في نفس الوقت (parallel)
// onProgress(saved, total) بيتنادى بعد كل ملف
export async function downloadAll(onProgress = () => {}, parallel = 4) {
  const files = allFiles();
  const have = await savedUrls();
  const missing = files.filter((f) => !have.has(f));
  let saved = files.length - missing.length;
  onProgress(saved, files.length);

  let failed = 0;
  const queue = [...missing];
  async function worker() {
    while (queue.length) {
      const url = queue.shift();
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) throw new Error(res.status);
        const cache = await caches.open(cacheNameOf(url));
        await cache.put(url, res);
        saved++;
      } catch {
        failed++;
      }
      onProgress(saved, files.length);
    }
  }
  await Promise.all(Array.from({ length: parallel }, worker));
  return { saved, total: files.length, failed };
}
