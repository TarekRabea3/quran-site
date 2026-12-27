// ===================================================
// تطبيق الأندرويد (Capacitor)
// على الموقع العادي isApp = false وكل اللي هنا ما بيعملش حاجة.
// كود الأذان نفسه: android/app/src/main/java/com/rabiequran/app/
// ===================================================

import { getPrayerSettings } from './storage.js';

const cap = globalThis.Capacitor;
export const isApp = Boolean(cap?.isNativePlatform?.());
export const Adhan = isApp ? cap.Plugins.Adhan : null;
export const Share = isApp ? cap.Plugins.Share : null;

const DAYS_AHEAD = 60;

// بنبعت مواعيد ٦٠ يوم للأندرويد، وهو بيشغّل الأذان حتى لو التطبيق مقفول.
// بتتنادى لما التطبيق يتفتح، ولما المدينة أو أي إعداد يتغير.
export async function syncAdhan() {
  if (!isApp) return;
  const settings = getPrayerSettings();
  try {
    if (!settings.on) { await Adhan.cancelAll(); return; }
    const { upcomingAlarms } = await import('./prayer-times.js');
    await Adhan.schedule({ alarms: upcomingAlarms(settings, DAYS_AHEAD) });
  } catch (err) {
    console.error('جدولة الأذان:', err);
  }
}
