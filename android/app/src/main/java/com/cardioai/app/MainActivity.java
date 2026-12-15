package com.cardioai.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

/** Launches CardioAI in a verified Trusted Web Activity. */
public class MainActivity extends Activity {
    private static final Uri CARDIO_AI_URL = Uri.parse("https://cardio-ai-omega.vercel.app/");

    private boolean launchStarted;
    private boolean serviceBound;
    private CustomTabsServiceConnection serviceConnection;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable serviceConnectionTimeout = this::launchBrowserFallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        connectToCustomTabsProvider();
    }

    private void connectToCustomTabsProvider() {
        String packageName = CustomTabsClient.getPackageName(this, null);
        if (packageName == null) {
            launchBrowserFallback();
            return;
        }

        serviceConnection = new CustomTabsServiceConnection() {
            @Override
            public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
                mainHandler.removeCallbacks(serviceConnectionTimeout);
                if (launchStarted || isFinishing()) {
                    return;
                }
                client.warmup(0L);
                CustomTabsSession session = client.newSession(new CustomTabsCallback());
                if (session == null) {
                    launchBrowserFallback();
                    return;
                }

                try {
                    new TrustedWebActivityIntentBuilder(CARDIO_AI_URL)
                            .build(session)
                            .launchTrustedWebActivity(MainActivity.this);
                    launchStarted = true;
                    finish();
                } catch (ActivityNotFoundException | IllegalStateException e) {
                    launchBrowserFallback();
                }
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {
                mainHandler.removeCallbacks(serviceConnectionTimeout);
                if (!launchStarted) {
                    launchBrowserFallback();
                }
            }
        };

        serviceBound = CustomTabsClient.bindCustomTabsService(this, packageName, serviceConnection);
        if (!serviceBound) {
            launchBrowserFallback();
        } else {
            mainHandler.postDelayed(serviceConnectionTimeout, 5000L);
        }
    }

    /** Uses a browser-controlled Custom Tab if the provider cannot establish a TWA session. */
    private void launchBrowserFallback() {
        mainHandler.removeCallbacks(serviceConnectionTimeout);
        if (launchStarted || isFinishing()) {
            return;
        }
        launchStarted = true;

        try {
            new CustomTabsIntent.Builder().build().launchUrl(this, CARDIO_AI_URL);
        } catch (ActivityNotFoundException e) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, CARDIO_AI_URL));
            } catch (ActivityNotFoundException noBrowserAvailable) {
                Toast.makeText(this, R.string.browser_unavailable, Toast.LENGTH_LONG).show();
            }
        }
        finish();
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacks(serviceConnectionTimeout);
        if (serviceBound && serviceConnection != null) {
            unbindService(serviceConnection);
            serviceBound = false;
        }
        super.onDestroy();
    }
}
