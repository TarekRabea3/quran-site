// ===================================================
// تحميل بيانات القرآن (ملفات JSON اللي طلّعها scripts/build-data.mjs)
// كل ملف بيتحمل مرة واحدة بس في الصفحة، وبعدين بيتاخد من الذاكرة.
// ===================================================

const cache = new Map();

function loadJson(path) {
  if (!cache.has(path)) {
    const promise = fetch(path).then((res) => {
      if (!res.ok) throw new Error(`تعذّر تحميل ${path} (${res.status})`);
      return res.json();
    });
    // لو التحميل فشل، نشيله من الذاكرة عشان المحاولة الجاية تعيد الطلب
    promise.catch(() => cache.delete(path));
    cache.set(path, promise);
  }
  return cache.get(path);
}

const pad3 = (n) => String(n).padStart(3, '0');

// التحميل فشل عشان مفيش اتصال (أو النت ضعيف والسيرفر مش بيرد)، مش عشان الملف نفسه فيه مشكلة.
// fetch بيرمي TypeError لما الطلب ما يوصلش أصلاً.
export const isNetworkError = (err) => !navigator.onLine || err instanceof TypeError;

// مفيش نت = حاجة متوقعة (تحذير بس)، غير كده = خطأ حقيقي
export function logLoadError(err) {
  if (isNetworkError(err)) console.warn('مفيش اتصال:', err.message);
  else console.error(err);
}

// السور والأجزاء والصفحات
export const loadMeta = () => loadJson('data/meta.json');

// سورة واحدة بالنص العثماني
export const loadSurah = (n) => loadJson(`data/surah/${pad3(n)}.json`);

// فهرس البحث (كبير شوية، فبيتحمّل بس لما الزائر يبدأ يبحث)
export const loadSearchIndex = () => loadJson('data/search-index.json');

// التفسير الميسر لسورة واحدة
export const loadTafsir = (n) => loadJson(`data/tafsir/${pad3(n)}.json`);

// الأذكار (data/azkar.json — بتتراجع مع المشايخ)
export const loadAzkar = () => loadJson('data/azkar.json');
