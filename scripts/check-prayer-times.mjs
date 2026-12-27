// ===================================================
// بيقارن حساب المواقيت بجداول منشورة في الجرايد المصرية (نقلاً عن هيئة المساحة)
// التشغيل: node scripts/check-prayer-times.mjs
// المسموح: دقيقة واحدة فرق بحد أقصى.
// الأيام فيها رمضان والتوقيت الصيفي، و٦ مدن.
// ===================================================

import { CITIES, PRAYERS, dayTimes } from '../js/prayer-times.js';

// المصادر: dostor.org/5302734، gate.ahram.org.eg/News/5532343، elwatannews.com (7530036، 8256380، 8271749)
const TABLES = [
  ['القاهرة', '2026-02-18', '05:05 12:09 15:21 17:46 19:04'],
  ['القاهرة', '2026-02-22', '05:02 12:08 15:22 17:49 19:06'],
  ['القاهرة', '2026-02-27', '04:57 12:08 15:25 17:53 19:10'],
  ['القاهرة', '2026-02-19', '05:04 12:09 15:21 17:47 19:04'],
  ['الإسكندرية', '2026-02-19', '05:10 12:14 15:25 17:51 19:09'],
  ['أسوان', '2026-02-19', '04:56 12:02 15:19 17:46 19:00'],
  ['مرسى مطروح', '2026-02-19', '05:21 12:25 15:36 18:01 19:20'],
  ['الغردقة', '2026-02-19', '04:53 11:58 15:13 17:39 18:55'],
  ['شرم الشيخ', '2026-02-19', '04:52 11:57 15:11 17:37 18:53'],
  ['القاهرة', '2024-09-03', '05:03 12:54 16:28 19:15 20:35'],
  ['الإسكندرية', '2024-09-03', '05:06 13:00 16:34 19:21 20:42'],
  ['القاهرة', '2026-04-01', '04:17 11:59 15:30 18:14 19:32'],
  ['القاهرة', '2026-04-24', '- 12:53 16:29 19:28 20:51'],
  ['الإسكندرية', '2026-04-24', '- 12:58 16:35 19:35 -'],
];

const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
let worst = 0;
for (const [name, date, expected] of TABLES) {
  const settings = { city: CITIES.findIndex((c) => c[0] === name), geo: null, mode: {}, adj: {} };
  const times = dayTimes(settings, 0, new Date(`${date}T09:00:00Z`));
  const diffs = expected.split(' ').map((value, i) => {
    if (value === '-') return '-';
    const ours = times[PRAYERS[i][0]].toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
    const diff = minutes(ours) - minutes(value);
    worst = Math.max(worst, Math.abs(diff));
    return diff;
  });
  console.log(date, name, diffs.join(' '));
}
console.log(`أكبر فرق: ${worst} دقيقة`);
if (worst > 1) process.exit(1);
