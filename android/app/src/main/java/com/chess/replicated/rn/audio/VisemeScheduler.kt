package com.chess.replicated.rn.audio

import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import android.view.Choreographer
import java.security.MessageDigest

enum class Viseme(val code: Int, val triggerName: String) {
    A(1, "visemeA"),
    B(2, "visemeB"),
    C(3, "visemeC"),
    D(4, "visemeD"),
    E(5, "visemeE"),
    F(6, "visemeF"),
    G(7, "visemeG"),
    H(8, "visemeH"),
    X(9, "visemeX");

    companion object {
        fun fromCode(code: Int): Viseme? = entries.firstOrNull { it.code == code }
    }
}

data class VisemeCue(
    val timeMs: Int,
    val viseme: Viseme,
)

object SpeechUrlAndVisemeParser {
    const val DEFAULT_BASE_URL = "https://text-and-audio.chess.com"

    fun sha256Hex(text: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    fun buildBaseTrackUrl(
        voiceId: String,
        locale: String,
        text: String,
        audioHashOverride: String? = null,
        baseUrl: String = DEFAULT_BASE_URL,
    ): String {
        val hash = audioHashOverride?.takeIf { it.isNotBlank() } ?: sha256Hex(text)
        return "$baseUrl/prod/released/$voiceId/$locale/$hash"
    }

    fun mp3Url(
        voiceId: String,
        locale: String,
        text: String,
        audioHashOverride: String? = null,
        baseUrl: String = DEFAULT_BASE_URL,
    ): String = "${buildBaseTrackUrl(voiceId, locale, text, audioHashOverride, baseUrl)}.mp3"

    fun visemeUrl(
        voiceId: String,
        locale: String,
        text: String,
        audioHashOverride: String? = null,
        baseUrl: String = DEFAULT_BASE_URL,
    ): String = "${buildBaseTrackUrl(voiceId, locale, text, audioHashOverride, baseUrl)}.viseme"

    fun parseVisemeTrack(jsonBytes: ByteArray): List<VisemeCue> {
        val raw = jsonBytes.toString(Charsets.UTF_8).trim()
        require(raw.isNotEmpty() && raw.startsWith('[')) { "Empty or invalid viseme track" }
        val pairRegex = Regex("\\[\\s*(-?\\d+)\\s*,\\s*(-?\\d+)\\s*]")
        val cues = ArrayList<VisemeCue>()
        for (match in pairRegex.findAll(raw)) {
            val code = match.groupValues[1].toInt()
            val timeMs = match.groupValues[2].toInt()
            val viseme = Viseme.fromCode(code) ?: throw IllegalArgumentException("Unknown viseme code: $code")
            cues += VisemeCue(timeMs = timeMs, viseme = viseme)
        }
        require(cues.isNotEmpty()) { "No viseme cues" }
        require(cues.first().timeMs == 0) { "First cue must start at 0ms" }
        for (i in 1 until cues.size) {
            require(cues[i].timeMs >= cues[i - 1].timeMs) { "Non-monotonic viseme timestamps" }
        }
        return cues
    }
}

class VisemeScheduler(
    private val player: MediaPlayer,
    private val track: List<VisemeCue>,
    private val latencyMs: Double = 40.0,
    private val onViseme: (Viseme) -> Unit,
) : Choreographer.FrameCallback {

    private val mainHandler = Handler(Looper.getMainLooper())
    private var nextIndex = 0
    private var running = false

    fun start() {
        mainHandler.post {
            if (running || track.isEmpty()) return@post
            running = true
            nextIndex = 0
            Choreographer.getInstance().postFrameCallback(this)
        }
    }

    fun stop() {
        mainHandler.post {
            running = false
            Choreographer.getInstance().removeFrameCallback(this)
        }
    }

    override fun doFrame(frameTimeNanos: Long) {
        if (!running) return
        val clockMs = runCatching {
            if (player.isPlaying) player.currentPosition else -1
        }.getOrDefault(-1)
        if (clockMs < 0) {
            running = false
            return
        }
        val effectiveMs = (33.0 - latencyMs) + clockMs.toDouble()
        var latestCue: VisemeCue? = null
        while (nextIndex < track.size && track[nextIndex].timeMs.toDouble() <= effectiveMs) {
            latestCue = track[nextIndex]
            nextIndex++
        }
        if (latestCue != null) {
            onViseme(latestCue.viseme)
        }
        if (nextIndex < track.size) {
            Choreographer.getInstance().postFrameCallback(this)
        } else {
            running = false
        }
    }
}
