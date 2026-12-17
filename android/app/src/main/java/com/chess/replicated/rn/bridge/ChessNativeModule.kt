package com.chess.replicated.rn.bridge

import com.chess.replicated.rn.R
import com.chess.replicated.rn.audio.BotSpeechSpeaker
import com.chess.replicated.rn.audio.ChessSoundPool
import com.chess.replicated.rn.cee.BotPhraseList
import com.chess.replicated.rn.cee.CeeEngineClient
import com.chess.replicated.rn.cee.CeeProtoCodec
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

class ChessNativeModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext),
    LifecycleEventListener {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val soundPool by lazy { ChessSoundPool(reactContext) }
    private val speaker by lazy { BotSpeechSpeaker(reactContext) }
    private val ceeClient by lazy { CeeEngineClient(reactContext) }
    private var speechObserverStarted = false

    @Volatile
    private var cachedBotsJson: String? = null

    init {
        reactContext.addLifecycleEventListener(this)
    }

    override fun getName(): String = "ChessNative"

    @ReactMethod
    fun startSpeechEvents() {
        if (speechObserverStarted) return
        speechObserverStarted = true
        scope.launch {
            combine(speaker.isSpeaking, speaker.activeViseme) { speaking, viseme ->
                speaking to viseme
            }.collect { (speaking, viseme) ->
                if (reactContext.hasActiveReactInstance()) {
                    val map = Arguments.createMap().apply {
                        putBoolean("isSpeaking", speaking)
                        if (viseme != null) putString("activeViseme", viseme) else putNull("activeViseme")
                    }
                    reactContext
                        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                        .emit("ChessSpeechState", map)
                }
            }
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {
        startSpeechEvents()
    }

    @ReactMethod
    fun removeListeners(count: Int) {
    }

    @ReactMethod
    fun playSfx(name: String) {
        soundPool.playByName(name)
    }

    @ReactMethod
    fun setSoundEnabled(enabled: Boolean) {
        soundPool.enabled = enabled
    }

    @ReactMethod
    fun setVoiceEnabled(enabled: Boolean) {
        speaker.enabled = enabled
        if (!enabled) speaker.stop()
    }

    @ReactMethod
    fun speak(
        text: String,
        pitch: Double,
        rate: Double,
        voiceId: String?,
        audioUrlHash: String?,
        locale: String?,
    ) {
        startSpeechEvents()
        speaker.speak(
            text = text,
            pitch = pitch.toFloat(),
            rate = rate.toFloat(),
            voiceId = voiceId,
            audioUrlHash = audioUrlHash,
            locale = locale ?: "en-US",
        )
    }

    @ReactMethod
    fun stopSpeech() {
        speaker.stop()
    }

    @ReactMethod
    fun resetCeeGame() {
        ceeClient.resetGame()
    }

    @ReactMethod
    fun computeBotMoveUci(
        rating: Int,
        bookName: String,
        initialFen: String,
        movesUci: ReadableArray,
        promise: Promise,
    ) {
        val list = readableArrayToStrings(movesUci)
        scope.launch {
            val uci = ceeClient.computeBotMoveUci(rating, bookName, initialFen, list)
            promise.resolve(uci)
        }
    }

    @ReactMethod
    fun fetchBotChat(
        botUsername: String,
        bookName: String,
        initialFen: String,
        movesUci: ReadableArray,
        promise: Promise,
    ) {
        val list = readableArrayToStrings(movesUci)
        scope.launch {
            val result = ceeClient.fetchBotChat(botUsername, bookName, initialFen, list)
            if (result == null) {
                promise.resolve(null)
            } else {
                val json = JSONObject().apply {
                    put("text", result.text)
                    put("triggerLabel", result.triggerLabel)
                    put("personality", result.personality)
                    put("audioUrlHash", result.audioUrlHash ?: JSONObject.NULL)
                    put("hintedMoveUci", result.hintedMoveUci ?: JSONObject.NULL)
                    put("rawJson", result.rawJson ?: JSONObject.NULL)
                }
                promise.resolve(json.toString())
            }
        }
    }

    @ReactMethod
    fun getOfficialBotsJson(promise: Promise) {
        cachedBotsJson?.let {
            promise.resolve(it)
            return
        }
        scope.launch(Dispatchers.IO) {
            runCatching {
                val avatarFiles = runCatching {
                    reactContext.assets.list("bots_avatars")?.toList().orEmpty()
                }.getOrDefault(emptyList())
                val avatarById = HashMap<String, String>(avatarFiles.size)
                for (file in avatarFiles) {
                    val idx = file.indexOf('-')
                    if (idx >= 0 && file.endsWith(".png")) {
                        val idPart = file.substring(idx + 1, file.length - 4)
                        avatarById[idPart] = "bots_avatars/$file"
                    }
                }
                val parsedGroups = reactContext.resources.openRawResource(R.raw.bot_groups).use { input ->
                    CeeProtoCodec.parseBotGroups(input)
                }
                val seenUsernames = HashSet<String>()
                val outArray = JSONArray()
                for (group in parsedGroups) {
                    for (entry in group.bots) {
                        if (!entry.enabled || entry.username.isBlank()) continue
                        if (!seenUsernames.add(entry.username.lowercase())) continue
                        val elo = entry.rating.coerceIn(100, 3400)
                        val (depth, randomnessCp) = when {
                            elo < 500 -> 1 to 260
                            elo < 950 -> 2 to 130
                            elo < 1500 -> 3 to 45
                            elo < 2000 -> 3 to 12
                            else -> 4 to 0
                        }
                        val fallbackAvatar = when {
                            entry.username.startsWith("Martin", ignoreCase = true) -> "bot_novice"
                            entry.username.startsWith("Jimmy", ignoreCase = true) -> "bot_jimmy"
                            entry.username.startsWith("Wendy", ignoreCase = true) -> "bot_wendy"
                            entry.username.startsWith("Antonio", ignoreCase = true) -> "bot_antonio"
                            entry.username.startsWith("David", ignoreCase = true) -> "bot_david"
                            entry.username.startsWith("Danny", ignoreCase = true) -> "bot_danny"
                            elo < 500 -> "bot_novice"
                            elo < 1100 -> "bot_jimmy"
                            elo < 1650 -> "bot_wendy"
                            elo < 2000 -> "bot_antonio"
                            else -> "bot_danny"
                        }
                        val obj = JSONObject().apply {
                            put("id", entry.id.ifBlank { entry.username.lowercase() })
                            put("name", entry.name)
                            put("elo", elo)
                            put("tagline", entry.description.ifBlank { "${group.name} ($elo)" })
                            put("avatarName", fallbackAvatar)
                            put("depth", depth)
                            put("randomnessCp", randomnessCp)
                            put("username", entry.username)
                            put("groupName", group.name)
                            put("book", entry.book.ifBlank { entry.bookFallback.ifBlank { "balanced" } })
                            put("avatarAssetPath", avatarById[entry.id] ?: JSONObject.NULL)
                            put("isV2", entry.isV2)
                            put("phraseList", phraseListToJson(entry.phraseList))
                        }
                        outArray.put(obj)
                    }
                }
                val jsonStr = outArray.toString()
                cachedBotsJson = jsonStr
                promise.resolve(jsonStr)
            }.onFailure {
                promise.reject("BOT_CATALOG_ERR", it.message, it)
            }
        }
    }

    private fun phraseListToJson(p: BotPhraseList): JSONObject = JSONObject().apply {
        fun putOpt(k: String, v: String?) {
            if (!v.isNullOrBlank()) put(k, v)
        }
        putOpt("greeting", p.greeting)
        putOpt("won", p.won)
        putOpt("lost", p.lost)
        putOpt("draw", p.draw)
        putOpt("winning", p.winning)
        putOpt("losing", p.losing)
        putOpt("givingCheck", p.givingCheck)
        putOpt("beingChecked", p.beingChecked)
        putOpt("capturingQueen", p.capturingQueen)
        putOpt("queenCaptured", p.queenCaptured)
        putOpt("promotingPawn", p.promotingPawn)
        putOpt("playerPawnPromote", p.playerPawnPromote)
        putOpt("firstCapture", p.firstCapture)
        putOpt("threatening", p.threatening)
        putOpt("threatened", p.threatened)
        putOpt("computerHasMateInX", p.computerHasMateInX)
        putOpt("playerHasMateInX", p.playerHasMateInX)
        putOpt("random", p.random)
        putOpt("openingE4", p.openingE4)
        putOpt("openingD4", p.openingD4)
        putOpt("openingC4English", p.openingC4English)
        putOpt("openingNf3", p.openingNf3)
        putOpt("openingE4E5", p.openingE4E5)
        putOpt("openingSicilian", p.openingSicilian)
        putOpt("openingCaroKann", p.openingCaroKann)
        putOpt("openingFrench", p.openingFrench)
        putOpt("openingIndian", p.openingIndian)
        putOpt("openingQueensGambit", p.openingQueensGambit)
        putOpt("openingOther", p.openingOther)
        putOpt("userSpendsMoreThan15SecondsOnAMove", p.userSpendsMoreThan15SecondsOnAMove)
        putOpt("userSpendsMoreThan1MinuteOnAMove", p.userSpendsMoreThan1MinuteOnAMove)
        putOpt("userSpendsMoreThan3MinutesOnMove", p.userSpendsMoreThan3MinutesOnMove)
        putOpt("rPEndgameReached", p.rPEndgameReached)
        putOpt("kPEndgameReached", p.kPEndgameReached)
        putOpt("gameReachedMove40", p.gameReachedMove40)
        putOpt("gameReachedMove100", p.gameReachedMove100)
        putOpt("rematchIfUserHasPlayedBefore", p.rematchIfUserHasPlayedBefore)
        putOpt("heavyPieceEndgameReached", p.heavyPieceEndgameReached)
        putOpt("minorPieceEndgameReached", p.minorPieceEndgameReached)
    }

    private fun readableArrayToStrings(array: ReadableArray): List<String> {
        val list = ArrayList<String>(array.size())
        for (i in 0 until array.size()) {
            array.getString(i)?.let { list += it }
        }
        return list
    }

    override fun onHostResume() {}

    override fun onHostPause() {
        speaker.stop()
    }

    override fun onHostDestroy() {
        speaker.shutdown()
        soundPool.release()
        scope.cancel()
    }

    override fun invalidate() {
        speaker.shutdown()
        soundPool.release()
        scope.cancel()
        super.invalidate()
    }
}
