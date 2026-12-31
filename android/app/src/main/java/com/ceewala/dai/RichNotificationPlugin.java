package com.ceewaladai.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Branded tray notifications: CEE Wala Dai logo, brand colour, optional big image,
 * expandable text, and tap-to-open a page inside the app.
 */
@CapacitorPlugin(name = "RichNotification")
public class RichNotificationPlugin extends Plugin {
    // Same channel (and sound) the Firebase pushes use, so every alert looks and sounds alike.
    static final String CHANNEL_ID = "cee-wala-dai-alerts";
    static final String EXTRA_LINK = "ceewala_notification_link";
    private static String pendingLink = null;
    private static RichNotificationPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    /** Called by MainActivity when the app is opened from one of our notifications. */
    static void handleLaunchIntent(Intent intent) {
        if (intent == null) return;
        String link = intent.getStringExtra(EXTRA_LINK);
        if (link == null || link.isEmpty()) return;
        intent.removeExtra(EXTRA_LINK);
        if (instance != null && instance.bridge != null) {
            JSObject data = new JSObject();
            data.put("link", link);
            instance.notifyListeners("notificationOpened", data, true);
        } else {
            pendingLink = link;
        }
    }

    @PluginMethod
    public void consumeLaunchLink(PluginCall call) {
        JSObject result = new JSObject();
        result.put("link", pendingLink);
        pendingLink = null;
        call.resolve(result);
    }

    @PluginMethod
    public void show(PluginCall call) {
        final String title = call.getString("title", "CEE Wala Dai");
        final String body = call.getString("body", "");
        final String imageUrl = call.getString("imageUrl", "");
        final String link = call.getString("link", "/");
        final int id = call.getInt("id", (int) (System.currentTimeMillis() & 0x7fffffff));

        new Thread(() -> {
            try {
                Bitmap picture = (imageUrl != null && imageUrl.startsWith("https://")) ? download(imageUrl) : null;
                post(getContext(), id, title, body, picture, link);
                call.resolve();
            } catch (Exception e) {
                call.reject("Could not show notification: " + e.getMessage());
            }
        }).start();
    }

    private static Bitmap download(String url) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(8000);
            connection.setInstanceFollowRedirects(true);
            try (InputStream in = connection.getInputStream()) {
                return BitmapFactory.decodeStream(in);
            }
        } catch (Exception e) {
            return null; // fall back to a text-only notification
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "CEE Wala Dai Alerts", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("New tests, papers and updates");
        channel.enableVibration(true);
        channel.enableLights(true);
        channel.setLightColor(ContextCompat.getColor(context, R.color.notification_accent));
        Uri sound = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + context.getPackageName() + "/" + R.raw.cee_alert);
        channel.setSound(sound, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
        manager.createNotificationChannel(channel);
    }

    private static void post(Context context, int id, String title, String body, Bitmap picture, String link) {
        ensureChannel(context);
        int accent = ContextCompat.getColor(context, R.color.notification_accent);
        Bitmap logo = BitmapFactory.decodeResource(context.getResources(), R.drawable.notif_large_logo);

        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra(EXTRA_LINK, link);
        PendingIntent tap = PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_cee)
            .setColor(accent)
            .setLargeIcon(logo)
            .setContentTitle(title)
            .setContentText(body)
            .setSubText("CEE Wala Dai")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setDefaults(NotificationCompat.DEFAULT_VIBRATE)
            .setAutoCancel(true)
            .setContentIntent(tap);

        if (picture != null) {
            builder.setStyle(new NotificationCompat.BigPictureStyle()
                .bigPicture(picture)
                .bigLargeIcon((Bitmap) null)
                .setBigContentTitle(title)
                .setSummaryText(body));
        } else {
            builder.setStyle(new NotificationCompat.BigTextStyle().bigText(body).setBigContentTitle(title));
        }

        try {
            NotificationManagerCompat.from(context).notify(id, builder.build());
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS not granted
        }
    }
}
