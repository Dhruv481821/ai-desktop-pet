package app.vercel.foxdesk_ai;

import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    private FrameLayout preloaderOverlay;
    private ProgressBar progressBar;
    private TextView statusText;
    private Button retryButton;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        attachPreloaderOverlay();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setJavaScriptEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);

            this.bridge.setWebViewClient(new BridgeWebViewClient(this.bridge) {
                @Override
                public void onPageFinished(WebView view, String url) {
                    super.onPageFinished(view, url);
                    hidePreloader();
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    super.onReceivedError(view, request, error);
                    if (request != null && request.isForMainFrame()) {
                        showOfflineRetry();
                    }
                }
            });
        }
    }

    private void attachPreloaderOverlay() {
        FrameLayout root = findViewById(android.R.id.content);
        if (root == null) return;

        preloaderOverlay = new FrameLayout(this);
        preloaderOverlay.setBackgroundColor(Color.parseColor("#090d1a"));

        LinearLayout centerBox = new LinearLayout(this);
        centerBox.setOrientation(LinearLayout.VERTICAL);
        centerBox.setGravity(Gravity.CENTER);
        centerBox.setPadding(48, 48, 48, 48);

        TextView title = new TextView(this);
        title.setText("FoxPet AI");
        title.setTextColor(Color.WHITE);
        title.setTextSize(26f);
        title.setGravity(Gravity.CENTER);
        centerBox.addView(title);

        statusText = new TextView(this);
        statusText.setText("Loading your companion...");
        statusText.setTextColor(Color.parseColor("#94a3b8"));
        statusText.setTextSize(13f);
        statusText.setGravity(Gravity.CENTER);
        statusText.setPadding(0, 12, 0, 32);
        centerBox.addView(statusText);

        progressBar = new ProgressBar(this);
        progressBar.setIndeterminate(true);
        centerBox.addView(progressBar);

        retryButton = new Button(this);
        retryButton.setText("Retry");
        retryButton.setVisibility(View.GONE);
        retryButton.setOnClickListener(v -> {
            retryButton.setVisibility(View.GONE);
            progressBar.setVisibility(View.VISIBLE);
            statusText.setText("Loading your companion...");
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().reload();
            }
        });
        centerBox.addView(retryButton);

        FrameLayout.LayoutParams boxParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
        );
        preloaderOverlay.addView(centerBox, boxParams);

        root.addView(preloaderOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Failsafe: never leave preloader stuck past 6 seconds
        preloaderOverlay.postDelayed(this::hidePreloader, 6000);
    }

    private void hidePreloader() {
        if (preloaderOverlay == null || preloaderOverlay.getVisibility() != View.VISIBLE) return;
        preloaderOverlay.animate()
                .alpha(0f)
                .setDuration(220)
                .withEndAction(() -> preloaderOverlay.setVisibility(View.GONE))
                .start();
    }

    private void showOfflineRetry() {
        if (preloaderOverlay == null) return;
        preloaderOverlay.setAlpha(1f);
        preloaderOverlay.setVisibility(View.VISIBLE);
        if (progressBar != null) progressBar.setVisibility(View.GONE);
        if (statusText != null) statusText.setText("Connection issue. Check internet & retry.");
        if (retryButton != null) retryButton.setVisibility(View.VISIBLE);
    }
}
