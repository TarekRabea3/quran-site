package com.rabiequran.app;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;
import org.json.JSONException;

/** الوصلة بين صفحة الصلاة (js/pages/prayer.js و js/native.js) وكود الأذان */
@CapacitorPlugin(
    name = "Adhan",
    permissions = @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
)
public class AdhanPlugin extends Plugin {

    @Override
    public void load() {
        AdhanNotifications.createChannels(getContext());
        AdhanService.listener = (playing, name) ->
            notifyListeners("adhan", new JSObject().put("playing", playing).put("name", name));
    }

    @Override
    protected void handleOnDestroy() {
        AdhanService.listener = null;
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray alarms = call.getArray("alarms");
        if (alarms == null) {
            call.reject("alarms is required");
            return;
        }
        AdhanScheduler.save(getContext(), alarms);
        call.resolve();
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        AdhanScheduler.save(getContext(), new JSONArray());
        call.resolve();
    }

    /** seconds = 0 فوراً، غير كده بمنبه حقيقي (عشان تجربة الشاشة المقفولة) */
    @PluginMethod
    public void test(PluginCall call) {
        String key = call.getString("key", "dhuhr");
        String name = call.getString("name", "");
        int seconds = call.getInt("seconds", 0);
        try {
            if (seconds > 0) AdhanScheduler.test(getContext(), key, name, System.currentTimeMillis() + seconds * 1000L);
            else getContext().startForegroundService(AdhanService.play(getContext(), key, name));
            call.resolve();
        } catch (JSONException | IllegalStateException e) {
            call.reject(e.getMessage(), e);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        AdhanService.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        PowerManager power = getContext().getSystemService(PowerManager.class);
        call.resolve(new JSObject()
            .put("notifications", AdhanNotifications.enabled(getContext()))
            .put("exact", AdhanScheduler.canBeExact(getContext()))
            .put("battery", power.isIgnoringBatteryOptimizations(getContext().getPackageName()))
            .put("until", AdhanScheduler.lastAlarm(getContext())));
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (AdhanNotifications.enabled(getContext())) {
            call.resolve();
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState("notifications") != PermissionState.DENIED) {
            requestPermissionForAlias("notifications", call, "notificationsResult");
        } else {
            // اترفض قبل كده: أندرويد ما بيسألش تاني، فنفتح الإعدادات لو الزائر داس على الزرار
            if (Boolean.TRUE.equals(call.getBoolean("openSettings", false))) {
                open(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
            }
            call.resolve();
        }
    }

    @PermissionCallback
    private void notificationsResult(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            open(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, packageUri()));
        }
        call.resolve();
    }

    /** صفحة التطبيق في الإعدادات (منها «البطارية»)، من غير إذن خاص */
    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri()));
        call.resolve();
    }

    private Uri packageUri() {
        return Uri.fromParts("package", getContext().getPackageName(), null);
    }

    private void open(Intent intent) {
        getContext().startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }
}
