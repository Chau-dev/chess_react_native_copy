package com.chess.replicated.rn.cee

import java.io.ByteArrayOutputStream
import java.io.InputStream

object CeeFeatureId {
    const val GET_BOT_CHAT = 8
    const val GET_BOT_MOVE = 9
    const val LOAD_BOT = 21
    const val MAKE_MOVES = 24
    const val NEW_GAME = 26
}

object CeeBotContentFormat {
    const val UNSPECIFIED = 0
    const val JSON = 1
    const val BASE64 = 2
}

data class CeeSentenceFragment(
    val fragment: String,
    val highlightedSquares: List<Int> = emptyList(),
    val arrowMoves: List<Pair<Int, Int>> = emptyList(),
)

data class CeeSentence(
    val fragments: List<CeeSentenceFragment>,
    val audioUrlHash: String,
) {
    val fullText: String
        get() = fragments.joinToString("") { it.fragment }.trim()
}

data class CeeSpeech(
    val sentences: List<CeeSentence>,
) {
    val fullText: String
        get() = sentences.joinToString(" ") { it.fullText }.replace(Regex("\\s+"), " ").trim()
}

data class CeeTriggerInfo(
    val label: String = "",
    val alternative: Int = 0,
    val personality: String = "",
)

data class CeeBotChatResponse(
    val speech: CeeSpeech? = null,
    val hintedMoveUci: String? = null,
    val rawJson: String? = null,
    val triggerInfo: CeeTriggerInfo? = null,
)

data class BotPhraseList(
    val greeting: String? = null,
    val won: String? = null,
    val lost: String? = null,
    val draw: String? = null,
    val winning: String? = null,
    val losing: String? = null,
    val givingCheck: String? = null,
    val beingChecked: String? = null,
    val capturingQueen: String? = null,
    val queenCaptured: String? = null,
    val promotingPawn: String? = null,
    val playerPawnPromote: String? = null,
    val firstCapture: String? = null,
    val threatening: String? = null,
    val threatened: String? = null,
    val computerHasMateInX: String? = null,
    val playerHasMateInX: String? = null,
    val random: String? = null,
    val openingE4: String? = null,
    val openingD4: String? = null,
    val openingC4English: String? = null,
    val openingNf3: String? = null,
    val openingE4E5: String? = null,
    val openingSicilian: String? = null,
    val openingCaroKann: String? = null,
    val openingFrench: String? = null,
    val openingIndian: String? = null,
    val openingQueensGambit: String? = null,
    val openingOther: String? = null,
    val userSpendsMoreThan15SecondsOnAMove: String? = null,
    val userSpendsMoreThan1MinuteOnAMove: String? = null,
    val userSpendsMoreThan3MinutesOnMove: String? = null,
    val rPEndgameReached: String? = null,
    val kPEndgameReached: String? = null,
    val gameReachedMove40: String? = null,
    val gameReachedMove100: String? = null,
    val rematchIfUserHasPlayedBefore: String? = null,
    val heavyPieceEndgameReached: String? = null,
    val minorPieceEndgameReached: String? = null,
)

data class OfficialBotEntry(
    val id: String,
    val sortOrder: Int,
    val enabled: Boolean,
    val username: String,
    val classification: String,
    val name: String,
    val book: String,
    val rating: Int,
    val description: String,
    val isV2: Boolean,
    val phraseList: BotPhraseList,
    val supportedLanguages: List<String>,
    val bookFallback: String,
)

data class BotGroupEntry(
    val uuid: String,
    val name: String,
    val bots: List<OfficialBotEntry>,
)

object CeeProtoCodec {
    private const val WIRE_VARINT = 0
    private const val WIRE_64BIT = 1
    private const val WIRE_LENGTH_DELIMITED = 2
    private const val WIRE_32BIT = 5

    fun squareName(sq: Int): String {
        val file = 'a' + (sq % 8)
        val rank = '1' + (sq / 8)
        return "$file$rank"
    }

    class Writer {
        private val out = ByteArrayOutputStream()

        fun writeVarintField(tag: Int, value: Long) {
            writeTag(tag, WIRE_VARINT)
            writeRawVarint64(value)
        }

        fun writeVarintField(tag: Int, value: Int) {
            writeVarintField(tag, value.toLong())
        }

        fun writeBoolField(tag: Int, value: Boolean) {
            writeVarintField(tag, if (value) 1L else 0L)
        }

        fun writeStringField(tag: Int, value: String) {
            writeBytesField(tag, value.toByteArray(Charsets.UTF_8))
        }

