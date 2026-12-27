package com.rabiequran.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * جدولة الأذان.
 * الموقع (js/native.js) بيبعت مواعيد ٦٠ يوم، وبنحفظها على الجهاز.
 * بنحط عند أندرويد أقرب كام ميعاد بس، وكل أذان بيجدد اللي بعده.
 * فلو الموبايل عمل إعادة تشغيل نقدر نرجّعهم من غير ما التطبيق يتفتح.
 */
final class AdhanScheduler {

    private static final String PREFS = "adhan";
    private static final String KEY_ALARMS = "alarms";
    private static final int SLOTS = 10;
    private static final int TEST_SLOT = 99;
    private static final long WEEK = 7L * 24 * 60 * 60 * 1000;

    private AdhanScheduler() {}

    static void save(Context context, JSONArray alarms) {
        prefs(context).edit().putString(KEY_ALARMS, alarms.toString()).commit();
        arm(context);
    }

    /** بيحط أقرب المواعيد الجاية، ويلغي أي خانة قديمة */
    static synchronized void arm(Context context) {
        AlarmManager manager = context.getSystemService(AlarmManager.class);
        JSONArray alarms = load(context);
        long now = System.currentTimeMillis();
        int slot = 0;
        for (int i = 0; i < alarms.length() && slot < SLOTS; i++) {
            JSONObject alarm = alarms.optJSONObject(i);
            if (alarm == null || alarm.optLong("at") <= now) continue;
            set(context, manager, slot++, alarm);
        }
        for (; slot < SLOTS; slot++) {
            manager.cancel(pending(context, slot, new Intent(context, AdhanReceiver.class).setAction(AdhanReceiver.ACTION_FIRE)));
        }
    }

    static void test(Context context, String key, String name, long at) throws JSONException {
        JSONObject alarm = new JSONObject().put("at", at).put("key", key).put("name", name).put("mode", "full");
        set(context, context.getSystemService(AlarmManager.class), TEST_SLOT, alarm);
    }

    static boolean canBeExact(Context context) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || context.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    /** المواعيد المحفوظة قربت تخلص؟ (التطبيق ما اتفتحش من زمان) */
    static boolean isRunningOut(Context context) {
        return lastAlarm(context) < System.currentTimeMillis() + WEEK;
    }

    static long lastAlarm(Context context) {
        JSONArray alarms = load(context);
        JSONObject last = alarms.optJSONObject(alarms.length() - 1);
        return last == null ? 0 : last.optLong("at");
    }

    private static void set(Context context, AlarmManager manager, int slot, JSONObject alarm) {
        long at = alarm.optLong("at");
        Intent intent = new Intent(context, AdhanReceiver.class)
            .setAction(AdhanReceiver.ACTION_FIRE)
            .putExtra("at", at)
            .putExtra("key", alarm.optString("key"))
            .putExtra("name", alarm.optString("name"))
            .putExtra("mode", alarm.optString("mode"));
        PendingIntent fire = pending(context, slot, intent);
        if (canBeExact(context)) {
            // setAlarmClock أدق نوع منبه: بيشتغل حتى والموبايل في وضع توفير الطاقة
            manager.setAlarmClock(new AlarmManager.AlarmClockInfo(at, AdhanNotifications.openApp(context)), fire);
        } else {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
        }
    }

    private static PendingIntent pending(Context context, int slot, Intent intent) {
        return PendingIntent.getBroadcast(context, slot, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static JSONArray load(Context context) {
        try {
            return new JSONArray(prefs(context).getString(KEY_ALARMS, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
