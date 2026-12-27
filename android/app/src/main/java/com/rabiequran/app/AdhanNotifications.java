package com.rabiequran.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.Uri;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/**
 * الإشعارات وقنواتها.
 * صوت القناة ما بيتغيرش بعد إنشائها، فكل صوت ليه قناة لوحده.
 * لو صوت اتغير مستقبلاً، غيّر رقم القناة (_1 تبقى _2).
 */
final class AdhanNotifications {

    static final int ID = 1;

    // الصوت من AdhanService (بيكمل للآخر، وبيقف بزرار)
    private static final String ADHAN = "adhan_1";
    private static final String FAJR = "fajr_1";
    // الصوت من الإشعار نفسه
    private static final String SHORT = "short_1";
    private static final String ADHAN_SOUND = "adhan_sound_1";
    private static final String FAJR_SOUND = "fajr_sound_1";

    private AdhanNotifications() {}

    static void createChannels(Context context) {
        channel(context, ADHAN, "الأذان", null);
        channel(context, FAJR, "أذان الفجر", null);
        channel(context, SHORT, "تنبيه قصير", "chime");
        channel(context, ADHAN_SOUND, "الأذان (من غير إذن المنبه الدقيق)", "adhan");
        channel(context, FAJR_SOUND, "أذان الفجر (من غير إذن المنبه الدقيق)", "fajr");
    }

    private static void channel(Context context, String id, String name, String sound) {
        NotificationChannel channel = new NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        if (sound == null) {
            channel.setSound(null, null);
        } else {
            Uri uri = Uri.parse("android.resource://" + context.getPackageName() + "/raw/" + sound);
            channel.setSound(uri, new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        }
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    /** ملف صوت الصلاة. الفجر ليه ملفه بس: لو مش موجود بيرجع 0، وما بياخدش الأذان العادي أبداً */
    @SuppressLint("DiscouragedApi")
    static int soundFor(Context context, String key) {
        return context.getResources().getIdentifier("fajr".equals(key) ? "fajr" : "adhan", "raw", context.getPackageName());
    }

    static boolean enabled(Context context) {
        return NotificationManagerCompat.from(context).areNotificationsEnabled();
    }

    /** الموبايل صامت أو هزاز، أو فيه مكالمة */
    static boolean phoneIsQuiet(Context context) {
        AudioManager audio = context.getSystemService(AudioManager.class);
        return audio.getRingerMode() != AudioManager.RINGER_MODE_NORMAL || audio.getMode() != AudioManager.MODE_NORMAL;
    }

    /** إشعار الأذان الشغال، ومعاه زرار الإيقاف */
    static Notification playing(Context context, String key, String name) {
        PendingIntent stop = AdhanService.stopIntent(context);
        return base(context, "fajr".equals(key) ? FAJR : ADHAN, name)
            .setOngoing(true)
            .setDeleteIntent(stop)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .addAction(R.drawable.ic_stop, "إيقاف", stop)
            .build();
    }

    static void showShort(Context context, String name) {
        show(context, base(context, SHORT, name));
    }

    static void showSilent(Context context, String key, String name) {
        show(context, base(context, "fajr".equals(key) ? FAJR : ADHAN, name));
    }

    static void showWithSound(Context context, String key, String name) {
        show(context, base(context, "fajr".equals(key) ? FAJR_SOUND : ADHAN_SOUND, name)
            .addAction(R.drawable.ic_stop, "إيقاف", AdhanService.stopIntent(context)));
    }

    @SuppressLint("MissingPermission") // AdhanReceiver بيتأكد من enabled() الأول
    private static void show(Context context, NotificationCompat.Builder builder) {
        NotificationManagerCompat.from(context).notify(ID, builder.build());
    }

    private static NotificationCompat.Builder base(Context context, String channel, String name) {
        createChannels(context);
        return new NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_adhan)
            .setColor(0xFF3F5232)
            .setContentTitle("حان الآن موعد أذان " + name)
            .setContentText(AdhanScheduler.isRunningOut(context) ? "افتح التطبيق عشان المواعيد الجاية تتجدد" : "ربيع القرآن")
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(openApp(context));
    }

    static PendingIntent openApp(Context context) {
        Intent intent = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
