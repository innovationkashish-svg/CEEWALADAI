package com.ceewaladai.app;

import android.app.PictureInPictureParams;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.net.Uri;
import android.content.pm.ActivityInfo;
import android.graphics.Bitmap;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int WEBVIEW_CACHE_VERSION = 14;
    private boolean videoFullscreenActive = false;
    private boolean hasLoadedSuccessfully = false;
    private boolean exitDialogVisible = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        );
        registerPlugin(RichNotificationPlugin.class);
        registerPlugin(GoogleAuthPlugin.class);
        super.onCreate(savedInstanceState);
        RichNotificationPlugin.handleLaunchIntent(getIntent());

        clearStaleWebViewData(bridge.getWebView());
        bridge.getWebView().addJavascriptInterface(new AndroidBridge(), "Android");
        setupCustomWebViewClient();
        hardenWebView(bridge.getWebView());
        applyBrandStatusBar();
    }

    /** No "Save password?" prompts and no way to see the site's web address inside the app. */
    @SuppressWarnings("deprecation")
    private void hardenWebView(WebView webView) {
        android.webkit.WebSettings settings = webView.getSettings();
        settings.setSavePassword(false);
        settings.setSaveFormData(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            // Keeps Google/Samsung autofill (the "Save password for..." sheet) out of the app.
            webView.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        }
        // Long-pressing a link or image would reveal its web address, so swallow it.
        // Text fields keep their long-press (paste) menu.
        webView.setOnLongClickListener(v -> {
            WebView.HitTestResult hit = ((WebView) v).getHitTestResult();
            int type = hit != null ? hit.getType() : WebView.HitTestResult.UNKNOWN_TYPE;
            return type != WebView.HitTestResult.EDIT_TEXT_TYPE;
        });
        webView.setHapticFeedbackEnabled(false);
    }

    /** Violet behind the status bar (battery, time…) with white icons. */
    private static final int BRAND_STATUS_COLOR = 0xFF0F566B;

    @SuppressWarnings("deprecation")
    private void applyBrandStatusBar() {
        // Android 14 and older: the system paints this colour.
        getWindow().setStatusBarColor(BRAND_STATUS_COLOR);
        androidx.core.view.WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(false);

        // Android 15+ draws apps edge-to-edge and ignores statusBarColor, so paint a strip
        // exactly as tall as the status bar. It shrinks to 0 when the bars hide (video fullscreen).
        final android.view.ViewGroup decor = (android.view.ViewGroup) getWindow().getDecorView();
        final View strip = new View(this);
        strip.setBackgroundColor(BRAND_STATUS_COLOR);
        strip.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        decor.addView(strip, new android.widget.FrameLayout.LayoutParams(
            android.view.ViewGroup.LayoutParams.MATCH_PARENT, 0, android.view.Gravity.TOP));
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(strip, (v, insets) -> {
            int top = insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.statusBars()).top;
            android.view.ViewGroup.LayoutParams lp = v.getLayoutParams();
            if (lp.height != top) { lp.height = top; v.setLayoutParams(lp); }
            return insets;
        });
        androidx.core.view.ViewCompat.requestApplyInsets(strip);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        RichNotificationPlugin.handleLaunchIntent(intent);
    }

    private void setupCustomWebViewClient() {
        WebView webView = bridge.getWebView();
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleExternalNavigation(request.getUrl().toString());
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleExternalNavigation(url);
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                hasLoadedSuccessfully = true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);

                // Any failed page load shows our own screen, so the browser's error page
                // (which prints the web address) never appears.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    if (request.isForMainFrame()) {
                        showCustomOfflinePage(view);
                    }
                } else {
                    showCustomOfflinePage(view);
                }
            }
        });
    }

    private boolean handleExternalNavigation(String url) {
        if (url == null || url.trim().isEmpty()) return false;
        String lower = url.toLowerCase();
        boolean appScheme = lower.startsWith("intent:") || lower.startsWith("market:") ||
            lower.startsWith("whatsapp:") || lower.startsWith("tg:") || lower.startsWith("tel:") ||
            lower.startsWith("mailto:") || lower.startsWith("sms:") || lower.startsWith("geo:");
        boolean trustedExternalHost = lower.startsWith("https://meet.google.com/") ||
            lower.startsWith("https://meet.app.goo.gl/") || lower.startsWith("https://wa.me/") ||
            lower.startsWith("https://api.whatsapp.com/") || lower.startsWith("https://t.me/") ||
            lower.startsWith("https://play.google.com/");
        if (!appScheme && !trustedExternalHost) return false;
        launchExternalUrl(url);
        return true;
    }

    private void launchExternalUrl(String rawUrl) {
        runOnUiThread(() -> {
            try {
                Intent intent;
                if (rawUrl.toLowerCase().startsWith("intent:")) {
                    intent = Intent.parseUri(rawUrl, Intent.URI_INTENT_SCHEME);
                    try {
                        startActivity(intent);
                        return;
                    } catch (ActivityNotFoundException unavailable) {
                        String fallback = intent.getStringExtra("browser_fallback_url");
                        if (fallback != null && !fallback.isEmpty()) {
                            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fallback)));
                            return;
                        }
                        if (intent.getPackage() != null) {
                            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + intent.getPackage())));
                            return;
                        }
                        return;
                    }
                }
                intent = new Intent(Intent.ACTION_VIEW, Uri.parse(rawUrl));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Exception error) {
                try {
                    String safeUrl = rawUrl.startsWith("http://") || rawUrl.startsWith("https://")
                        ? rawUrl : "https://www.google.com";
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl)));
                } catch (Exception ignored) { }
            }
        });
    }

    private void showCustomOfflinePage(WebView view) {
        String customErrorHtml = "<!DOCTYPE html>" +
            "<html lang='en'>" +
            "<head>" +
            "<meta charset='UTF-8'>" +
            "<meta name='viewport' content='width=device-width, initial-scale=1.0'>" +
            "<title>No Internet</title>" +
            "<style>" +
            "* { margin: 0; padding: 0; box-sizing: border-box; }" +
            "body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #6D28D9; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }" +
            ".container { background: white; border-radius: 20px; padding: 40px 30px; text-align: center; max-width: 400px; width: 100%; box-shadow: 0 20px 60px rgba(0,0,0,0.3); }" +
            ".icon { width: 120px; height: 120px; margin: 0 auto 30px; background: #6D28D9; border-radius: 50%; display: flex; align-items: center; justify-content: center; }" +
            ".icon svg { width: 60px; height: 60px; color: white; }" +
            "h1 { font-size: 24px; font-weight: 700; color: #1a202c; margin-bottom: 12px; }" +
            "p { font-size: 16px; color: #64748b; line-height: 1.6; margin-bottom: 30px; }" +
            "button { background: #6D28D9; color: white; border: none; padding: 14px 40px; border-radius: 12px; font-size: 16px; font-weight: 600; cursor: pointer; width: 100%; transition: transform 0.2s; }" +
            "button:active { transform: scale(0.95); }" +
            ".tip { margin-top: 20px; padding: 15px; background: #f8fafc; border-radius: 12px; font-size: 14px; color: #475569; }" +
            "</style>" +
            "</head>" +
            "<body>" +
            "<div class='container'>" +
            "<div class='icon'>" +
            "<svg fill='none' stroke='currentColor' viewBox='0 0 24 24'>" +
            "<path stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-2.83m-1.414 5.658a9 9 0 01-2.167-9.238m7.824 2.167a1 1 0 111.414 1.414m-1.414-1.414L3 3m8.293 8.293l1.414 1.414'></path>" +
            "</svg>" +
            "</div>" +
            "<h1>No Internet Connection</h1>" +
            "<p>Please check your mobile data or Wi-Fi connection and try again.</p>" +
            "<button onclick='window.location.reload()'>Try Again</button>" +
            "<div class='tip'>Make sure airplane mode is off and you have an active internet connection</div>" +
            "</div>" +
            "</body>" +
            "</html>";

        view.loadDataWithBaseURL(null, customErrorHtml, "text/html", "UTF-8", null);
    }

    @Override
    public void onBackPressed() {
        if (videoFullscreenActive) {
            videoFullscreenActive = false;
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT);
            showSystemBars();
            return;
        }
        WebView webView = bridge != null ? bridge.getWebView() : null;
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        showExitConfirmation();
    }

    /** Branded exit sheet (used when the web app hasn't taken over the back button yet). */
    private void showExitConfirmation() {
        if (exitDialogVisible || isFinishing()) return;
        exitDialogVisible = true;
        float d = getResources().getDisplayMetrics().density;

        android.widget.LinearLayout card = new android.widget.LinearLayout(this);
        card.setOrientation(android.widget.LinearLayout.VERTICAL);
        card.setGravity(android.view.Gravity.CENTER_HORIZONTAL);
        card.setPadding((int) (24 * d), (int) (28 * d), (int) (24 * d), (int) (20 * d));
        android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
        bg.setColor(0xFFFFFFFF);
        bg.setCornerRadius(28 * d);
        card.setBackground(bg);

        android.widget.ImageView logo = new android.widget.ImageView(this);
        logo.setImageResource(getApplicationInfo().icon);
        android.graphics.drawable.GradientDrawable logoBg = new android.graphics.drawable.GradientDrawable();
        logoBg.setColor(0xFFF5F3FF);
        logoBg.setCornerRadius(24 * d);
        logo.setBackground(logoBg);
        logo.setPadding((int) (10 * d), (int) (10 * d), (int) (10 * d), (int) (10 * d));
        card.addView(logo, new android.widget.LinearLayout.LayoutParams((int) (80 * d), (int) (80 * d)));

        android.widget.TextView title = new android.widget.TextView(this);
        title.setText("Leaving already?");
        title.setTextColor(0xFF0F172A);
        title.setTextSize(21);
        title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        title.setGravity(android.view.Gravity.CENTER);
        android.widget.LinearLayout.LayoutParams tlp = new android.widget.LinearLayout.LayoutParams(-2, -2);
        tlp.topMargin = (int) (16 * d);
        card.addView(title, tlp);

        android.widget.TextView msg = new android.widget.TextView(this);
        msg.setText("Your progress is saved. Come back soon and keep learning with CEE Wala Dai!");
        msg.setTextColor(0xFF64748B);
        msg.setTextSize(14);
        msg.setGravity(android.view.Gravity.CENTER);
        msg.setLineSpacing(0, 1.2f);
        android.widget.LinearLayout.LayoutParams mlp = new android.widget.LinearLayout.LayoutParams(-2, -2);
        mlp.topMargin = (int) (6 * d);
        card.addView(msg, mlp);

        android.widget.LinearLayout row = new android.widget.LinearLayout(this);
        row.setOrientation(android.widget.LinearLayout.HORIZONTAL);
        android.widget.LinearLayout.LayoutParams rlp = new android.widget.LinearLayout.LayoutParams(-1, -2);
        rlp.topMargin = (int) (22 * d);
        card.addView(row, rlp);

        android.widget.TextView exitBtn = makeDialogButton("Exit", 0xFFFFF1F2, 0xFFE11D48, d);
        android.widget.TextView stayBtn = makeDialogButton("Stay", 0xFF0F566B, 0xFFFFFFFF, d);
        android.widget.LinearLayout.LayoutParams blp = new android.widget.LinearLayout.LayoutParams(0, (int) (50 * d), 1f);
        android.widget.LinearLayout.LayoutParams blp2 = new android.widget.LinearLayout.LayoutParams(0, (int) (50 * d), 1f);
        blp2.leftMargin = (int) (12 * d);
        row.addView(exitBtn, blp);
        row.addView(stayBtn, blp2);

        final AlertDialog dialog = new AlertDialog.Builder(this).setView(card).setCancelable(true).create();
        exitBtn.setOnClickListener(v -> { exitDialogVisible = false; dialog.dismiss(); finishAndRemoveTask(); });
        stayBtn.setOnClickListener(v -> { exitDialogVisible = false; dialog.dismiss(); });
        dialog.setOnDismissListener(x -> exitDialogVisible = false);
        dialog.show();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT));
            dialog.getWindow().setDimAmount(0.55f);
        }
    }

    private android.widget.TextView makeDialogButton(String text, int bgColor, int textColor, float d) {
        android.widget.TextView b = new android.widget.TextView(this);
        b.setText(text);
        b.setTextColor(textColor);
        b.setTextSize(15);
        b.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        b.setGravity(android.view.Gravity.CENTER);
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setColor(bgColor);
        g.setCornerRadius(16 * d);
        b.setBackground(g);
        b.setClickable(true);
        b.setFocusable(true);
        return b;
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && videoFullscreenActive) {
            hideSystemBars();
        }
    }

    private void clearStaleWebViewData(WebView webView) {
        SharedPreferences preferences = getSharedPreferences("cee_wala_dai_native", MODE_PRIVATE);
        int lastCacheVersion = preferences.getInt("webview_cache_version", 0);
        if (lastCacheVersion >= WEBVIEW_CACHE_VERSION) {
            return;
        }

        runOnUiThread(() -> {
            webView.clearCache(true);
            webView.clearHistory();
            WebStorage.getInstance().deleteAllData();
            preferences.edit().putInt("webview_cache_version", WEBVIEW_CACHE_VERSION).apply();
        });
    }

    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            );
        }
    }

    private void showSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    public class AndroidBridge {
        /** Same value after uninstall/reinstall (per phone + signing key), so device lock doesn't break on reinstall. */
        @JavascriptInterface
        public String getStableDeviceId() {
            try {
                String id = android.provider.Settings.Secure.getString(
                    getContentResolver(), android.provider.Settings.Secure.ANDROID_ID);
                return (id == null || id.isEmpty()) ? "" : "android_" + id;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void openExternalUrl(String url) {
            launchExternalUrl(url);
        }

        @JavascriptInterface
        public void setSecureMode(boolean enabled) {
            runOnUiThread(() -> {
                if (enabled) {
                    getWindow().setFlags(
                        WindowManager.LayoutParams.FLAG_SECURE,
                        WindowManager.LayoutParams.FLAG_SECURE
                    );
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
            });
        }

        @JavascriptInterface
        public void setFlagSecure(boolean enabled) {
            setSecureMode(enabled);
        }

        @JavascriptInterface
        public void enableSecureMode() {
            setSecureMode(true);
        }

        @JavascriptInterface
        public void disableSecureMode() {
            setSecureMode(false);
        }

        @JavascriptInterface
        public void enablePushNotifications() {
            // Web notification permission is requested from the React app.
        }

        @JavascriptInterface
        public void openNotifications() {
            // Kept for compatibility with existing WebView notification bridges.
        }

        @JavascriptInterface
        public void lockLandscape() {
            runOnUiThread(() -> setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));
        }

        @JavascriptInterface
        public void lockPortrait() {
            runOnUiThread(() -> {
                videoFullscreenActive = false;
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT);
                showSystemBars();
            });
        }

        @JavascriptInterface
        public void unlockOrientation() {
            runOnUiThread(() -> setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
        }

        @JavascriptInterface
        public void enterVideoFullscreen() {
            runOnUiThread(() -> {
                videoFullscreenActive = true;
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
                hideSystemBars();
            });
        }

        @JavascriptInterface
        public void exitVideoFullscreen() {
            runOnUiThread(() -> {
                videoFullscreenActive = false;
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT);
                showSystemBars();
            });
        }

        @JavascriptInterface
        public void enterPipMode() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                    return;
                }

                videoFullscreenActive = false;
                showSystemBars();
                PictureInPictureParams params = new PictureInPictureParams.Builder()
                    .setAspectRatio(new Rational(16, 9))
                    .build();
                enterPictureInPictureMode(params);
            });
        }
    }
}
