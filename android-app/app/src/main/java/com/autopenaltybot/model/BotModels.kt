package com.autopenaltybot.model

import android.graphics.PointF
import android.graphics.RectF

enum class BotPhase {
    IDLE,
    CALIBRATING,
    SCANNING_KEEPER,
    AIMING,
    EXECUTING_SWIPE,
    AWAITING_OUTCOME,
    RETRY_COOLDOWN,
    PAUSED,
    TARGET_REACHED,
    EMERGENCY_STOPPED
}

enum class ShootingZone(val label: String) {
    TOP_LEFT("Top Left"),
    TOP_CENTER("Top Center"),
    TOP_RIGHT("Top Right"),
    LOW_LEFT("Low Left"),
    LOW_RIGHT("Low Right")
}

enum class ShotOutcome(val label: String) {
    GOAL("Goal"),
    SAVED("Saved"),
    MISS("Miss"),
    UNVERIFIED("Unverified")
}

enum class KeeperDirection {
    LEFT,
    STATIONARY,
    RIGHT
}

data class GoalpostDetection(
    val bounds: RectF,
    val confidence: Float
)

data class GoalkeeperDetection(
    val bounds: RectF,
    val centerXNormalized: Float,
    val velocityXPerSec: Float,
    val direction: KeeperDirection,
    val predictedCenterX: Float,
    val confidence: Float
)

data class BallDetection(
    val center: PointF,
    val radiusPx: Float,
    val isReadyAtSpot: Boolean,
    val confidence: Float
)

data class ShotDecision(
    val zone: ShootingZone,
    val swipeStart: PointF,
    val swipeControl: PointF,
    val swipeEnd: PointF,
    val durationMs: Long,
    val zoneOpennessScore: Float
)

data class FrameAnalysis(
    val screenWidth: Int,
    val screenHeight: Int,
    val isGameScreenActive: Boolean,
    val goalpost: GoalpostDetection?,
    val goalkeeper: GoalkeeperDetection?,
    val ball: BallDetection?,
    val recommendedShot: ShotDecision?,
    val ocrScoreRead: Int?,
    val bannerOutcomeHint: ShotOutcome?,
    val processingTimeMs: Long
)

data class ShotRecord(
    val shotNumber: Int,
    val zone: ShootingZone,
    val outcome: ShotOutcome,
    val verifiedScoreAfter: Int,
    val scoreDelta: Int,
    val timestampMs: Long
)

data class BotConfig(
    val targetScore: Int = 12_000,
    val pointsPerGoal: Int = 100,
    val autoPlayEnabled: Boolean = true,
    val autoRetryEnabled: Boolean = true,
    val shootingSpeedMultiplier: Float = 1.0f, // 0.6x (controlled) to 1.6x (fast power shot)
    val delayBetweenShotsMs: Long = 1_100L,
    val animationWaitTimeoutMs: Long = 2_800L
)

data class BotUiState(
    val phase: BotPhase = BotPhase.IDLE,
    val isRunning: Boolean = false,
    val isPaused: Boolean = false,
    val isCaptureReady: Boolean = false,
    val isAccessibilityReady: Boolean = false,
    val currentScore: Int = 0,
    val totalGoals: Int = 0,
    val totalShots: Int = 0,
    val failedShots: Int = 0,
    val config: BotConfig = BotConfig(),
    val latestAnalysis: FrameAnalysis? = null,
    val recentShots: List<ShotRecord> = emptyList(),
    val statusMessage: String = "Grant Screen Capture and Accessibility permissions to begin."
) {
    val successRatePercent: Float
        get() = if (totalShots == 0) 0f else (totalGoals.toFloat() / totalShots.toFloat()) * 100f

    val progressFraction: Float
        get() = if (config.targetScore <= 0) 0f
        else (currentScore.toFloat() / config.targetScore.toFloat()).coerceIn(0f, 1f)

    val remainingGoalsEstimate: Int
        get() = ((config.targetScore - currentScore).coerceAtLeast(0)) / config.pointsPerGoal.coerceAtLeast(1)
}
