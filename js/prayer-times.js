// ===================================================
// حساب مواقيت الصلاة على الجهاز (من غير نت)
// مكتبة adhan + طريقة الهيئة المصرية العامة للمساحة.
// التقريب متظبط على جداول منشورة: ما يتغيرش من غير ما تشغّل
//   node scripts/check-prayer-times.mjs
// ===================================================

import './vendor/adhan.min.js'; // بيعرّف globalThis.adhan

const { adhan } = globalThis;

export const CITIES = [['القاهرة', 30.0444, 31.2357], ['الجيزة', 30.0131, 31.2089], ['الإسكندرية', 31.2001, 29.9187], ['بورسعيد', 31.2653, 32.3019], ['الإسماعيلية', 30.5965, 32.2715], ['السويس', 29.9668, 32.5498], ['دمياط', 31.4165, 31.8133], ['المنصورة', 31.0409, 31.3785], ['الزقازيق', 30.5877, 31.502], ['طنطا', 30.7865, 31.0004], ['شبين الكوم', 30.5526, 31.009], ['بنها', 30.466, 31.1848], ['كفر الشيخ', 31.1107, 30.9388], ['دمنهور', 31.0341, 30.4682], ['الفيوم', 29.3084, 30.8428], ['بني سويف', 29.0661, 31.0994], ['المنيا', 28.1099, 30.7503], ['أسيوط', 27.1809, 31.1837], ['سوهاج', 26.5591, 31.6957], ['قنا', 26.1551, 32.716], ['الأقصر', 25.6872, 32.6396], ['أسوان', 24.0889, 32.8998], ['الغردقة', 27.2579, 33.8116], ['شرم الشيخ', 27.9158, 34.33], ['العريش', 31.1316, 33.7984], ['مرسى مطروح', 31.3543, 27.2373], ['الخارجة', 25.4514, 30.5464]];

export const PRAYERS = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];

// المدن المصرية بتوقيت القاهرة، و«موقعي» بتوقيت الجهاز
export const timeZone = (settings) => (settings.geo ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'Africa/Cairo');

// مواعيد يوم معيّن (offset = 0 النهارده، 1 بكرة) حسب توقيت المدينة
export function dayTimes(settings, offset = 0, now = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: timeZone(settings) }).format(now).split('-').map(Number);
  const [lat, lng] = settings.geo || CITIES[settings.city].slice(1);
  const params = adhan.CalculationMethod.Egyptian();
  params.rounding = 'none';
  params.methodAdjustments.dhuhr = 0;
  Object.assign(params.adjustments, settings.adj);
  const t = new adhan.PrayerTimes(new adhan.Coordinates(lat, lng), new Date(y, m - 1, d + offset), params);
  const times = {};
  for (const k of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']) {
    times[k] = new Date(Math.floor((+t[k] + 20000) / 60000) * 60000);
  }
  return times;
}

export function nextPrayer(settings, now = new Date()) {
  for (const offset of [0, 1]) {
    const t = dayTimes(settings, offset, now);
    for (const [key, name] of PRAYERS) if (t[key] > now) return { key, name, at: t[key] };
  }
  return null;
}

// "full" أذان كامل | "short" تنبيه قصير | "off" صامت
export const alertMode = (settings, key) => settings.mode[key] || 'full';

// كل المنبهات للأيام الجاية (بيستخدمها تطبيق الأندرويد)
export function upcomingAlarms(settings, days, now = new Date()) {
  const list = [];
  for (let i = 0; i < days; i++) {
    const t = dayTimes(settings, i, now);
    for (const [key, name] of PRAYERS) {
      const mode = alertMode(settings, key);
      if (mode !== 'off' && t[key] > now) list.push({ at: +t[key], key, name, mode });
    }
  }
  return list;
}
