package com.chess.replicated.rn.audio

import android.content.Context
import android.media.MediaPlayer
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.util.Locale
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

class BotSpeechSpeaker(context: Context) {
    private val appContext = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val audioCacheDir = File(appContext.filesDir, "speech_audio").apply { mkdirs() }
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(2000, TimeUnit.MILLISECONDS)
        .readTimeout(4000, TimeUnit.MILLISECONDS)
        .build()

    private var tts: TextToSpeech? = null
    private var ready = false
    private var pendingText: String? = null
    private var pendingPitch: Float = 1.0f
    private var pendingRate: Float = 1.04f

    private var activePlayer: MediaPlayer? = null
    private var activeScheduler: VisemeScheduler? = null
    private var playbackJob: Job? = null
    private var fallbackMouthJob: Job? = null
    private val utteranceCounter = AtomicLong(0L)

    private val _isSpeaking = MutableStateFlow(false)
    val isSpeaking: StateFlow<Boolean> = _isSpeaking.asStateFlow()

    private val _activeViseme = MutableStateFlow<String?>(null)
    val activeViseme: StateFlow<String?> = _activeViseme.asStateFlow()

    @Volatile
    var enabled: Boolean = true

    init {
        tts = TextToSpeech(appContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts?.language = Locale.US
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {
                        _isSpeaking.value = true
                    }

                    override fun onDone(utteranceId: String?) {
                        finishLipSync()
                    }

                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        finishLipSync()
                    }

                    override fun onError(utteranceId: String?, errorCode: Int) {
                        finishLipSync()
                    }

                    override fun onRangeStart(utteranceId: String?, start: Int, end: Int, frame: Int) {
                        val word = pendingText?.let { t ->
                            val s = start.coerceIn(0, t.length)
                            val e = end.coerceIn(s, t.length)
                            t.substring(s, e)
                        }.orEmpty()
                        _activeViseme.value = visemeForWord(word).triggerName
                    }
                })
                ready = true
                val pending = pendingText
                if (pending != null && enabled) {
                    speakTtsWithCadence(pending, pendingPitch, pendingRate)
                    pendingText = null
                }
            }
        }
    }

    fun speak(
        text: String,
        pitch: Float = 1.0f,
        rate: Float = 1.04f,
        voiceId: String? = null,
        audioUrlHash: String? = null,
        locale: String = "en-US",
    ) {
        if (!enabled || text.isBlank()) return
        stop()
        playbackJob = scope.launch {
            val cleanText = text.trim()
            val playedCdn = if (!voiceId.isNullOrBlank()) {
                tryPlayRemoteSpeech(
                    text = cleanText,
                    voiceId = voiceId,
                    locale = locale,
                    audioHashOverride = audioUrlHash,
                )
            } else {
                false
            }
            if (!playedCdn && enabled) {
                if (!ready) {
                    pendingText = cleanText
                    pendingPitch = pitch
                    pendingRate = rate
                    return@launch
                }
                speakTtsWithCadence(cleanText, pitch, rate)
            }
        }
    }

    fun stop() {
        pendingText = null
        playbackJob?.cancel()
        playbackJob = null
        fallbackMouthJob?.cancel()
        fallbackMouthJob = null
        activeScheduler?.stop()
        activeScheduler = null
        runCatching {
            activePlayer?.stop()
            activePlayer?.release()
        }
        activePlayer = null
        if (ready) {
            runCatching { tts?.stop() }
        }
        _isSpeaking.value = false
        _activeViseme.value = null
    }

    fun shutdown() {
        stop()
        runCatching { tts?.shutdown() }
        tts = null
        ready = false
    }

    private suspend fun tryPlayRemoteSpeech(
        text: String,
        voiceId: String,
        locale: String,
        audioHashOverride: String?,
    ): Boolean {
        val hash = audioHashOverride?.takeIf { it.isNotBlank() } ?: SpeechUrlAndVisemeParser.sha256Hex(text)
        val mp3File = File(audioCacheDir, "${voiceId}_${locale}_$hash.mp3")
        val visemeFile = File(audioCacheDir, "${voiceId}_${locale}_$hash.viseme")

        val mp3Ok = withContext(Dispatchers.IO) {
            if (mp3File.exists() && mp3File.length() > 128) return@withContext true
            val url = SpeechUrlAndVisemeParser.mp3Url(voiceId, locale, text, audioHashOverride)
            val bytes = downloadBytes(url) ?: return@withContext false
            runCatching { mp3File.writeBytes(bytes); true }.getOrDefault(false)
        }
        if (!mp3Ok) return false

        val cues = withContext(Dispatchers.IO) {
            val visBytes = if (visemeFile.exists() && visemeFile.length() > 4) {
                runCatching { visemeFile.readBytes() }.getOrNull()
            } else {
                val url = SpeechUrlAndVisemeParser.visemeUrl(voiceId, locale, text, audioHashOverride)
                downloadBytes(url)?.also { downloaded -> runCatching { visemeFile.writeBytes(downloaded) } }
            }
            if (visBytes != null) runCatching { SpeechUrlAndVisemeParser.parseVisemeTrack(visBytes) }.getOrNull() else null
        }

        return runCatching {
            val player = MediaPlayer().apply {
                setDataSource(mp3File.absolutePath)
                prepare()
            }
            activePlayer = player
            _isSpeaking.value = true
            val scheduler = if (!cues.isNullOrEmpty()) {
                VisemeScheduler(player, cues) { viseme ->
                    _activeViseme.value = viseme.triggerName
                }.also { activeScheduler = it }
            } else {
                startPhonemeCadence(text, player.duration.toLong().coerceAtLeast(800L))
                null
            }
            player.setOnCompletionListener {
                activeScheduler?.stop()
                activeScheduler = null
                finishLipSync()
                runCatching { it.release() }
                if (activePlayer === it) activePlayer = null
            }
            player.setOnErrorListener { mp, _, _ ->
                activeScheduler?.stop()
                activeScheduler = null
                finishLipSync()
                runCatching { mp.release() }
                if (activePlayer === mp) activePlayer = null
                true
            }
            player.start()
            scheduler?.start()
            true
        }.getOrDefault(false)
    }

    private fun speakTtsWithCadence(text: String, pitch: Float, rate: Float) {
        val id = "cee_utt_${utteranceCounter.incrementAndGet()}"
        pendingText = text
        _isSpeaking.value = true
        val approxDurationMs = (text.length * 58L / rate.coerceAtLeast(0.5f)).toLong().coerceIn(600L, 9_000L)
        startPhonemeCadence(text, approxDurationMs)
        tts?.setPitch(pitch.coerceIn(0.6f, 1.4f))
        tts?.setSpeechRate(rate.coerceIn(0.75f, 1.35f))
        val params = Bundle().apply { putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, id) }
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, params, id)
    }

    private fun startPhonemeCadence(text: String, maxDurationMs: Long) {
        fallbackMouthJob?.cancel()
        val sequence = buildPhonemeSequence(text)
        fallbackMouthJob = scope.launch {
            val startTime = System.currentTimeMillis()
            var idx = 0
            while (isActive && _isSpeaking.value && (System.currentTimeMillis() - startTime) < maxDurationMs) {
                val v = sequence[idx % sequence.size]
                _activeViseme.value = v.triggerName
                idx++
                delay(105L)
            }
            if (_isSpeaking.value) {
                _activeViseme.value = Viseme.X.triggerName
            }
        }
    }

    private fun finishLipSync() {
        fallbackMouthJob?.cancel()
        fallbackMouthJob = null
        _activeViseme.value = Viseme.X.triggerName
        _isSpeaking.value = false
        scope.launch {
            delay(80L)
            if (!_isSpeaking.value) {
                _activeViseme.value = null
            }
        }
    }

    private fun downloadBytes(url: String): ByteArray? = runCatching {
        val req = Request.Builder().url(url).header("User-Agent", "Chesscom-Android/4.8").build()
        httpClient.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) return@use null
            resp.body?.bytes()
        }
    }.getOrNull()

    private fun visemeForWord(word: String): Viseme {
        val ch = word.firstOrNull { it.isLetter() }?.lowercaseChar() ?: return Viseme.X
        return visemeForChar(ch)
    }

    private fun buildPhonemeSequence(text: String): List<Viseme> {
        val list = ArrayList<Viseme>(text.length.coerceAtLeast(4))
        for (ch in text.lowercase()) {
            when {
                ch.isLetter() -> list += visemeForChar(ch)
                ch == ' ' || ch == ',' -> list += Viseme.X
                else -> Unit
            }
        }
        return if (list.isEmpty()) listOf(Viseme.D, Viseme.B, Viseme.X) else list
    }

    private fun visemeForChar(ch: Char): Viseme = when (ch) {
        'b', 'm', 'p' -> Viseme.A
        'k', 'g', 'r', 's', 't', 'z', 'd', 'n' -> Viseme.B
        'e', 'i' -> Viseme.C
        'a' -> Viseme.D
        'o' -> Viseme.E
        'u', 'w' -> Viseme.F
        'f', 'v' -> Viseme.G
        'l' -> Viseme.H
        else -> Viseme.C
    }
}
