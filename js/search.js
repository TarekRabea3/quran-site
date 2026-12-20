// ===================================================
// البحث في الآيات وأسماء السور (الجزء 8 في CLAUDE.md)
//
// - بندوّر في النص المبسط (Simple Clean) بعد التطبيع.
// - النتيجة بتتعرض بالنص العثماني، والكلمة المطابقة متعلّمة.
// - النص العثماني ما بيتغيرش: بس بنحط الكلمة المطابقة جوه <mark>.
// ===================================================

import { normalizeArabic } from './normalize.js';
import { escapeHtml } from './utils.js';

// أي حرف عربي (عشان نفرق بين الكلمة وعلامة الوقف ۚ ۖ ۗ اللي بتيجي لوحدها)
const LETTER = /[\u0621-\u064A\u0671]/;

// ١٢٣ ← 123
const toLatinDigits = (s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

// ---------- تجهيز الكلمة اللي الزائر كتبها ----------
export function prepareQuery(raw) {
  return normalizeArabic(toLatinDigits(raw)).replace(/[^\u0621-\u064A0-9: ]/g, ' ').replace(/\s+/g, ' ').trim();
}

// ---------- البحث ----------
// index = محتوى search-index.json ، meta = محتوى meta.json
// بيرجع: { goto, surahs, ayat }
//   goto  : لو الزائر كتب رقم آية (2:255 أو «البقرة 255»)
//   surahs: السور اللي اسمها فيه الكلمة
//   ayat  : [{ s, a, text }] كل الآيات المطابقة بترتيب المصحف
export function search(index, meta, rawQuery) {
  const q = prepareQuery(rawQuery);
  const result = { query: q, goto: null, surahs: [], ayat: [] };
  if (!q) return result;

  const names = meta.surahs.map((s) => normalizeArabic(s.name));
  const validAyah = (s, a) => s >= 1 && s <= 114 && a >= 1 && a <= meta.surahs[s - 1].ayas;

  // رقم سورة:آية ← 2:255
  let m = q.match(/^(\d{1,3})\s*:\s*(\d{1,3})$/);
  if (m && validAyah(+m[1], +m[2])) result.goto = { s: +m[1], a: +m[2] };

  // اسم سورة + رقم آية ← «البقرة 255» أو «سورة البقرة 255»
  m = q.match(/^(?:سوره )?(.+?) (\d{1,3})$/);
  if (m) {
    const s = names.indexOf(m[1]) + 1;
    if (s && validAyah(s, +m[2])) result.goto = { s, a: +m[2] };
  }

  const textQuery = q.replace(/[0-9:]/g, ' ').replace(/\s+/g, ' ').trim();
  if (textQuery.length < 2) return result;

  // أسماء السور («سورة» في الأول بنتجاهلها)
  const nameQuery = textQuery.replace(/^سوره /, '');
  names.forEach((name, i) => {
    if (name.includes(nameQuery)) result.surahs.push(meta.surahs[i]);
  });

  // الآيات
  for (const item of index.ayat) {
    if (item.text.includes(textQuery)) result.ayat.push(item);
  }
  result.textQuery = textQuery;
  return result;
}

// ---------- تمييز الكلمة في النص العثماني ----------
// cleanText: النص المبسط بعد التطبيع (من search-index)
// بيرجع HTML: النص العثماني كما هو، والكلمات المطابقة جوه <mark>
export function highlightUthmani(uthmaniText, cleanText, query) {
  const tokens = uthmaniText.split(' ');
  // مكان كل كلمة حقيقية (من غير علامات الوقف) في tokens
  const wordPositions = [];
  tokens.forEach((t, i) => { if (LETTER.test(t)) wordPositions.push(i); });

  const cleanWords = cleanText.split(' ');
  const marked = new Set();

  if (cleanWords.length === wordPositions.length) {
    // الحالة الأشهر (94%): نفس عدد الكلمات ← نعلّم نفس ترتيب الكلمة
    for (const w of matchedWordIndexes(cleanText, query)) marked.add(wordPositions[w]);
  } else {
    // عدد الكلمات مختلف (زي «يا أيها» = «يَـٰٓأَيُّهَا»): نقارن كل كلمة عثمانية بعد التطبيع
    // الجزء القصير (حرفين) لازم يساوي الكلمة كلها، عشان «يا» ما تعلّمش «إِيَّاهُ»
    const parts = query.split(' ').filter((p) => p.length >= 2);
    const matches = (word, p) => (p.length < 3 ? word === p : word.includes(p));
    wordPositions.forEach((i) => {
      const plain = normalizeArabic(tokens[i]);
      const skel = uthmaniSkeleton(tokens[i]);
      if (parts.some((p) => matches(plain, p) || matches(skel, p))) marked.add(i);
    });
  }

  return tokens.map((t, i) => (marked.has(i) ? `<mark>${escapeHtml(t)}</mark>` : escapeHtml(t))).join(' ');
}

// شكل تقريبي للكلمة العثمانية بالإملاء العادي — للمقارنة بس، مش للعرض:
// «ٱلصَّلَوٰةِ» ← الصلاه ، «إِبْرَٰهِـۧمَ» ← ابراهيم
function uthmaniSkeleton(word) {
  return normalizeArabic(
    word
      .replace(/[\u064B-\u065F]/g, '')      // الحركات الأول، عشان الحروف تيجي جنب بعض
      .replace(/\u0648\u0670/g, '\u0627')   // وٰ ← ا
      .replace(/[\u06E6\u06E7]/g, '\u064A') // ياء صغيرة ← ي
      .replace(/\u06E5/g, '\u0648')         // واو صغيرة ← و
      .replace(/\u0670/g, '\u0627'),        // ألف صغيرة ← ا
  );
}

// أرقام الكلمات (في النص المبسط) اللي فيها جزء من الكلمة المطابقة
function matchedWordIndexes(text, query) {
  // بداية كل كلمة في النص
  const starts = [];
  let pos = 0;
  for (const w of text.split(' ')) { starts.push(pos); pos += w.length + 1; }
  const wordAt = (charIndex) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= charIndex) lo = mid; else hi = mid - 1; }
    return lo;
  };

  const found = new Set();
  let from = 0;
  for (;;) {
    const at = text.indexOf(query, from);
    if (at < 0) break;
    const first = wordAt(at);
    const last = wordAt(at + query.length - 1);
    for (let w = first; w <= last; w++) found.add(w);
    from = at + 1;
  }
  return found;
}
