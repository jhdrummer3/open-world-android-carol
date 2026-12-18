/* Primary owners: Carol Weeks and Joshua Hildebrand */
/*
 * Open World for Android. Shows the game (assets/www) in a WebView and connects it
 * to Android: TalkBack announcements, the phone's text-to-speech voice, keeping the screen
 * on while driving, and the Back button.
 * Copyright (C) 2026 Carol Weeks and Joshua Hildebrand. GNU AGPL v3 or later.
 */
package io.github.jhdrummer3.openworld;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity implements TextToSpeech.OnInitListener {
    // The game is served from this made-up https address so it can save progress
    // (localStorage) like a normal web page. Nothing is loaded from the internet.
    private static final String HOST = "appassets.openworld.local";
    private static final String START = "https://" + HOST + "/www/index.html";

    private WebView web;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    // 2.27.0: updates. Only these two GitHub addresses are ever used, and only when the game asks.
    private static final String RELEASES = "https://api.github.com/repos/sona-groop/open-world-android/releases?per_page=15";
    private static final String DOWNLOAD_PREFIX = "https://github.com/sona-groop/open-world-android/releases/download/";
    private final Handler main = new Handler(Looper.getMainLooper());
    private long downloadId = -1;
    private Uri pendingInstall = null;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100); // the game has its own Large text setting
        web.setWebViewClient(new AssetClient());
        web.setWebChromeClient(new WebChromeClient()); // lets "are you sure" questions appear
        web.addJavascriptInterface(new Bridge(), "AppNative");
        web.setContentDescription("Open World game");
        setContentView(web);
        tts = new TextToSpeech(this, this);
        web.loadUrl(START); // the game restores itself from its own saved data
    }

    @Override
    public void onInit(int status) {
        if (status == TextToSpeech.SUCCESS) {
            tts.setLanguage(Locale.getDefault());
            ttsReady = true;
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (tts != null) tts.stop();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        // Back from "Allow installs from this app": install the update that is waiting.
        if (pendingInstall != null && canInstall()) {
            Uri u = pendingInstall;
            pendingInstall = null;
            install(u);
        }
    }

    // ---- 2.27.0: check for updates, download, and open Android's installer ----
    private void toGame(String fn, String arg) {
        String js = fn + "(" + JSONObject.quote(arg == null ? "" : arg) + ")";
        main.post(() -> web.evaluateJavascript("window." + fn + " && " + js, null));
    }

    private static String readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n;
        while ((n = in.read(b)) > 0) out.write(b, 0, n);
        return out.toString("UTF-8");
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls();
    }

    private void install(Uri uri) {
        if (!canInstall()) {
            pendingInstall = uri;
            toGame("owUpdateStatus", "To finish, allow Open World to install apps, then go back.");
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
            } catch (RuntimeException e) {
                toGame("owUpdateStatus", "Allow Open World to install apps in Android's settings, then tap Check for updates again.");
            }
            return;
        }
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(i);
            toGame("owUpdateStatus", "The update is downloaded. Choose Update on Android's screen. Your game is kept.");
        } catch (RuntimeException e) {
            toGame("owUpdateStatus", "The update is downloaded, but Android's installer did not open.");
        }
    }

    private void watchDownload() {
        main.postDelayed(new Runnable() {
            int lastTen = -1;
            @Override
            public void run() {
                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(downloadId))) {
                    if (c == null || !c.moveToFirst()) {
                        toGame("owUpdateStatus", "The download stopped.");
                        return;
                    }
                    int status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    long done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                    long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                    if (status == DownloadManager.STATUS_SUCCESSFUL) {
                        install(dm.getUriForDownloadedFile(downloadId));
                        return;
                    }
                    if (status == DownloadManager.STATUS_FAILED) {
                        toGame("owUpdateStatus", "The download failed. Check the internet and try again.");
                        return;
                    }
                    if (total > 0) {
                        int ten = (int) (done * 10 / total);
                        if (ten != lastTen && ten > 0) {
                            lastTen = ten;
                            toGame("owUpdateStatus", "Downloading the update: " + (ten * 10) + " percent.");
                        }
                    }
                }
                main.postDelayed(this, 2000);
            }
        }, 2000);
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        web.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // Let the game pause or go back to the job board first.
        web.evaluateJavascript("window.truckBack ? truckBack() : false", value -> {
            if (!"true".equals(value)) finish();
        });
    }

    /** Serves files from the APK's assets folder. */
    private class AssetClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            if (!HOST.equals(req.getUrl().getHost())) {
                // The game never needs the internet; block anything else.
                return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null, null);
            }
            String path = req.getUrl().getPath();
            if (path == null || path.contains("..")) return null;
            try {
                InputStream in = getAssets().open(path.substring(1));
                return new WebResourceResponse(mime(path), "utf-8", in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null);
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            return !HOST.equals(req.getUrl().getHost());
        }

        private String mime(String p) {
            if (p.endsWith(".html")) return "text/html";
            if (p.endsWith(".js")) return "application/javascript";
            if (p.endsWith(".css")) return "text/css";
            if (p.endsWith(".wav")) return "audio/wav";
            if (p.endsWith(".png")) return "image/png";
            return "application/octet-stream";
        }
    }

    /** Functions the game can call as window.AppNative.*. */
    private class Bridge {
        /** Speak with the phone's voice. urgent = interrupt what is being said now. */
        @JavascriptInterface
        public void speak(String text, float rate, boolean urgent) {
            if (!ttsReady) return;
            tts.setSpeechRate(Math.max(0.5f, Math.min(2.5f, rate)));
            tts.speak(text, urgent ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, "truck");
        }

        @JavascriptInterface
        public void stop() {
            if (ttsReady) tts.stop();
        }

        /** Have TalkBack read a message right away. */
        @JavascriptInterface
        public void announce(final String text) {
            runOnUiThread(() -> web.announceForAccessibility(text));
        }

        @JavascriptInterface
        public boolean isScreenReaderOn() {
            AccessibilityManager am = (AccessibilityManager) getSystemService(Context.ACCESSIBILITY_SERVICE);
            return am != null && am.isEnabled() && am.isTouchExplorationEnabled();
        }

        /** Keep the screen on while driving. */
        @JavascriptInterface
        public void keepAwake(final boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** 2.27.0: the version of this app, like 2.27.0. */
        @JavascriptInterface
        public String appVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }

        /** 2.27.0: ask GitHub for the newest release with an app file. Answers with owUpdateFound(json). */
        @JavascriptInterface
        public void checkForUpdate() {
            new Thread(() -> {
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(RELEASES).openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(20000);
                    c.setRequestProperty("Accept", "application/vnd.github+json");
                    c.setRequestProperty("User-Agent", "OpenWorld-Android");
                    JSONArray rel = new JSONArray(readAll(c.getInputStream()));
                    for (int i = 0; i < rel.length(); i++) {
                        JSONObject r = rel.getJSONObject(i);
                        if (r.optBoolean("draft") || r.optBoolean("prerelease")) continue;
                        JSONArray assets = r.getJSONArray("assets");
                        for (int k = 0; k < assets.length(); k++) {
                            JSONObject a = assets.getJSONObject(k);
                            String url = a.optString("browser_download_url");
                            if (url.endsWith(".apk") && url.startsWith(DOWNLOAD_PREFIX)) {
                                JSONObject out = new JSONObject();
                                out.put("tag", r.optString("tag_name"));
                                out.put("url", url);
                                out.put("size", a.optLong("size"));
                                toGame("owUpdateFound", out.toString());
                                return;
                            }
                        }
                    }
                    toGame("owUpdateFound", "{}");
                } catch (Exception e) {
                    toGame("owUpdateFound", "{\"error\": true}");
                }
            }).start();
        }

        /** 2.27.0: download the new app and open Android's installer. Progress goes to owUpdateStatus. */
        @JavascriptInterface
        public void downloadUpdate(final String url) {
            if (url == null || !url.startsWith(DOWNLOAD_PREFIX) || !url.endsWith(".apk")) return;
            runOnUiThread(() -> {
                File old = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "OpenWorld-update.apk");
                if (old.exists()) old.delete();
                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url))
                        .setTitle("Open World update")
                        .setMimeType("application/vnd.android.package-archive")
                        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                        .setDestinationInExternalFilesDir(MainActivity.this, Environment.DIRECTORY_DOWNLOADS, "OpenWorld-update.apk");
                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                downloadId = dm.enqueue(req);
                watchDownload();
            });
        }

        /** Open Android's Accessibility settings, where the player can turn TalkBack on or off. */
        @JavascriptInterface
        public void openAccessibilitySettings() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
                } catch (RuntimeException e) {
                    // No settings screen on this device.
                }
            });
        }
    }
}
