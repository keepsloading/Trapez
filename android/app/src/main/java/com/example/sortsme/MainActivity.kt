package com.example.sortsme

import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import android.widget.FrameLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.example.sortsme.bridge.AndroidSortsMeBridge

class MainActivity : ComponentActivity() {

    companion object {
        private const val TAG = "SortsMeMainActivity"
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val ASSET_BASE = "dist/public"
    }

    private lateinit var webView: WebView
    private val transactionReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            // Signal live React UI to refresh data
            webView.evaluateJavascript("window.dispatchEvent(new Event('sorts-me-update'));", null)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Enable debugging for WebView inspection
        WebView.setWebContentsDebuggingEnabled(true)

        // Set status bar and navigation bar to #00011B
        val bgColor = Color.parseColor("#00011B")
        window.statusBarColor = bgColor
        window.navigationBarColor = bgColor
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        val rootLayout = FrameLayout(this).apply {
            setBackgroundColor(bgColor)
        }

        ViewCompat.setOnApplyWindowInsetsListener(rootLayout) { view, windowInsets ->
            val topInset = windowInsets.getInsets(
                WindowInsetsCompat.Type.statusBars() or WindowInsetsCompat.Type.displayCutout()
            ).top
            val imeBottom = windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom
            val navBottom = windowInsets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom
            val bottomInset = maxOf(imeBottom, navBottom)

            view.setPadding(0, topInset, 0, bottomInset)
            windowInsets
        }

        webView = WebView(this).apply {
            setBackgroundColor(bgColor)
            overScrollMode = View.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = true
                allowContentAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            }

            // Expose native bridge
            addJavascriptInterface(AndroidSortsMeBridge(this@MainActivity), "AndroidSortsMe")

            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                    Log.d("SortsMeWeb", "${consoleMessage?.message()} -- From line ${consoleMessage?.lineNumber()} of ${consoleMessage?.sourceId()}")
                    return true
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    return false
                }

                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val url = request?.url ?: return null
                    if (url.host.equals(APP_HOST, ignoreCase = true)) {
                        val rawPath = url.path ?: "/index.html"
                        val path = if (rawPath.isEmpty() || rawPath == "/") "/index.html" else rawPath
                        val cleanPath = path.removePrefix("/")
                        val assetPath = "$ASSET_BASE/$cleanPath"

                        try {
                            val stream = assets.open(assetPath)
                            val mimeType = getMimeType(assetPath)
                            val encoding = if (mimeType.startsWith("text/") || mimeType == "application/javascript" || mimeType == "application/json") "utf-8" else null
                            val headers = mapOf(
                                "Access-Control-Allow-Origin" to "*",
                                "Access-Control-Allow-Methods" to "GET, OPTIONS",
                                "Access-Control-Allow-Headers" to "*",
                                "Cache-Control" to "no-cache"
                            )
                            return WebResourceResponse(mimeType, encoding, 200, "OK", headers, stream)
                        } catch (e: Exception) {
                            // SPA route fallback: serve index.html for extensionless or HTML routes
                            if (!cleanPath.contains(".") || cleanPath.endsWith(".html")) {
                                try {
                                    val stream = assets.open("$ASSET_BASE/index.html")
                                    val headers = mapOf(
                                        "Access-Control-Allow-Origin" to "*",
                                        "Cache-Control" to "no-cache"
                                    )
                                    return WebResourceResponse("text/html", "utf-8", 200, "OK", headers, stream)
                                } catch (err: Exception) {
                                    Log.e(TAG, "Failed to load fallback index.html", err)
                                }
                            }
                            Log.w(TAG, "Asset not found: $assetPath for URL: $url")
                        }
                    }
                    return super.shouldInterceptRequest(view, request)
                }

                override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                    super.onReceivedError(view, request, error)
                    Log.e(TAG, "WebView error: ${error?.description} on ${request?.url}")
                }
            }
        }

        rootLayout.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootLayout)
        ViewCompat.requestApplyInsets(rootLayout)

        // Load securely via virtual HTTPS host served directly from local assets
        webView.loadUrl("https://$APP_HOST/index.html")

        // Modern OnBackPressedDispatcher
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        // Register for real-time notification events
        val filter = IntentFilter(SortsMeNotificationListener.ACTION_NEW_TRANSACTION)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(transactionReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(transactionReceiver, filter)
        }

        // Request notification permission for Android 13+ (budget alerts)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 101)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        com.example.sortsme.engine.BudgetAlertHelper.checkAndTriggerBudgetAlert(this)
    }

    private fun getMimeType(path: String): String {
        return when {
            path.endsWith(".html", ignoreCase = true) -> "text/html"
            path.endsWith(".js", ignoreCase = true) || path.endsWith(".mjs", ignoreCase = true) -> "application/javascript"
            path.endsWith(".css", ignoreCase = true) -> "text/css"
            path.endsWith(".svg", ignoreCase = true) -> "image/svg+xml"
            path.endsWith(".png", ignoreCase = true) -> "image/png"
            path.endsWith(".jpg", ignoreCase = true) || path.endsWith(".jpeg", ignoreCase = true) -> "image/jpeg"
            path.endsWith(".webp", ignoreCase = true) -> "image/webp"
            path.endsWith(".ico", ignoreCase = true) -> "image/x-icon"
            path.endsWith(".json", ignoreCase = true) -> "application/json"
            path.endsWith(".ttf", ignoreCase = true) -> "font/ttf"
            path.endsWith(".woff", ignoreCase = true) -> "font/woff"
            path.endsWith(".woff2", ignoreCase = true) -> "font/woff2"
            path.endsWith(".xml", ignoreCase = true) -> "application/xml"
            else -> "application/octet-stream"
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        try {
            unregisterReceiver(transactionReceiver)
        } catch (e: Exception) {
            // Receiver not registered
        }
    }
}
