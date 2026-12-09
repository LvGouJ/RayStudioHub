package com.raystudio.hub

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.view.View
import android.view.WindowInsets
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import java.io.ByteArrayInputStream
import java.util.concurrent.Executors

class MainActivity : ComponentActivity() {
    companion object {
        const val ORIGIN = "https://raystudiohub.local"
        const val HOME = "$ORIGIN/RayStudioHub/index.html"
        private const val MAX_EXPORT_BYTES = 24 * 1024 * 1024

        // URL parsing decodes once; reject encoded separators, double encoding,
        // traversal, user info, ports, empty segments and non-runtime roots.
        internal fun cleanPath(uri: Uri): String? {
            if (uri.scheme != "https" || uri.encodedAuthority != "raystudiohub.local") return null
            val encoded = uri.encodedPath ?: return null
            if (Regex("%(?:2f|5c|25)", RegexOption.IGNORE_CASE).containsMatchIn(encoded)) return null
            val decoded = Uri.decode(encoded)
            if (!decoded.startsWith("/") || !Regex("/[A-Za-z0-9_./-]+").matches(decoded)) return null
            val parts = decoded.drop(1).split('/')
            if (parts.any { it.isEmpty() || it == "." || it == ".." || it.startsWith(".") }) return null
            if (parts.first() !in setOf("MathAtelier", "ProsodyStudio", "SciFigLab", "AlgoTheater",
                    "FocusSanctuary", "StatLab", "SignalForge", "PaperCraft", "RayStudioHub")) return null
            if (parts.size < 2 || (parts[1] !in setOf("index.html", "styles.css", "favicon.svg", "src"))) return null
            if (parts[1] != "src" && parts.size != 2) return null
            if (parts.any { it in setOf("tests", "scripts", "README.md") }) return null
            return parts.joinToString("/")
        }

        private fun mime(path: String): String = when (path.substringAfterLast('.').lowercase()) {
            "html" -> "text/html"
            "css" -> "text/css"
            "js" -> "application/javascript"
            "json" -> "application/json"
            "svg" -> "image/svg+xml"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "wav" -> "audio/wav"
            "mp3" -> "audio/mpeg"
            else -> "application/octet-stream"
        }
    }

    private lateinit var webView: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingExport: ByteArray? = null
    private val io = Executors.newSingleThreadExecutor()