        fun writeBytesField(tag: Int, value: ByteArray) {
            writeTag(tag, WIRE_LENGTH_DELIMITED)
            writeRawVarint64(value.size.toLong())
            out.write(value)
        }

        inline fun writeMessageField(tag: Int, block: Writer.() -> Unit) {
            val nested = Writer().apply(block).toByteArray()
            writeBytesField(tag, nested)
        }

        fun toByteArray(): ByteArray = out.toByteArray()

        private fun writeTag(fieldNumber: Int, wireType: Int) {
            writeRawVarint64(((fieldNumber shl 3) or wireType).toLong())
        }

        private fun writeRawVarint64(v: Long) {
            var value = v
            while (true) {
                if ((value and 0x7FL.inv()) == 0L) {
                    out.write(value.toInt())
                    return
                }
                out.write(((value.toInt() and 0x7F) or 0x80))
                value = value ushr 7
            }
        }
    }

    class Reader(private val data: ByteArray, private val start: Int = 0, private val end: Int = data.size) {
        private var pos = start

        fun hasRemaining(): Boolean = pos < end

        fun readNextField(onField: (fieldNumber: Int, wireType: Int, reader: Reader) -> Unit) {
            while (hasRemaining()) {
                val key = readVarint64().toInt()
                val fieldNumber = key ushr 3
                val wireType = key and 0x7
                if (fieldNumber <= 0) break
                onField(fieldNumber, wireType, this)
            }
        }

        fun readVarint32(): Int = readVarint64().toInt()

        fun readVarint64(): Long {
            var shift = 0
            var result = 0L
            while (pos < end) {
                val b = data[pos++].toInt() and 0xFF
                result = result or ((b.toLong() and 0x7FL) shl shift)
                if ((b and 0x80) == 0) return result
                shift += 7
                if (shift >= 64) break
            }
            return result
        }

        fun readLengthDelimited(): ByteArray {
            val len = readVarint32().coerceAtLeast(0).coerceAtMost(end - pos)
            val slice = data.copyOfRange(pos, pos + len)
            pos += len
            return slice
        }

        fun readString(): String = readLengthDelimited().toString(Charsets.UTF_8)

        fun skipField(wireType: Int) {
            when (wireType) {
                WIRE_VARINT -> readVarint64()
                WIRE_64BIT -> pos = (pos + 8).coerceAtMost(end)
                WIRE_LENGTH_DELIMITED -> {
                    val len = readVarint32().coerceAtLeast(0)
                    pos = (pos + len).coerceAtMost(end)
                }
                WIRE_32BIT -> pos = (pos + 4).coerceAtMost(end)
                else -> pos = end
            }
        }
    }

    fun encodeUciMove(uci: String): ByteArray? {
        if (uci.length < 4) return null
        val ff = uci[0] - 'a'
        val fr = uci[1] - '1'
        val tf = uci[2] - 'a'
        val tr = uci[3] - '1'
        if (ff !in 0..7 || fr !in 0..7 || tf !in 0..7 || tr !in 0..7) return null
        val from = fr * 8 + ff
        val to = tr * 8 + tf
        val promo = when (uci.getOrNull(4)?.lowercaseChar()) {
            'n' -> 1
            'b' -> 2
            'r' -> 3
            'q' -> 4
            else -> 0
        }
        return Writer().apply {
            writeVarintField(1, from + 1)
            writeVarintField(2, to + 1)
            if (promo != 0) writeVarintField(3, promo)
        }.toByteArray()
    }

    fun decodeMove(bytes: ByteArray): Pair<Int, Int>? {
        var fromSq = 0
        var toSq = 0
        Reader(bytes).readNextField { fn, wt, r ->
            when {
                fn == 1 && wt == WIRE_VARINT -> fromSq = r.readVarint32()
                fn == 2 && wt == WIRE_VARINT -> toSq = r.readVarint32()
                else -> r.skipField(wt)
            }
        }
        return if (fromSq in 1..64 && toSq in 1..64) (fromSq - 1) to (toSq - 1) else null
    }

    fun encodeNewGameRequest(initialFen: String, uciMoves: List<String>): ByteArray = Writer().apply {
        writeMessageField(1) {
            writeMessageField(5) {
                writeMessageField(1) {
                    writeStringField(4, initialFen)
                }
                if (uciMoves.isNotEmpty()) {
                    writeMessageField(2) {
                        uciMoves.forEach { writeStringField(1, it) }
                    }
                }
            }
        }
        writeBoolField(2, true)
    }.toByteArray()

