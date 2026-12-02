package com.autopenaltybot.engine

import android.app.Application
import android.content.Context
import android.graphics.PointF
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.autopenaltybot.accessibility.PenaltyAccessibilityService
import com.autopenaltybot.capture.ScreenCaptureService
import com.autopenaltybot.model.BotConfig
import com.autopenaltybot.model.BotPhase
import com.autopenaltybot.model.BotUiState
import com.autopenaltybot.model.ShotDecision
import com.autopenaltybot.model.ShotOutcome
import com.autopenaltybot.model.ShotRecord
import com.autopenaltybot.vision.ScoreVerifier
import com.autopenaltybot.vision.ScreenAnalyzer
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Core automation state machine for Auto Penalty Bot.
 * Coordinates live MediaProjection frame sampling, OpenCV vision analysis,
 * ML Kit OCR score verification, and AccessibilityService swipe dispatch.
 */
class BotController(application: Application) : AndroidViewModel(application) {

    private val analyzer = ScreenAnalyzer()
    private val scoreVerifier = ScoreVerifier()

    private val _uiState = MutableStateFlow(BotUiState())
    val uiState: StateFlow<BotUiState> = _uiState.asStateFlow()

    private var automationJob: Job? = null
    private var lastVerifiedScore: Int = 0

    init {
        viewModelScope.launch {
            combine(
                ScreenCaptureService.isCapturing,
                PenaltyAccessibilityService.isConnected
            ) { captureReady, a11yReady ->
                captureReady to a11yReady
            }.collect { (captureReady, a11yReady) ->
                _uiState.update { state ->
                    val status = when {
                        state.phase == BotPhase.EMERGENCY_STOPPED -> state.statusMessage
                        !captureReady && !a11yReady -> "Enable Screen Capture and Accessibility Service to begin."
                        !captureReady -> "Grant Screen Capture permission via MediaProjection."
                        !a11yReady -> "Enable Auto Penalty Bot in Android Accessibility Settings."
                        state.phase == BotPhase.IDLE -> "Ready. Open the penalty shootout game and press Start Bot."
                        else -> state.statusMessage
                    }
                    state.copy(
                        isCaptureReady = captureReady,
                        isAccessibilityReady = a11yReady,
                        statusMessage = status
                    )
                }
            }
        }
    }

    fun startBot() {
        val current = _uiState.value
        if (!current.isCaptureReady || !current.isAccessibilityReady) {
            _uiState.update {
                it.copy(statusMessage = "Missing required MediaProjection or Accessibility permission.")
            }
            return
        }
        if (current.isRunning && !current.isPaused) return

        if (current.isPaused) {
            resumeBot()
            return
        }

        analyzer.resetTracking()
        lastVerifiedScore = current.currentScore

        _uiState.update {
            it.copy(
                isRunning = true,
                isPaused = false,
                phase = BotPhase.CALIBRATING,
                statusMessage = "Scanning screen for goalpost, goalkeeper, and penalty spot..."
            )
        }

        automationJob?.cancel()
        automationJob = viewModelScope.launch(Dispatchers.Default) {
            runAutomationLoop()
        }
    }

    fun stopBot() {
        automationJob?.cancel()
        automationJob = null
        analyzer.resetTracking()
        _uiState.update {
            it.copy(
                isRunning = false,
                isPaused = false,
                phase = BotPhase.IDLE,
                statusMessage = "Bot stopped cleanly."
            )
        }
    }

    fun pauseBot() {
        if (!_uiState.value.isRunning) return
        _uiState.update {
            it.copy(
                isPaused = true,
                phase = BotPhase.PAUSED,
                statusMessage = "Paused by user. Tap Resume to continue."
            )
        }
    }

    fun resumeBot() {
        if (!_uiState.value.isRunning) return
        _uiState.update {
            it.copy(
                isPaused = false,
                phase = BotPhase.SCANNING_KEEPER,
                statusMessage = "Resumed gameplay loop."
            )
        }
    }

    fun emergencyStop() {
        automationJob?.cancel()
        automationJob = null
        analyzer.resetTracking()
        _uiState.update {
            it.copy(
                isRunning = false,
                isPaused = false,
                phase = BotPhase.EMERGENCY_STOPPED,
                config = it.config.copy(autoPlayEnabled = false),
                statusMessage = "Emergency Stop activated. All gestures halted immediately."
            )
        }
    }

