package com.chess.replicated.rn.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import com.chess.replicated.rn.R

enum class ChessSfx(val resId: Int) {
    MOVE_SELF(R.raw.sfx_move_self),
    MOVE_OPPONENT(R.raw.sfx_move_opponent),
    CHECK(R.raw.sfx_move_check),
    CAPTURE(R.raw.sfx_capture),
    CASTLE(R.raw.sfx_castle),
    PROMOTE(R.raw.sfx_promote),
    ILLEGAL(R.raw.sfx_illegal),
    GAME_START(R.raw.sfx_game_start),
    GAME_END(R.raw.sfx_game_end),
    GAME_WIN(R.raw.sfx_game_win),
    GAME_LOSE(R.raw.sfx_game_lose),
    GAME_DRAW(R.raw.sfx_game_draw),
    PUZZLE_CORRECT(R.raw.sfx_puzzle_correct),
    PUZZLE_INCORRECT(R.raw.sfx_puzzle_incorrect),
    TEN_SECONDS(R.raw.sfx_tenseconds),
    CLICK(R.raw.sfx_click),
    BRILLIANT(R.raw.sfx_brilliant),
    LESSON_PASS(R.raw.sfx_lesson_pass),
}

class ChessSoundPool(context: Context) {
    private val pool: SoundPool = SoundPool.Builder()
        .setMaxStreams(6)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build(),
        )
        .build()

    private val loadedIds = HashMap<ChessSfx, Int>(ChessSfx.entries.size)

    @Volatile
    var enabled: Boolean = true

    init {
        val appCtx = context.applicationContext
        for (sfx in ChessSfx.entries) {
            loadedIds[sfx] = pool.load(appCtx, sfx.resId, 1)
        }
    }

    fun play(sfx: ChessSfx) {
        if (!enabled) return
        val id = loadedIds[sfx] ?: return
        pool.play(id, 1f, 1f, 1, 0, 1f)
    }

    fun playByName(name: String) {
        val sfx = runCatching { ChessSfx.valueOf(name) }.getOrNull() ?: return
        play(sfx)
    }

    fun release() {
        pool.release()
    }
}