    fun decodeNewGameLastPoint(bytes: ByteArray): Int? {
        var lastPoint: Int? = null
        Reader(bytes).readNextField { fn, wt, r ->
            if (fn == 1 && wt == WIRE_LENGTH_DELIMITED) {
                val gp = decodeGamePoint(r.readLengthDelimited())
                if (gp != null) lastPoint = gp
            } else {
                r.skipField(wt)
            }
        }
        return lastPoint
    }

    fun encodeMakeMovesRequest(uciMoves: List<String>, isPlayedLine: Boolean = true): ByteArray = Writer().apply {
        uciMoves.forEach { uci ->
            encodeUciMove(uci)?.let { writeBytesField(1, it) }
        }
        if (isPlayedLine) writeBoolField(2, true)
    }.toByteArray()

    fun decodeMakeMovesLastPoint(bytes: ByteArray): Int? = decodeNewGameLastPoint(bytes)

    fun encodeLoadBotRequest(
        botName: String,
        contentFormat: Int = CeeBotContentFormat.BASE64,
        botContent: String = "",
        artifactId: String = "",
    ): ByteArray = Writer().apply {
        if (botName.isNotEmpty()) writeStringField(1, botName)
        if (contentFormat != CeeBotContentFormat.UNSPECIFIED) writeVarintField(2, contentFormat)
        if (botContent.isNotEmpty()) writeStringField(3, botContent)
        if (artifactId.isNotEmpty()) writeStringField(4, artifactId)
    }.toByteArray()

    fun encodeGetBotChatRequest(
        botName: String,
        requestHint: Boolean? = null,
    ): ByteArray = Writer().apply {
        if (botName.isNotEmpty()) writeStringField(1, botName)
        if (requestHint != null) writeBoolField(3, requestHint)
    }.toByteArray()

    fun encodeGetBotMoveRequest(
        rating: Int,
        adaptive: Boolean = false,
        personalityValue: Int = 1,
        bookArtifactId: String = "",
    ): ByteArray = Writer().apply {
        writeVarintField(1, 1)
        writeMessageField(2) {
            writeVarintField(1, rating)
            writeBoolField(2, adaptive)
            if (personalityValue > 0) writeVarintField(3, personalityValue)
            if (bookArtifactId.isNotEmpty()) writeStringField(6, bookArtifactId)
        }
    }.toByteArray()

    fun decodeGetBotMoveResponse(bytes: ByteArray): Pair<Int, Int>? {
        var result: Pair<Int, Int>? = null
        Reader(bytes).readNextField { fn, wt, r ->
            if (fn == 1 && wt == WIRE_LENGTH_DELIMITED) {
                result = decodeMove(r.readLengthDelimited())
            } else {
                r.skipField(wt)
            }
        }
        return result
    }

    fun decodeGetBotChatResponse(bytes: ByteArray): CeeBotChatResponse {
        var speech: CeeSpeech? = null
        var hintedMoveUci: String? = null
        var rawJson: String? = null
        var triggerInfo: CeeTriggerInfo? = null
        Reader(bytes).readNextField { fn, wt, r ->
            when {
                fn == 1 && wt == WIRE_LENGTH_DELIMITED -> speech = decodeSpeech(r.readLengthDelimited())
                fn == 2 && wt == WIRE_LENGTH_DELIMITED -> hintedMoveUci = decodeMoveDetails(r.readLengthDelimited())
                fn == 3 && wt == WIRE_LENGTH_DELIMITED -> rawJson = r.readString()
                fn == 4 && wt == WIRE_LENGTH_DELIMITED -> triggerInfo = decodeTriggerInfo(r.readLengthDelimited())
                else -> r.skipField(wt)
            }
        }
        return CeeBotChatResponse(speech, hintedMoveUci, rawJson, triggerInfo)
    }

    private fun decodeGamePoint(bytes: ByteArray): Int? {
        var gp: Int? = null
        Reader(bytes).readNextField { fn, wt, r ->
            if (fn == 1 && wt == WIRE_VARINT) gp = r.readVarint32() else r.skipField(wt)
        }
        return gp
    }

    private fun decodeMoveDetails(bytes: ByteArray): String? {
        var moveStr: String? = null
        var movePair: Pair<Int, Int>? = null
        Reader(bytes).readNextField { fn, wt, r ->
            when {
                fn == 1 && wt == WIRE_LENGTH_DELIMITED -> moveStr = r.readString()
                fn == 2 && wt == WIRE_LENGTH_DELIMITED -> movePair = decodeMove(r.readLengthDelimited())
                else -> r.skipField(wt)
            }
        }
        return movePair?.let { (f, t) -> "${squareName(f)}${squareName(t)}" }
            ?: moveStr?.takeIf { it.isNotBlank() }
    }

