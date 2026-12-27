package com.rabiequran.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import android.util.Log;

/**
 * بيصحى في حالتين:
 * - ميعاد صلاة: يشغّل الأذان ويجدد المواعيد اللي بعده.
 * - الموبايل اشتغل من جديد، أو الوقت أو إذن المنبه اتغير، أو التطبيق اتحدّث: يعيد الجدولة.
 */
public class AdhanReceiver extends BroadcastReceiver {

    static final String ACTION_FIRE = "com.rabiequran.app.ADHAN";
    private static final long TOO_LATE = 10 * 60 * 1000;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (ACTION_FIRE.equals(intent.getAction())) fire(context, intent);
        AdhanScheduler.arm(context);
    }

    private void fire(Context context, Intent intent) {
        // ميعاد فات من زمان (الساعة اتغيرت مثلاً): ما نأذنش في غير وقته
        if (System.currentTimeMillis() - intent.getLongExtra("at", 0) > TOO_LATE) return;

        String key = intent.getStringExtra("key");
        String name = intent.getStringExtra("name");
        if (!AdhanNotifications.enabled(context)) return; // من غير إشعار مفيش زرار إيقاف

        if ("short".equals(intent.getStringExtra("mode")) || AdhanNotifications.soundFor(context, key) == 0) {
            AdhanNotifications.showShort(context, name);
            return;
        }
        if (AdhanNotifications.phoneIsQuiet(context)) {
            AdhanNotifications.showSilent(context, key, name);
            return;
        }
        // نفضل صاحيين لحد ما الخدمة تبدأ
        context.getSystemService(PowerManager.class)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rabiequran:adhan")
            .acquire(10_000);
        try {
            context.startForegroundService(AdhanService.play(context, key, name));
        } catch (IllegalStateException e) {
            // أندرويد رفض الخدمة (مفيش إذن منبه دقيق): الإشعار نفسه يشغّل الصوت
            Log.w("Adhan", "foreground service refused", e);
            AdhanNotifications.showWithSound(context, key, name);
        }
    }
}