    fun resetSessionStats() {
        lastVerifiedScore = 0
        _uiState.update {
            it.copy(
                currentScore = 0,
                totalGoals = 0,
                totalShots = 0,
                failedShots = 0,
                recentShots = emptyList(),
                phase = if (it.isRunning) it.phase else BotPhase.IDLE,
                statusMessage = "Session counters reset."
            )
        }
    }

    fun updateConfig(transform: (BotConfig) -> BotConfig) {
        _uiState.update { it.copy(config = transform(it.config)) }
    }

    private suspend fun runAutomationLoop() {
        try {
            while (viewModelScope.isActive && _uiState.value.isRunning) {
                val state = _uiState.value

                if (state.isPaused) {
                    delay(150L)
                    continue
                }

                // Never report target reached unless verified HUD score actually reached targetScore
                if (state.currentScore >= state.config.targetScore) {
                    _uiState.update {
                        it.copy(
                            isRunning = false,
                            phase = BotPhase.TARGET_REACHED,
                            statusMessage = "Target score ${state.config.targetScore} verified on screen. Bot stopped."
                        )
                    }
                    break
                }

                val service = PenaltyAccessibilityService.instance
                if (service == null) {
                    _uiState.update {
                        it.copy(
                            isRunning = false,
                            phase = BotPhase.IDLE,
                            statusMessage = "Accessibility service disconnected."
                        )
                    }
                    break
                }

                // Do not swipe over our own control dashboard
                if (service.isOwnAppForeground()) {
                    _uiState.update {
                        it.copy(
                            phase = BotPhase.CALIBRATING,
                            statusMessage = "Switch to the penalty shootout game screen to start shooting..."
                        )
                    }
                    delay(450L)
                    continue
                }

                val frame = ScreenCaptureService.acquireLatestFrameCopy()
                if (frame == null) {
                    delay(120L)
                    continue
                }

                val hudResult = scoreVerifier.readScoreAndBanner(frame)
                val analysis = analyzer.analyzeFrame(
                    frame = frame,
                    config = state.config,
                    ocrScoreRead = hudResult.detectedScore,
                    bannerOutcomeHint = hudResult.outcomeHint
                )
                frame.recycle()

                // Sync verified HUD score if higher or initialized
                val observedScore = hudResult.detectedScore
                if (observedScore != null && observedScore >= lastVerifiedScore) {
                    lastVerifiedScore = observedScore
                    _uiState.update { it.copy(currentScore = observedScore) }
                    if (observedScore >= state.config.targetScore) {
                        continue
                    }
                }

                _uiState.update { it.copy(latestAnalysis = analysis) }

                if (!analysis.isGameScreenActive || analysis.recommendedShot == null) {
                    _uiState.update {
                        it.copy(
                            phase = BotPhase.CALIBRATING,
                            statusMessage = "Waiting for penalty spot & goalpost to stabilize..."
                        )
                    }
                    delay(160L)
                    continue
                }

                // Sample a short burst to let goalkeeper velocity stabilize before shooting
                _uiState.update {
                    it.copy(
                        phase = BotPhase.SCANNING_KEEPER,
                        statusMessage = "Tracking keeper (${analysis.goalkeeper?.direction?.name ?: "UNKNOWN"}) -> ${analysis.recommendedShot.zone.label}"
                    )
                }

                if (!state.config.autoPlayEnabled) {
                    delay(200L)
                    continue
                }

                val scaledDecision = scaleDecisionToDisplay(
                    decision = analysis.recommendedShot,
                    frameWidth = analysis.screenWidth,
                    frameHeight = analysis.screenHeight
                )

                _uiState.update {
                    it.copy(
                        phase = BotPhase.AIMING,
                        statusMessage = "Shooting toward ${scaledDecision.zone.label}..."
                    )
                }

                val scoreBeforeShot = lastVerifiedScore

                _uiState.update { it.copy(phase = BotPhase.EXECUTING_SWIPE) }
                val gestureOk = service.performPenaltySwipe(scaledDecision)
                if (!gestureOk) {
                    delay(300L)
                    continue
                }

                // Wait for ball flight + goalkeeper dive + HUD score update (prevents repeat swiping during animation)
                _uiState.update {
                    it.copy(
                        phase = BotPhase.AWAITING_OUTCOME,
                        statusMessage = "Waiting for shot animation & verifying HUD score..."
                    )
                }

                val outcomeResult = awaitAndVerifyOutcome(
                    scoreBeforeShot = scoreBeforeShot,
                    pointsPerGoal = state.config.pointsPerGoal,
                    timeoutMs = state.config.animationWaitTimeoutMs
                )

                val newTotalShots = _uiState.value.totalShots + 1
                val isGoal = outcomeResult.first == ShotOutcome.GOAL
                val newGoals = _uiState.value.totalGoals + if (isGoal) 1 else 0
                val newFailed = _uiState.value.failedShots + if (!isGoal) 1 else 0
                val verifiedAfter = outcomeResult.second
                lastVerifiedScore = verifiedAfter

                val record = ShotRecord(
                    shotNumber = newTotalShots,
                    zone = scaledDecision.zone,
                    outcome = outcomeResult.first,
                    verifiedScoreAfter = verifiedAfter,
                    scoreDelta = (verifiedAfter - scoreBeforeShot).coerceAtLeast(0),
                    timestampMs = System.currentTimeMillis()
                )

                _uiState.update { current ->
                    current.copy(
                        currentScore = verifiedAfter,
                        totalGoals = newGoals,
                        totalShots = newTotalShots,
                        failedShots = newFailed,
                        recentShots = (listOf(record) + current.recentShots).take(30),
                        statusMessage = if (isGoal) {
                            "Goal verified (+${record.scoreDelta}). Score: $verifiedAfter / ${current.config.targetScore}"
                        } else {
                            "${outcomeResult.first.label} detected. Preparing next shot..."
                        }
                    )
                }

                if (!isGoal && !_uiState.value.config.autoRetryEnabled) {
                    _uiState.update {
                        it.copy(
                            isPaused = true,
                            phase = BotPhase.PAUSED,
                            statusMessage = "Shot failed and Auto Retry is OFF. Paused."
                        )
                    }
                    continue
                }

                _uiState.update { it.copy(phase = BotPhase.RETRY_COOLDOWN) }
                delay(_uiState.value.config.delayBetweenShotsMs.coerceIn(300L, 5_000L))
            }
        } catch (_: CancellationException) {
            // Normal stop/emergency stop cancellation
        }
    }

