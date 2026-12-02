package com.autopenaltybot.accessibility

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.view.accessibility.AccessibilityEvent
import com.autopenaltybot.model.ShotDecision
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * Authorized Android AccessibilityService that dispatches smooth, curved upward swipe gestures
 * computed dynamically from ScreenAnalyzer detections. Prevents overlapping gestures during animations
 * and supports instant emergency cancellation.
 */
class PenaltyAccessibilityService : AccessibilityService() {

    private var activePackageName: String? = null
    private var isGestureInFlight = false

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        _isConnected.value = true
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = event?.packageName?.toString()
        if (!pkg.isNullOrBlank()) {
            activePackageName = pkg
        }
    }

    override fun onInterrupt() {
        isGestureInFlight = false
    }

    override fun onDestroy() {
        super.onDestroy()
        if (instance === this) {
            instance = null
        }
        _isConnected.value = false
        isGestureInFlight = false
    }

    fun isOwnAppForeground(): Boolean = activePackageName == packageName

    suspend fun performPenaltySwipe(decision: ShotDecision): Boolean {
        if (isGestureInFlight) return false
        isGestureInFlight = true

        val path = Path().apply {
            moveTo(decision.swipeStart.x, decision.swipeStart.y)
            quadTo(
                decision.swipeControl.x,
                decision.swipeControl.y,
                decision.swipeEnd.x,
                decision.swipeEnd.y
            )
        }

        val stroke = GestureDescription.StrokeDescription(path, 0L, decision.durationMs)
        val gesture = GestureDescription.Builder()
            .addStroke(stroke)
            .build()

        return suspendCancellableCoroutine { continuation ->
            val dispatched = dispatchGesture(
                gesture,
                object : GestureResultCallback() {
                    override fun onCompleted(gestureDescription: GestureDescription?) {
                        isGestureInFlight = false
                        if (continuation.isActive) continuation.resume(true)
                    }

                    override fun onCancelled(gestureDescription: GestureDescription?) {
                        isGestureInFlight = false
                        if (continuation.isActive) continuation.resume(false)
                    }
                },
                null
            )

            if (!dispatched) {
                isGestureInFlight = false
                if (continuation.isActive) continuation.resume(false)
            }
        }
    }

    companion object {
        @Volatile
        var instance: PenaltyAccessibilityService? = null
            private set

        private val _isConnected = MutableStateFlow(false)
        val isConnected: StateFlow<Boolean> = _isConnected.asStateFlow()
    }
}
