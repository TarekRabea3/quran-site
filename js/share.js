// ===================================================
// مشاركة آية
// الرسالة: نص الآية (العثماني كما هو) + ﴿اسم السورة: رقم الآية﴾ + لينك الآية في الموقع
// بنستخدم Web Share API لو موجود (الموبايل)، ولو مش موجود بننسخ الرسالة.
// ===================================================

import { toArabicDigits } from './utils.js';

export function ayahLink(s, a) {
  return new URL(`surah.html?s=${s}#a${s}-${a}`, location.href).href;
}

export function shareMessage({ text, surahName, s, a }) {
  return `${text}\n﴿${surahName}: ${toArabicDigits(a)}﴾\n${ayahLink(s, a)}`;
}

// بيرجع 'shared' أو 'copied' أو 'cancelled' أو 'failed'
export async function shareAyah(ayah) {
  const message = shareMessage(ayah);

  if (navigator.share) {
    try {
      await navigator.share({ text: message });
      return 'shared';
    } catch (err) {
      if (err.name === 'AbortError') return 'cancelled'; // الزائر قفل نافذة المشاركة
      // أي خطأ تاني: نجرب النسخ
    }
  }
  return (await copyText(message)) ? 'copied' : 'failed';
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // متصفحات قديمة أو صفحة مش https
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0;inset:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* مفيش نسخ */ }
    area.remove();
    return ok;
  }
}