    private suspend fun awaitAndVerifyOutcome(
        scoreBeforeShot: Int,
        pointsPerGoal: Int,
        timeoutMs: Long
    ): Pair<ShotOutcome, Int> {
        val pollIntervalMs = 240L
        var elapsed = 0L
        var lastHint: ShotOutcome? = null

        // Initial flight window before polling score HUD
        delay(850L)
        elapsed += 850L

        while (elapsed < timeoutMs && viewModelScope.isActive && _uiState.value.isRunning) {
            val frame = ScreenCaptureService.acquireLatestFrameCopy()
            if (frame != null) {
                val hud = scoreVerifier.readScoreAndBanner(frame)
                frame.recycle()

                if (hud.outcomeHint != null) {
                    lastHint = hud.outcomeHint
                }

                val readScore = hud.detectedScore
                if (readScore != null && readScore >= scoreBeforeShot + pointsPerGoal) {
                    return ShotOutcome.GOAL to readScore
                }
            }
            delay(pollIntervalMs)
            elapsed += pollIntervalMs
        }

        // If no verified score delta appeared on screen, classify as SAVED or MISS—never assume a goal!
        val finalOutcome = when (lastHint) {
            ShotOutcome.SAVED -> ShotOutcome.SAVED
            ShotOutcome.MISS -> ShotOutcome.MISS
            else -> ShotOutcome.MISS
        }
        return finalOutcome to scoreBeforeShot
    }

    private fun scaleDecisionToDisplay(
        decision: ShotDecision,
        frameWidth: Int,
        frameHeight: Int
    ): ShotDecision {
        val windowManager = getApplication<Application>().getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        windowManager.defaultDisplay.getRealMetrics(metrics)

        val scaleX = metrics.widthPixels.toFloat() / frameWidth.coerceAtLeast(1)
        val scaleY = metrics.heightPixels.toFloat() / frameHeight.coerceAtLeast(1)

        return decision.copy(
            swipeStart = PointF(decision.swipeStart.x * scaleX, decision.swipeStart.y * scaleY),
            swipeControl = PointF(decision.swipeControl.x * scaleX, decision.swipeControl.y * scaleY),
            swipeEnd = PointF(decision.swipeEnd.x * scaleX, decision.swipeEnd.y * scaleY)
        )
    }

    override fun onCleared() {
        super.onCleared()
        automationJob?.cancel()
        scoreVerifier.close()
    }
}