    private val openDocument = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val uris = if (result.resultCode == Activity.RESULT_OK) {
            val data = result.data
            val clip = data?.clipData
            if (clip != null) Array(clip.itemCount) { clip.getItemAt(it).uri }
            else data?.data?.let { arrayOf(it) }
        } else null
        fileCallback?.onReceiveValue(uris)
        fileCallback = null
    }

    private val saveDocument = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val bytes = pendingExport
        pendingExport = null
        val uri = result.data?.data
        if (result.resultCode == Activity.RESULT_OK && uri != null && bytes != null) {
            io.execute {
                try {
                    val output = contentResolver.openOutputStream(uri, "wt") ?: error("无法打开文件")
                    output.use { it.write(bytes) }
                    runOnUiThread { toast("已保存导出文件") }
                } catch (_: Exception) { runOnUiThread { toast("保存失败，请重新选择文件位置") } }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        setContentView(webView)
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
        else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        }
        webView.setOnApplyWindowInsetsListener { view, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val safe = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime())
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
            } else {
                @Suppress("DEPRECATION")
                view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop,
                    insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            }
            insets
        }
        webView.requestApplyInsets()
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true
            mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false)
        }
        webView.addJavascriptInterface(ExportBridge(), "RayNative")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                cleanPath(request.url) == null

            @Deprecated("Legacy WebView callback")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean = cleanPath(Uri.parse(url)) == null

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                val cleanPath = cleanPath(request.url)
                if (cleanPath == null || request.method != "GET") return blocked(403, "Forbidden")
                return try {
                    WebResourceResponse(mime(cleanPath), "UTF-8", 200, "OK", mapOf(
                        "X-Content-Type-Options" to "nosniff",
                        "Cache-Control" to "no-store",
                        "Content-Security-Policy" to "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src blob: data:; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'"
                    ), assets.open("web/$cleanPath"))
                } catch (_: Exception) { blocked(404, "Not Found") }
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (cleanPath(Uri.parse(url)) != null) view.evaluateJavascript(EXPORT_SCRIPT, null)
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*" // JSON providers may label backups as text/plain.
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                try { openDocument.launch(intent) }
                catch (_: Exception) {
                    fileCallback?.onReceiveValue(null)
                    fileCallback = null
                    toast("未找到文件选择器")
                }
                return true
            }
        }
        webView.setDownloadListener { url, _, _, _, _ ->
            if (url.startsWith("data:")) receiveExport(url, "RayStudioHub-export.json")
            else toast("请使用页面中的导出按钮保存本地文件")
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
        webView.loadUrl(HOME)
    }

    private fun blocked(status: Int, reason: String) = WebResourceResponse(
        "text/plain", "UTF-8", status, reason, emptyMap(), ByteArrayInputStream(reason.toByteArray(Charsets.UTF_8)))

    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_SHORT).show()

    inner class ExportBridge {
        @JavascriptInterface
        fun save(dataUrl: String, filename: String) {
            runOnUiThread {
                if (cleanPath(Uri.parse(webView.url ?: "")) != null) receiveExport(dataUrl, filename)
            }
        }
        @JavascriptInterface
        fun failed() { runOnUiThread { toast("导出失败或文件超过 24 MiB，请缩小内容后重试") } }
    }

    private fun receiveExport(dataUrl: String, filename: String) {
        if (pendingExport != null) { toast("请先完成当前保存操作"); return }
        if (dataUrl.length > MAX_EXPORT_BYTES * 4 / 3 + 1024) { toast("文件超过 24 MiB"); return }
        try {
            val comma = dataUrl.indexOf(',')
            require(comma in 5..256 && dataUrl.startsWith("data:"))
            val header = dataUrl.substring(5, comma)
            require(header.endsWith(";base64"))
            val bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT)
            require(bytes.size <= MAX_EXPORT_BYTES)
            val safeName = filename.substringAfterLast('/').substringAfterLast('\\')
                .replace(Regex("[^A-Za-z0-9_\\u4e00-\\u9fff. -]"), "_").take(120)
                .takeUnless { it.isBlank() || it.startsWith(".") } ?: "RayStudioHub-export.json"
            val extension = safeName.substringAfterLast('.').lowercase()
            val contentType = when (extension) {
                "json" -> "application/json"
                "md", "txt" -> "text/plain"
                "csv" -> "text/csv"
                "png" -> "image/png"
                "svg" -> "image/svg+xml"
                else -> "application/octet-stream"
            }
            pendingExport = bytes
            saveDocument.launch(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = contentType
                putExtra(Intent.EXTRA_TITLE, safeName)
            })
        } catch (_: Exception) {
            pendingExport = null
            toast("无法导出，请重试或检查系统文件选择器")
        }
    }

    override fun onDestroy() {
        fileCallback?.onReceiveValue(null)
        fileCallback = null
        pendingExport = null
        webView.removeJavascriptInterface("RayNative")
        webView.destroy()
        io.shutdown()
        super.onDestroy()
    }
}

// Kept in the shell: no changes to any workshop's frontend or tests.
private val EXPORT_SCRIPT = """
(function () {
  if (window.__rayExportInstalled) return;
  window.__rayExportInstalled = true;
  function save(a) {
    if (!a || !/^(blob:|data:)/.test(a.href)) return false;
    var name = a.download || 'RayStudioHub-export.json';
    fetch(a.href).then(function (r) { return r.blob(); }).then(function (blob) {
      if (blob.size > 24 * 1024 * 1024) throw new Error('size');
      var reader = new FileReader();
      reader.onload = function () { RayNative.save(String(reader.result), name); };
      reader.onerror = function () { RayNative.failed(); };
      reader.readAsDataURL(blob);
    }).catch(function () { RayNative.failed(); });
    return true;
  }
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!save(this)) return click.call(this);
  };
  document.addEventListener('click', function (event) {
    var a = event.target.closest ? event.target.closest('a') : null;
    if (save(a)) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
})();
""".trimIndent()
