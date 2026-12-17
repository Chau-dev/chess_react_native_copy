package com.chess.replicated.rn.cee

import android.content.Context
import android.util.Log
import com.chess.compengine.wrapper.JniCeeWrapper
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class CeeBotSpeechOutput(
    val text: String,
    val triggerLabel: String,
    val personality: String,
    val audioUrlHash: String?,
    val hintedMoveUci: String?,
    val rawJson: String?,
)

class CeeEngineClient(
    private val context: Context,
    private val speechAssetsRepo: SpeechAssetsRepository = SpeechAssetsRepository(context),
) {
    private val wrapper = JniCeeWrapper()
    private val sessionMutex = Mutex()
    private val loadedBots = HashSet<String>()
    private val loadedBooks = HashMap<String, String>()

    private var activeGameKey: String? = null
    private var syncedMoveCount: Int = 0
    private var currentGamePoint: Int = -1

    suspend fun ensureInitialized(): Boolean {
        if (!wrapper.isAvailable) return false
        return runCatching {
            val logPath = context.cacheDir.resolve("cee_engine.log").absolutePath
            wrapper.ensureInitialized(logFilePath = logPath)
        }.onFailure {
            Log.w(TAG, "CEE initialize failed: ${it.message}")
        }.getOrDefault(false)
    }

    suspend fun ensureBotLoaded(botUsername: String, bookName: String): Boolean = sessionMutex.withLock {
        if (!ensureInitialized()) return@withLock false
        if (bookName.isNotBlank() && !loadedBooks.containsKey(bookName)) {
            val bookFile = speechAssetsRepo.prepareOpeningBookFile(bookName)
            if (bookFile != null && wrapper.addArtifactFromFile(bookFile.absolutePath, "book_$bookName")) {
                loadedBooks[bookName] = "book_$bookName"
            }
        }
        if (loadedBots.contains(botUsername)) return@withLock true
        val b64 = speechAssetsRepo.loadBotSpeechBase64(botUsername) ?: return@withLock false
        val req = CeeProtoCodec.encodeLoadBotRequest(
            botName = botUsername,
            contentFormat = CeeBotContentFormat.BASE64,
            botContent = b64,
        )
        return@withLock runCatching {
            wrapper.executeFeature(-1, CeeFeatureId.LOAD_BOT, req, timeoutMs = 4_000L)
            loadedBots += botUsername
            true
        }.getOrDefault(false)
    }

    suspend fun fetchBotChat(
        botUsername: String,
        bookName: String,
        initialFen: String,
        uciMoves: List<String>,
    ): CeeBotSpeechOutput? {
        if (!ensureBotLoaded(botUsername, bookName)) return null
        return sessionMutex.withLock {
            runCatching {
                val gameKey = "$initialFen|${uciMoves.firstOrNull().orEmpty()}"
                if (currentGamePoint <= 0 || activeGameKey != gameKey || uciMoves.size < syncedMoveCount) {
                    if (currentGamePoint > 0) wrapper.disposeGame(currentGamePoint)
                    val newGameBytes = wrapper.executeFeature(
                        gamePointHandle = -1,
                        featureId = CeeFeatureId.NEW_GAME,
                        requestBytes = CeeProtoCodec.encodeNewGameRequest(initialFen, uciMoves),
                    )
                    val gp = CeeProtoCodec.decodeNewGameLastPoint(newGameBytes) ?: return@runCatching null
                    currentGamePoint = gp
                    activeGameKey = gameKey
                    syncedMoveCount = uciMoves.size
                } else if (uciMoves.size > syncedMoveCount) {
                    val delta = uciMoves.subList(syncedMoveCount, uciMoves.size)
                    val makeMovesBytes = wrapper.executeFeature(
                        gamePointHandle = currentGamePoint,
                        featureId = CeeFeatureId.MAKE_MOVES,
                        requestBytes = CeeProtoCodec.encodeMakeMovesRequest(delta, isPlayedLine = true),
                    )
                    val gp = CeeProtoCodec.decodeMakeMovesLastPoint(makeMovesBytes) ?: currentGamePoint
                    currentGamePoint = gp
                    syncedMoveCount = uciMoves.size
                }

                val chatBytes = wrapper.executeFeature(
                    gamePointHandle = currentGamePoint,
                    featureId = CeeFeatureId.GET_BOT_CHAT,
                    requestBytes = CeeProtoCodec.encodeGetBotChatRequest(botUsername),
                )
                val decoded = CeeProtoCodec.decodeGetBotChatResponse(chatBytes)
                val speechText = decoded.speech?.fullText.orEmpty()
                if (speechText.isBlank()) return@runCatching null
                val audioHash = decoded.speech?.sentences?.firstOrNull { it.audioUrlHash.isNotBlank() }?.audioUrlHash
                CeeBotSpeechOutput(
                    text = speechText,
                    triggerLabel = decoded.triggerInfo?.label.orEmpty().ifBlank { "SPEECH_TRIGGER_LABEL_MOVE" },
                    personality = decoded.triggerInfo?.personality.orEmpty(),
                    audioUrlHash = audioHash,
                    hintedMoveUci = decoded.hintedMoveUci,
                    rawJson = decoded.rawJson,
                )
            }.onFailure {
                if (currentGamePoint > 0) {
                    wrapper.disposeGame(currentGamePoint)
                    currentGamePoint = -1
                    syncedMoveCount = 0
                }
            }.getOrNull()
        }
    }

    suspend fun computeBotMoveUci(
        rating: Int,
        bookName: String,
        initialFen: String,
        uciMoves: List<String>,
    ): String? = sessionMutex.withLock {
        if (!ensureInitialized()) return@withLock null
        return@withLock runCatching {
            if (bookName.isNotBlank() && !loadedBooks.containsKey(bookName)) {
                val bookFile = speechAssetsRepo.prepareOpeningBookFile(bookName)
                if (bookFile != null && wrapper.addArtifactFromFile(bookFile.absolutePath, "book_$bookName")) {
                    loadedBooks[bookName] = "book_$bookName"
                }
            }
            val newGameBytes = wrapper.executeFeature(
                gamePointHandle = -1,
                featureId = CeeFeatureId.NEW_GAME,
                requestBytes = CeeProtoCodec.encodeNewGameRequest(initialFen, uciMoves),
            )
            val gp = CeeProtoCodec.decodeNewGameLastPoint(newGameBytes) ?: return@runCatching null
            try {
                val req = CeeProtoCodec.encodeGetBotMoveRequest(
                    rating = rating,
                    adaptive = false,
                    personalityValue = 1,
                    bookArtifactId = loadedBooks[bookName].orEmpty(),
                )
                val resp = wrapper.executeFeature(gp, CeeFeatureId.GET_BOT_MOVE, req, timeoutMs = 4_000L)
                val pair = CeeProtoCodec.decodeGetBotMoveResponse(resp) ?: return@runCatching null
                "${CeeProtoCodec.squareName(pair.first)}${CeeProtoCodec.squareName(pair.second)}"
            } finally {
                wrapper.disposeGame(gp)
            }
        }.getOrNull()
    }

    fun resetGame() {
        if (currentGamePoint > 0) {
            wrapper.disposeGame(currentGamePoint)
        }
        currentGamePoint = -1
        syncedMoveCount = 0
        activeGameKey = null
    }

    companion object {
        private const val TAG = "CeeEngineClient"
    }
}
