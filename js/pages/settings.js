// ===================================================
// صفحة الإعدادات: حجم الخط، والوضع، والقارئ المفضل
// كل حاجة بتتحفظ على الجهاز (theme.js و storage.js)
// ===================================================

import '../layout.js';
import { loadSurah, logLoadError } from '../data.js';
import { getReciterId, setReciterId } from '../storage.js';
import { RECITERS, getReciterById } from '../reciters.js';
import { escapeHtml, toArabicDigits } from '../utils.js';
import { isApp } from '../native.js';
import { offlineSupported, offlineStatus, downloadAll } from '../offline.js';

const fontOptions = document.getElementById('font-options');
const themeOptions = document.getElementById('theme-options');
const reciterOptions = document.getElementById('reciter-options');

// بيعلّم الاختيار الحالي في مجموعة radio
function check(group, value) {
  group.querySelectorAll('input[type="radio"]').forEach((input) => {
    input.checked = input.value === String(value);
    input.closest('.option')?.classList.toggle('is-checked', input.checked); // شكل الاختيار
  });
}

// ---------- حجم الخط ----------
check(fontOptions, window.Theme.getFontSize());
fontOptions.addEventListener('change', (e) => window.Theme.setFontSize(e.target.value));
document.addEventListener('fontsizechange', () => check(fontOptions, window.Theme.getFontSize()));

// المثال: الآية التانية من الفاتحة، من ملف Tanzil كما هي
loadSurah(1)
  .then((surah) => { document.getElementById('font-preview-text').textContent = surah.ayat[1].text; })
  .catch(() => { document.querySelector('.font-preview').hidden = true; });

// ---------- الوضع ----------
check(themeOptions, window.Theme.get());
themeOptions.addEventListener('change', (e) => window.Theme.set(e.target.value)); // themechange بيحدّث الشكل
// لو اتغير من زرار الوضع الليلي اللي فوق
document.addEventListener('themechange', () => check(themeOptions, window.Theme.get()));

// ---------- القارئ المفضل ----------
reciterOptions.innerHTML = RECITERS.map((r) => `
  <label class="option option--row">
    <input type="radio" name="reciter" value="${r.id}">
    <span>${escapeHtml(r.name)}</span>
  </label>`).join('');
check(reciterOptions, getReciterById(getReciterId()).id);
reciterOptions.addEventListener('change', (e) => {
  setReciterId(e.target.value);
  check(reciterOptions, e.target.value);
});

// ---------- القراءة من غير نت ----------
const offlineSection = document.getElementById('offline-section');
const offlineBtn = document.getElementById('offline-btn');
const offlineBar = document.getElementById('offline-bar');
const offlineText = document.getElementById('offline-status');

function showOffline(saved, total) {
  offlineBar.style.width = `${Math.round((saved / total) * 100)}%`;
  const done = saved >= total;
  offlineText.textContent = done
    ? 'المصحف كله والتفسير والأذان متنزلين على جهازك.'
    : `متنزّل على جهازك: ${toArabicDigits(saved)} من ${toArabicDigits(total)} ملف`;
  offlineBtn.hidden = done;
}

// التطبيق كل ملفاته جواه، فمش محتاج تنزيل
if (!isApp && offlineSupported()) {
  offlineSection.hidden = false;
  offlineStatus().then(({ saved, total }) => showOffline(saved, total)).catch(() => {});

  offlineBtn.addEventListener('click', async () => {
    offlineBtn.disabled = true;
    offlineBtn.textContent = 'جاري التنزيل…';
    try {
      const { saved, total, failed } = await downloadAll(showOffline);
      showOffline(saved, total);
      if (failed) offlineText.textContent += ` — فيه ${toArabicDigits(failed)} ملف ما اتنزلش، اتأكد من النت وجرّب تاني.`;
    } catch (err) {
      logLoadError(err);
      offlineText.textContent = 'التنزيل ما كملش. اتأكد من النت وجرّب تاني.';
    }
    offlineBtn.disabled = false;
    offlineBtn.textContent = 'تنزيل المصحف والتفسير';
  });
}
