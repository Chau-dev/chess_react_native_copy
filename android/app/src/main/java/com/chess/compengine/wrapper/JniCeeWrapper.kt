package com.chess.compengine.wrapper

import android.util.Log
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeout

/**
 * Exact JNI binding contract matching `libcee-wrapper.so` + `libcee.so` from `com.chess`.
 * Package & method names MUST remain `com.chess.compengine.wrapper.JniCeeWrapper`
 * so the prebuilt native `.so` symbols resolve directly.
 */
class JniCeeWrapper {

    interface CeeRequestCallback {
        fun onSuccess(responseBytes: ByteArray)
        fun onError(errorCode: Int, message: String)
    }

    val isAvailable: Boolean
        get() = loadNativeLibs()

    private var initialized = false

    @Synchronized
    fun ensureInitialized(
        logFilePath: String? = null,
        asyncProcessors: Int = 2,
        logSeverity: Int = 3,
    ): Boolean {
        if (!loadNativeLibs()) return false
        if (initialized) return true
        return try {
            jniInitialize(asyncProcessors, logFilePath, logSeverity)
            initialized = true
            true
        } catch (t: Throwable) {
            Log.w(TAG, "jniInitialize failed: ${t.message}")
            false
        }
    }

    fun addArtifactFromFile(filePath: String, artifactKey: String): Boolean {
        if (!initialized) return false
        return try {
            jniAddArtifactFromFile(filePath, artifactKey)
            true
        } catch (t: Throwable) {
            Log.w(TAG, "jniAddArtifactFromFile failed ($artifactKey): ${t.message}")
            false
        }
    }

    fun disposeGame(gamePointHandle: Int) {
        if (!initialized || gamePointHandle <= 0) return
        try {
            jniDisposeGame(gamePointHandle)
        } catch (t: Throwable) {
            Log.w(TAG, "jniDisposeGame($gamePointHandle) failed: ${t.message}")
        }
    }

    suspend fun executeFeature(
        gamePointHandle: Int,
        featureId: Int,
        requestBytes: ByteArray,
        timeoutMs: Long = 5_000L,
    ): ByteArray {
        check(initialized) { "JniCeeWrapper not initialized" }
        val deferred = CompletableDeferred<ByteArray>()
        val requestId = jniExecuteFeature(
            gamePointHandle,
            featureId,
            requestBytes,
            object : CeeRequestCallback {
                override fun onSuccess(responseBytes: ByteArray) {
                    if (!deferred.isCompleted) deferred.complete(responseBytes)
                }

                override fun onError(errorCode: Int, message: String) {
                    if (!deferred.isCompleted) {
                        deferred.completeExceptionally(
                            IllegalStateException("CEE feature $featureId error=$errorCode: $message"),
                        )
                    }
                }
            },
        )
        return try {
            withTimeout(timeoutMs) { deferred.await() }
        } catch (t: Throwable) {
            try {
                jniCancel(requestId)
            } catch (_: Throwable) {
            }
            throw t
        }
    }

    external fun jniInitialize(asyncProcessors: Int, logFilePath: String?, logSeverity: Int)
    external fun jniAddArtifactFromFile(filePath: String, artifactKey: String)
    external fun jniAddArtifactFromString(data: String, artifactKey: String)
    external fun jniExecuteFeature(
        gamePointHandle: Int,
        featureId: Int,
        requestBytes: ByteArray,
        callback: CeeRequestCallback,
    ): Int

    external fun jniCancel(requestId: Int)
    external fun jniDisposeGame(gamePointHandle: Int)

    companion object {
        private const val TAG = "JniCeeWrapper"

        @Volatile
        private var libsLoaded = false

        @Volatile
        private var loadAttempted = false

        @Synchronized
        fun loadNativeLibs(): Boolean {
            if (libsLoaded) return true
            if (loadAttempted) return false
            loadAttempted = true
            return try {
                System.loadLibrary("cee")
                System.loadLibrary("cee-wrapper")
                libsLoaded = true
                Log.i(TAG, "Loaded libcee.so & libcee-wrapper.so successfully")
                true
            } catch (t: Throwable) {
                Log.w(TAG, "Native CEE libraries unavailable on this ABI/device: ${t.message}")
                false
            }
        }
    }
}
