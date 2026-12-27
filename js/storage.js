// ===================================================
// الحفظ على جهاز الزائر (localStorage) — من غير حسابات
// كل المفاتيح في مكان واحد هنا.
// ===================================================

const KEYS = {
  lastRead: 'lastRead',   // { s, a } آخر سورة وآية
  viewMode: 'viewMode',   // "reading" | "tadabbur"
  reciter: 'reciter',     // id القارئ (من js/reciters.js)
  bookmarks: 'bookmarks', // [{ s, a, t }] الآيات المحفوظة (t = وقت الحفظ)
  khatma: 'khatma',       // { days, done } خطة الختمة
  azkar: 'azkar',         // { date, counts: { "morning:z1": 2 } } عدّاد الأذكار للنهارده
  prayer: 'rabie-prayer', // { city, geo, mode, adj, on } مواقيت الصلاة
};

function getJSON(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function setJSON(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* التخزين مقفول أو مليان: نكمل من غير حفظ */
  }
}

const isInt = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

// ---------- «كمّل من حيث وقفت» ----------
export function getLastRead() {
  const v = getJSON(KEYS.lastRead);
  return v && isInt(v.s, 1, 114) && isInt(v.a, 1, 286) ? v : null;
}
export function setLastRead(s, a) {
  setJSON(KEYS.lastRead, { s, a });
}

// ---------- وضع العرض في صفحة السورة (القراءة هو الأساسي) ----------
export function getViewMode() {
  return getJSON(KEYS.viewMode) === 'tadabbur' ? 'tadabbur' : 'reading';
}
export function setViewMode(mode) {
  setJSON(KEYS.viewMode, mode === 'tadabbur' ? 'tadabbur' : 'reading');
}

// ---------- القارئ المفضل (null = الافتراضي) ----------
export function getReciterId() {
  return getJSON(KEYS.reciter);
}
export function setReciterId(id) {
  setJSON(KEYS.reciter, id);
}

// ---------- المحفوظات ----------
// الأحدث الأول
export function getBookmarks() {
  const list = getJSON(KEYS.bookmarks, []);
  return Array.isArray(list) ? list.filter((b) => b && isInt(b.s, 1, 114) && isInt(b.a, 1, 286)) : [];
}
export function isBookmarked(s, a) {
  return getBookmarks().some((b) => b.s === s && b.a === a);
}
// بيرجع true لو الآية اتحفظت، false لو اتشالت
export function toggleBookmark(s, a) {
  const list = getBookmarks();
  const i = list.findIndex((b) => b.s === s && b.a === a);
  if (i >= 0) list.splice(i, 1);
  else list.unshift({ s, a, t: Date.now() });
  setJSON(KEYS.bookmarks, list);
  return i < 0;
}
export function removeBookmark(s, a) {
  setJSON(KEYS.bookmarks, getBookmarks().filter((b) => !(b.s === s && b.a === a)));
}

// ---------- خطة الختمة ----------
// days = عدد أيام الختمة، done = عدد الأيام اللي خلصت (الورد الجاي = done + 1)
export function getKhatma() {
  const k = getJSON(KEYS.khatma);
  return k && isInt(k.days, 1, 365) && isInt(k.done, 0, k.days) ? k : null;
}
export function setKhatma(k) {
  setJSON(KEYS.khatma, k);
}

// ---------- عدّاد الأذكار ----------
// العداد بيرجع من الأول كل يوم (بتاريخ جهاز الزائر)
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
export function getAzkarCounts() {
  const v = getJSON(KEYS.azkar);
  return v && v.date === todayKey() && v.counts ? v.counts : {};
}
export function setAzkarCount(key, count) {
  const counts = getAzkarCounts();
  counts[key] = count;
  setJSON(KEYS.azkar, { date: todayKey(), counts });
}
export function resetAzkar(prefix) {
  const counts = getAzkarCounts();
  for (const k of Object.keys(counts)) if (k.startsWith(prefix)) delete counts[k];
  setJSON(KEYS.azkar, { date: todayKey(), counts });
}

// ---------- مواقيت الصلاة ----------
// city = رقم المدينة في js/prayer-times.js، geo = [lat, lng] لو الزائر استخدم موقعه (بيفضل على الجهاز)
// mode = { fajr: 'full' | 'short' | 'off' }، adj = { fajr: دقايق }، on = الأذان متفعّل في التطبيق
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
export function getPrayerSettings() {
  const v = getJSON(KEYS.prayer);
  const s = isObject(v) ? v : {};
  return {
    city: isInt(s.city, 0, 26) ? s.city : 0,
    geo: Array.isArray(s.geo) && s.geo.length === 2 && s.geo.every(Number.isFinite) ? s.geo : null,
    mode: isObject(s.mode) ? s.mode : {},
    adj: isObject(s.adj) ? s.adj : {},
    on: s.on === true,
  };
}
export function setPrayerSettings(s) {
  setJSON(KEYS.prayer, s);
}
