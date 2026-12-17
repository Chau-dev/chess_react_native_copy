package com.chess.replicated.rn.bridge

import android.content.Context
import android.graphics.Color
import android.graphics.Outline
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.widget.ImageView
import app.rive.runtime.kotlin.RiveAnimationView
import app.rive.runtime.kotlin.core.File as RiveCoreFile
import app.rive.runtime.kotlin.core.Fit
import app.rive.runtime.kotlin.core.RendererType
import app.rive.runtime.kotlin.core.Rive as RiveCore
import app.rive.runtime.kotlin.core.ViewModelInstance
import com.chess.replicated.rn.R
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

private object RiveBootstrapper {
    @Volatile
    private var initialized = false

    fun ensureInitialized(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            runCatching {
                RiveCore.init(context.applicationContext, RendererType.Rive)
            }.onFailure {
                runCatching { RiveCore.initializeCppEnvironment(context.applicationContext) }
            }
            initialized = true
        }
    }
}

class CoachRiveContainer(context: Context) : FrameLayout(context) {
    private val fallbackImage: ImageView
    private var riveView: RiveAnimationView? = null
    private var riveFile: RiveCoreFile? = null
    private var vmi: ViewModelInstance? = null

    var emotionTrigger: String = "idle"
    var triggerSeq: Double = -1.0
    var isSpeaking: Boolean = false
    var activeViseme: String? = null
    var autoIdle: Boolean = true

    private var lastAppliedTriggerSeq: Double = -1.0

    init {
        setBackgroundColor(Color.parseColor("#2E3B33"))
        outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) {
                outline.setOval(0, 0, view.width, view.height)
            }
        }
        clipToOutline = true

        fallbackImage = ImageView(context).apply {
            setImageResource(R.drawable.coach_david_static)
            scaleType = ImageView.ScaleType.CENTER_CROP
            layoutParams = LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
        }
        addView(fallbackImage)

        setupRive(context)
    }

    private fun setupRive(context: Context) {
        runCatching {
            RiveBootstrapper.ensureInitialized(context)
            val bytes = context.resources.openRawResource(R.raw.coach_david_expressions).use { it.readBytes() }
            val file = RiveCoreFile(bytes)
            riveFile = file
            val instance = runCatching {
                file.defaultViewModelForArtboard(file.firstArtboard).createDefaultInstance()
            }.getOrNull()
            vmi = instance

            val view = RiveAnimationView(context, null).apply {
                layoutParams = LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
                setRiveFile(
                    file = file,
                    fit = Fit.COVER,
                    autoplay = true,
                )
            }
            riveView = view
            addView(view)
            post { syncState() }
            postDelayed({ syncState() }, 160L)
        }
    }

    fun syncState() {
        val view = riveView ?: return
        val instance = vmi
        runCatching {
            val sm = view.controller.stateMachines.firstOrNull()
            if (sm != null && instance != null && sm.viewModelInstance !== instance) {
                sm.viewModelInstance = instance
            }
            if (instance != null) {
                runCatching { instance.getBooleanProperty("autoIdle").value = autoIdle }
                if (activeViseme != null) {
                    runCatching { instance.getBooleanProperty("lipsync").value = false }
                    runCatching { instance.getTriggerProperty(activeViseme!!).trigger() }
                } else {
                    runCatching { instance.getBooleanProperty("lipsync").value = isSpeaking }
                }
                if (triggerSeq != lastAppliedTriggerSeq && emotionTrigger.isNotBlank()) {
                    lastAppliedTriggerSeq = triggerSeq
                    runCatching { instance.getTriggerProperty(emotionTrigger).trigger() }
                }
            }
        }
    }

    override fun onDetachedFromWindow() {
        runCatching { vmi?.release() }
        runCatching { riveFile?.release() }
        vmi = null
        riveFile = null
        super.onDetachedFromWindow()
    }
}

class CoachRiveViewManager : SimpleViewManager<CoachRiveContainer>() {
    override fun getName(): String = "CoachRiveView"

    override fun createViewInstance(reactContext: ThemedReactContext): CoachRiveContainer {
        return CoachRiveContainer(reactContext)
    }

    @ReactProp(name = "emotionTrigger")
    fun setEmotionTrigger(view: CoachRiveContainer, trigger: String?) {
        view.emotionTrigger = trigger ?: "idle"
        view.syncState()
    }

    @ReactProp(name = "triggerSeq")
    fun setTriggerSeq(view: CoachRiveContainer, seq: Double) {
        view.triggerSeq = seq
        view.syncState()
    }

    @ReactProp(name = "isSpeaking")
    fun setIsSpeaking(view: CoachRiveContainer, speaking: Boolean) {
        view.isSpeaking = speaking
        view.syncState()
    }

    @ReactProp(name = "activeViseme")
    fun setActiveViseme(view: CoachRiveContainer, viseme: String?) {
        view.activeViseme = viseme
        view.syncState()
    }

    @ReactProp(name = "autoIdle", defaultBoolean = true)
    fun setAutoIdle(view: CoachRiveContainer, autoIdle: Boolean) {
        view.autoIdle = autoIdle
        view.syncState()
    }
}
