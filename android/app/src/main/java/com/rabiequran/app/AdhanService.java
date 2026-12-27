package com.rabiequran.app;

import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;

/**
 * بيشغّل الأذان للآخر والشاشة مقفولة، وبيقف من زرار «إيقاف» في الإشعار.
 * الصوت لازم يفضل USAGE_ALARM: أندرويد 17 بيكتم أي صوت تاني في الخلفية.
 */
public class AdhanService extends Service {

    private static final String ACTION_PLAY = "com.rabiequran.app.PLAY";
    private static final String ACTION_STOP = "com.rabiequran.app.STOP";

    interface Listener {
        void onAdhan(boolean playing, String name);
    }

    static Listener listener; // AdhanPlugin: عشان الصفحة تعرض شريط الإيقاف

    private static final AudioAttributes ATTRIBUTES = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
        .build();

    private MediaPlayer player;
    private AudioFocusRequest focus;
    private String name;

    static Intent play(Context context, String key, String name) {
        return new Intent(context, AdhanService.class).setAction(ACTION_PLAY).putExtra("key", key).putExtra("name", name);
    }

    static PendingIntent stopIntent(Context context) {
        Intent intent = new Intent(context, AdhanService.class).setAction(ACTION_STOP);
        return PendingIntent.getService(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void stop(Context context) {
        context.stopService(new Intent(context, AdhanService.class));
        NotificationManagerCompat.from(context).cancel(AdhanNotifications.ID);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || !ACTION_PLAY.equals(intent.getAction())) {
            finish();
            return START_NOT_STICKY;
        }
        String key = intent.getStringExtra("key");
        name = intent.getStringExtra("name");
        ServiceCompat.startForeground(this, AdhanNotifications.ID, AdhanNotifications.playing(this, key, name),
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        start(AdhanNotifications.soundFor(this, key));
        return START_NOT_STICKY;
    }

    private void start(int sound) {
        release();
        AudioManager audio = getSystemService(AudioManager.class);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(ATTRIBUTES)
            .setOnAudioFocusChangeListener((change) -> {
                // مكالمة أو صوت تاني بدأ: الأذان يقف
                if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) finish();
            })
            .build();
        audio.requestAudioFocus(focus);

        player = sound == 0 ? null : MediaPlayer.create(this, sound, ATTRIBUTES, audio.generateAudioSessionId());
        if (player == null) {
            Log.e("Adhan", "cannot open sound");
            finish();
            return;
        }
        player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
        player.setOnCompletionListener((p) -> finish());
        player.setOnErrorListener((p, what, extra) -> {
            Log.e("Adhan", "player error " + what + "/" + extra);
            finish();
            return true;
        });
        player.start();
        Log.i("Adhan", "playing " + getResources().getResourceEntryName(sound));
        if (listener != null) listener.onAdhan(true, name);
    }

    private void finish() {
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        NotificationManagerCompat.from(this).cancel(AdhanNotifications.ID);
        stopSelf();
    }

    private void release() {
        if (player != null) {
            player.release();
            player = null;
        }
        if (focus != null) {
            getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);
            focus = null;
        }
    }

    @Override
    public void onDestroy() {
        release();
        Log.i("Adhan", "stopped");
        if (listener != null) listener.onAdhan(false, name);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
