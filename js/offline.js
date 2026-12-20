// ===================================================
// تنزيل المصحف والتفسير على الجهاز للقراءة من غير نت
// بيستخدم نفس المخزن اللي sw.js بيقرا منه (DATA_CACHE)
// ===================================================

const DATA_CACHE = 'quran-data-v1'; // نفس الاسم في sw.js

const pad3 = (n) => String(n).padStart(3, '0');

// كل ملفات البيانات: فهرس السور، والبحث، و١١٤ سورة، و١١٤ تفسير
function allDataFiles() {
  const files = ['data/meta.json', 'data/search-index.json'];
  for (let n = 1; n <= 114; n++) files.push(`data/surah/${pad3(n)}.json`, `data/tafsir/${pad3(n)}.json`);
  return files.map((p) => new URL(p, location.href).href);
}

// المتصفح بيدعم الحفظ على الجهاز؟
export const offlineSupported = () => 'serviceWorker' in navigator && 'caches' in window;

// عدد الملفات المتنزلة من الكل
export async function offlineStatus() {
  const files = allDataFiles();
  const cache = await caches.open(DATA_CACHE);
  const keys = new Set((await cache.keys()).map((r) => r.url));
  return { saved: files.filter((f) => keys.has(f)).length, total: files.length };
}

// تنزيل اللي ناقص بس، ٤ ملفات في نفس الوقت
// onProgress(saved, total) بيتنادى بعد كل ملف
export async function downloadAll(onProgress = () => {}) {
  const files = allDataFiles();
  const cache = await caches.open(DATA_CACHE);
  const have = new Set((await cache.keys()).map((r) => r.url));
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
        await cache.put(url, res);
        saved++;
      } catch {
        failed++;
      }
      onProgress(saved, files.length);
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { saved, total: files.length, failed };
}