    private fun decodeTriggerInfo(bytes: ByteArray): CeeTriggerInfo {
        var label = ""
        var alt = 0
        var personality = ""
        Reader(bytes).readNextField { fn, wt, r ->
            when {
                fn == 1 && wt == WIRE_LENGTH_DELIMITED -> label = r.readString()
                fn == 2 && wt == WIRE_VARINT -> alt = r.readVarint32()
                fn == 3 && wt == WIRE_LENGTH_DELIMITED -> personality = r.readString()
                else -> r.skipField(wt)
            }
        }
        return CeeTriggerInfo(label, alt, personality)
    }

    private fun decodeSpeech(bytes: ByteArray): CeeSpeech {
        val sentences = mutableListOf<CeeSentence>()
        Reader(bytes).readNextField { fn, wt, r ->
            if (fn == 1 && wt == WIRE_LENGTH_DELIMITED) {
                sentences += decodeSentence(r.readLengthDelimited())
            } else {
                r.skipField(wt)
            }
        }
        return CeeSpeech(sentences)
    }

    private fun decodeSentence(bytes: ByteArray): CeeSentence {
        val fragments = mutableListOf<CeeSentenceFragment>()
        var hash = ""
        Reader(bytes).readNextField { fn, wt, r ->
            when {
                fn == 1 && wt == WIRE_LENGTH_DELIMITED -> fragments += decodeFragment(r.readLengthDelimited())
                fn == 2 && wt == WIRE_LENGTH_DELIMITED -> hash = r.readString()
                else -> r.skipField(wt)
            }
        }
        return CeeSentence(fragments, hash)
    }

    private fun decodeFragment(bytes: ByteArray): CeeSentenceFragment {
        var text = ""
        val squares = mutableListOf<Int>()
        val arrows = mutableListOf<Pair<Int, Int>>()
        Reader(bytes).readNextField { fn, wt, r ->
            when {
                fn == 1 && wt == WIRE_LENGTH_DELIMITED -> text = r.readString()
                fn == 2 && wt == WIRE_LENGTH_DELIMITED -> decodeArrowsAndSquares(r.readLengthDelimited(), squares, arrows)
                else -> r.skipField(wt)
            }
        }
        return CeeSentenceFragment(text, squares, arrows)
    }

    private fun decodeArrowsAndSquares(
        bytes: ByteArray,
        squaresOut: MutableList<Int>,
        arrowsOut: MutableList<Pair<Int, Int>>,
    ) {
        Reader(bytes).readNextField { fn, wt, r ->
            when {
                fn == 1 && wt == WIRE_LENGTH_DELIMITED -> {
                    var fromSq = 0
                    var toSq = 0
                    Reader(r.readLengthDelimited()).readNextField { afn, awt, ar ->
                        when {
                            afn == 1 && awt == WIRE_VARINT -> fromSq = ar.readVarint32()
                            afn == 2 && awt == WIRE_VARINT -> toSq = ar.readVarint32()
                            else -> ar.skipField(awt)
                        }
                    }
                    if (fromSq in 1..64 && toSq in 1..64) arrowsOut += (fromSq - 1) to (toSq - 1)
                }
                fn == 2 && wt == WIRE_VARINT -> {
                    val sq = r.readVarint32()
                    if (sq in 1..64) squaresOut += (sq - 1)
                }
                else -> r.skipField(wt)
            }
        }
    }

    fun parseBotGroups(input: InputStream): List<BotGroupEntry> {
        val raw = input.readBytes()
        val groups = mutableListOf<BotGroupEntry>()
        var offset = 0
        while (offset + 4 <= raw.size) {
            val size = ((raw[offset].toInt() and 0xFF) shl 24) or
                ((raw[offset + 1].toInt() and 0xFF) shl 16) or
                ((raw[offset + 2].toInt() and 0xFF) shl 8) or
                (raw[offset + 3].toInt() and 0xFF)
            offset += 4
            if (size <= 0 || offset + size > raw.size) break
            groups += decodeBotGroup(raw, offset, offset + size)
            offset += size
        }
        return groups
    }

