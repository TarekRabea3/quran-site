// ===================================================
// تقسيم الختمة على الأيام
// - لو المدة بتقسم ٣٠ (زي ١٥ أو ٣٠ يوم): الورد أجزاء كاملة
//   (٣٠ يوم = جزء كل يوم بالظبط، ١٥ يوم = جزأين)
// - غير كده: الـ٦٠٤ صفحة بتتقسم بالتساوي على الأيام
// ===================================================

import { toArabicDigits, juzName } from './utils.js';

export const PRESET_DAYS = [15, 30, 60];
export const MAX_DAYS = 365;
const PAGES = 604;

// بيرجع قايمة: لكل يوم { day, title, start: {s,a}, href }
export function buildPlan(meta, days) {
  const plan = [];
  for (let i = 0; i < days; i++) {
    const day = i + 1;
    let title, start, query;

    if (30 % days === 0) {
      const per = 30 / days;
      const from = i * per + 1;
      const to = from + per - 1;
      title = per === 1 ? juzName(from) : `من ${juzName(from)} إلى ${juzName(to)}`;
      start = meta.juzs[from - 1];
      query = per === 1 ? `juz=${from}` : `juz=${from}-${to}`;
    } else {
      const from = Math.floor((i * PAGES) / days) + 1;
      const to = Math.floor(((i + 1) * PAGES) / days);
      title = from === to
        ? `صفحة ${toArabicDigits(from)}`
        : `من صفحة ${toArabicDigits(from)} إلى صفحة ${toArabicDigits(to)}`;
      start = meta.pages[from - 1];
      query = from === to ? `page=${from}` : `page=${from}-${to}`;
    }

    plan.push({
      day,
      title,
      start: { s: start.s, a: start.a },
      href: `surah.html?${query}&khatma=${day}`,
    });
  }
  return plan;
}

// «١٥ يوم» / «٣ أيام»
export function daysLabel(n) {
  const lastTwo = n % 100;
  return `${toArabicDigits(n)} ${lastTwo >= 3 && lastTwo <= 10 ? 'أيام' : 'يوم'}`;
}
