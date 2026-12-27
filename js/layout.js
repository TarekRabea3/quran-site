// ===================================================
// أجزاء مشتركة في كل الصفحات:
// - اسم الموقع واسم الوالد من config.js
// - زرار الوضع الليلي
// - زرار «المصحف» في الشريط اللي تحت بيفتح على آخر مكان
// كل صفحة بتستورد الملف ده.
// ===================================================

import { SITE_NAME, FATHER_NAME } from './config.js';
import { getLastRead } from './storage.js';
import { isApp, syncAdhan } from './native.js';
import { downloadInBackground } from './offline.js';

// أي عنصر عليه data-site-name أو data-father-name بياخد الاسم من config.js
document.querySelectorAll('[data-site-name]').forEach((el) => { el.textContent = SITE_NAME; });
document.querySelectorAll('[data-father-name]').forEach((el) => { el.textContent = FATHER_NAME; });

// عنوان التاب: «اسم الصفحة — اسم الموقع»
const pageTitle = document.documentElement.dataset.pageTitle;
document.title = pageTitle ? `${pageTitle} — ${SITE_NAME}` : SITE_NAME;

// زرار الوضع الليلي: الأيقونة بتتغير (قمر في الفاتح، شمس في الغامق)
const MOON = '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>';
const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';

function updateThemeButtons() {
  const dark = window.Theme.isDark();
  // لون شريط المتصفح/التطبيق على الموبايل
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#131D2F' : '#FBF7EE');
  // التطبيق: لون الساعة والبطارية فوق يمشي مع الوضع
  if (isApp) globalThis.Capacitor.Plugins.SystemBars?.setStyle({ style: dark ? 'DARK' : 'LIGHT' });
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-label', dark ? 'الوضع النهاري' : 'الوضع الليلي');
    const svg = btn.querySelector('svg');
    if (svg) svg.innerHTML = dark ? SUN : MOON;
  });
}

document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
  btn.addEventListener('click', () => window.Theme.toggle());
});
// الوضع ممكن يتغير من الزرار ده أو من صفحة الإعدادات
document.addEventListener('themechange', updateThemeButtons);

// لو الزائر سايبها «زي الجهاز» والجهاز اتغير
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateThemeButtons);
updateThemeButtons();

// زرار «المصحف» في الشريط اللي تحت: يفتح على آخر آية الزائر وقف عندها
const lastRead = getLastRead();
if (lastRead) {
  document.querySelectorAll('[data-mushaf-link]').forEach((a) => {
    a.href = `surah.html?s=${lastRead.s}#a${lastRead.s}-${lastRead.a}`;
  });
}

// ---------- التطبيق ----------
if (isApp) {
  document.documentElement.classList.add('is-app');
  syncAdhan(); // نجدد مواعيد الأذان كل ما التطبيق يتفتح
}

// ---------- التشغيل من غير نت (الموقع) ----------
// sw.js بيحفظ الموقع على الجهاز، وبعدها بننزّل المصحف والتفسير والأذان في الخلفية.
// التطبيق مش محتاج ده: كل الملفات جواه. وما بيشتغلش لو الصفحة مفتوحة كملف (file://)
if (!isApp && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then(() => downloadInBackground())
      .catch((err) => console.error('Service Worker:', err));
  });
}