    private fun decodeBotGroup(buf: ByteArray, start: Int, end: Int): BotGroupEntry {
        var uuid = ""
        var name = ""
        val bots = mutableListOf<OfficialBotEntry>()
        Reader(buf, start, end).readNextField { fn, wt, r ->
            when {
                fn == 1 && wt == WIRE_LENGTH_DELIMITED -> uuid = r.readString()
                fn == 2 && wt == WIRE_LENGTH_DELIMITED -> name = r.readString()
                fn == 12 && wt == WIRE_LENGTH_DELIMITED -> bots += decodeBotPersonality(r.readLengthDelimited())
                else -> r.skipField(wt)
            }
        }
        return BotGroupEntry(uuid, name, bots)
    }

    private fun decodeBotPersonality(bytes: ByteArray): OfficialBotEntry {
        var id = ""
        var sortOrder = 0
        var enabled = false
        var username = ""
        var classification = ""
        var name = ""
        var book = ""
        var rating = 800
        var description = ""
        var isV2 = false
        var phrases = BotPhraseList()
        val langs = mutableListOf<String>()
        var bookFallback = ""
        Reader(bytes).readNextField { fn, wt, r ->
            when {
                fn == 1 && wt == WIRE_LENGTH_DELIMITED -> id = r.readString()
                fn == 2 && wt == WIRE_VARINT -> sortOrder = r.readVarint32()
                fn == 3 && wt == WIRE_VARINT -> enabled = r.readVarint32() != 0
                fn == 4 && wt == WIRE_LENGTH_DELIMITED -> username = r.readString()
                fn == 5 && wt == WIRE_LENGTH_DELIMITED -> classification = r.readString()
                fn == 7 && wt == WIRE_LENGTH_DELIMITED -> name = r.readString()
                fn == 16 && wt == WIRE_LENGTH_DELIMITED -> book = r.readString()
                fn == 19 && wt == WIRE_VARINT -> rating = r.readVarint32()
                fn == 22 && wt == WIRE_LENGTH_DELIMITED -> description = r.readString()
                fn == 26 && wt == WIRE_VARINT -> isV2 = r.readVarint32() != 0
                fn == 32 && wt == WIRE_LENGTH_DELIMITED -> phrases = decodePhraseList(r.readLengthDelimited())
                fn == 34 && wt == WIRE_LENGTH_DELIMITED -> langs += r.readString()
                fn == 35 && wt == WIRE_LENGTH_DELIMITED -> bookFallback = r.readString()
                else -> r.skipField(wt)
            }
        }
        return OfficialBotEntry(
            id = id,
            sortOrder = sortOrder,
            enabled = enabled,
            username = username,
            classification = classification,
            name = name.ifBlank { username },
            book = book,
            rating = rating,
            description = description,
            isV2 = isV2,
            phraseList = phrases,
            supportedLanguages = langs,
            bookFallback = bookFallback,
        )
    }

    internal fun decodePhraseList(bytes: ByteArray): BotPhraseList {
        val m = HashMap<Int, String>(24)
        Reader(bytes).readNextField { fn, wt, r ->
            if (wt == WIRE_LENGTH_DELIMITED) {
                val s = r.readString().trim()
                if (s.isNotEmpty()) m[fn] = s
            } else {
                r.skipField(wt)
            }
        }
        return BotPhraseList(
            greeting = m[1],
            won = m[2],
            lost = m[3],
            draw = m[4],
            winning = m[5],
            losing = m[6],
            givingCheck = m[7],
            beingChecked = m[8],
            capturingQueen = m[9],
            queenCaptured = m[10],
            promotingPawn = m[11],
            playerPawnPromote = m[12],
            firstCapture = m[13],
            threatening = m[14],
            threatened = m[15],
            computerHasMateInX = m[16],
            playerHasMateInX = m[17],
            random = m[18],
            openingE4 = m[19],
            openingD4 = m[20],
            openingC4English = m[21],
            openingNf3 = m[22],
            openingE4E5 = m[23],
            openingSicilian = m[24],
            openingCaroKann = m[25],
            openingFrench = m[26],
            openingIndian = m[27],
            openingQueensGambit = m[28],
            openingOther = m[29],
            userSpendsMoreThan15SecondsOnAMove = m[30],
            userSpendsMoreThan1MinuteOnAMove = m[31],
            userSpendsMoreThan3MinutesOnMove = m[32],
            rPEndgameReached = m[33],
            kPEndgameReached = m[34],
            gameReachedMove40 = m[35],
            gameReachedMove100 = m[36],
            rematchIfUserHasPlayedBefore = m[37],
            heavyPieceEndgameReached = m[38],
            minorPieceEndgameReached = m[39],
        )
    }
}
