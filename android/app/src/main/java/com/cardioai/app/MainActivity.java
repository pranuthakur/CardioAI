package com.cardioai.app;

import android.os.Bundle;
import android.net.Uri;
import com.getcapacitor.BridgeActivity;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (savedInstanceState == null) {
            new TrustedWebActivityIntentBuilder(Uri.parse("https://cardio-ai-omega.vercel.app/"))
                .build(null)
                .launchTrustedWebActivity(this);
            finish();
        }
    }
}
