package com.chess.replicated.rn.cee

import android.content.Context
import android.util.Base64
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.util.concurrent.TimeUnit

class SpeechAssetsRepository(private val context: Context) {
    private val cacheDir: File by lazy {
        File(context.filesDir, "speech_assets").apply { mkdirs() }
    }
    private val booksDir: File by lazy {
        File(context.filesDir, "opening_books").apply { mkdirs() }
    }

    private val client: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(1500, TimeUnit.MILLISECONDS)
            .readTimeout(1500, TimeUnit.MILLISECONDS)
            .build()
    }

    suspend fun loadBotSpeechBase64(
        botUsername: String,
        preferredLocale: String = "en_US",
    ): String? = withContext(Dispatchers.IO) {
        if (botUsername.isBlank()) return@withContext null
        val locales = listOf(preferredLocale, "en_US", "en").distinct()
        for (locale in locales) {
            val cachedFile = File(cacheDir, "${safeFileName(botUsername)}_$locale.b64")
            if (cachedFile.exists() && cachedFile.length() > 16) {
                val content = runCatching { cachedFile.readText(Charsets.UTF_8).trim() }.getOrNull()
                if (isValidBase64Asset(content)) return@withContext content
            }
            val downloaded = fetchFromCdn(botUsername, locale)
            if (isValidBase64Asset(downloaded)) {
                runCatching { cachedFile.writeText(downloaded!!, Charsets.UTF_8) }
                return@withContext downloaded
            }
        }
        null
    }

    fun prepareOpeningBookFile(bookName: String): File? {
        val candidates = listOf(bookName, "balanced", "beginner")
            .map { it.removeSuffix(".bin").trim() }
            .filter { it.isNotEmpty() }
            .distinct()
        for (name in candidates) {
            val target = File(booksDir, "$name.bin")
            if (target.exists() && target.length() >= 96L) return target
            val assetPath = "opening_books/$name.bin"
            val copied = runCatching {
                context.assets.open(assetPath).use { input ->
                    target.outputStream().use { output -> input.copyTo(output) }
                }
                target
            }.getOrNull()
            if (copied != null && copied.length() >= 96L) return copied
        }
        return null
    }

    private fun fetchFromCdn(botUsername: String, locale: String): String? {
        val url = "https://speech-assets.chess.com/encrypted/$botUsername/$locale"
        return runCatching {
            val req = Request.Builder()
                .url(url)
                .header("User-Agent", "Chesscom-Android/4.8")
                .build()
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    Log.d(TAG, "CDN HTTP ${resp.code} for $url")
                    return@use null
                }
                resp.body?.string()?.trim()
            }
        }.getOrNull()
    }

    private fun isValidBase64Asset(payload: String?): Boolean {
        if (payload.isNullOrBlank() || payload.length < 16) return false
        return runCatching {
            val decoded = Base64.decode(payload, Base64.DEFAULT)
            decoded.isNotEmpty()
        }.getOrDefault(false)
    }

    private fun safeFileName(value: String): String =
        value.replace(Regex("[^A-Za-z0-9._-]"), "_")

    companion object {
        private const val TAG = "SpeechAssetsRepo"
    }
}
