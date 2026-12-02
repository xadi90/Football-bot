package com.autopenaltybot

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.core.content.ContextCompat
import com.autopenaltybot.capture.ScreenCaptureService
import com.autopenaltybot.engine.BotController
import com.autopenaltybot.ui.DashboardScreen
import com.autopenaltybot.ui.theme.AutoPenaltyBotTheme

class MainActivity : ComponentActivity() {

    private val botController: BotController by viewModels()

    private val mediaProjectionLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (result.resultCode == Activity.RESULT_OK && result.data != null) {
                val serviceIntent = Intent(this, ScreenCaptureService::class.java).apply {
                    putExtra(ScreenCaptureService.EXTRA_RESULT_CODE, result.resultCode)
                    putExtra(ScreenCaptureService.EXTRA_RESULT_DATA, result.data)
                }
                ContextCompat.startForegroundService(this, serviceIntent)
            }
        }

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ -> }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        requestNotificationPermissionIfNeeded()

        setContent {
            AutoPenaltyBotTheme {
                val uiState by botController.uiState.collectAsState()

                DashboardScreen(
                    state = uiState,
                    onRequestMediaProjection = ::launchMediaProjectionConsent,
                    onOpenAccessibilitySettings = ::openAccessibilitySettings,
                    onStartBot = botController::startBot,
                    onStopBot = botController::stopBot,
                    onPauseResume = {
                        if (uiState.isPaused) botController.resumeBot() else botController.pauseBot()
                    },
                    onEmergencyStop = botController::emergencyStop,
                    onResetStats = botController::resetSessionStats,
                    onToggleAutoPlay = { enabled ->
                        botController.updateConfig { it.copy(autoPlayEnabled = enabled) }
                    },
                    onToggleAutoRetry = { enabled ->
                        botController.updateConfig { it.copy(autoRetryEnabled = enabled) }
                    },
                    onTargetScoreChange = { target ->
                        botController.updateConfig { it.copy(targetScore = target) }
                    },
                    onSpeedChange = { speed ->
                        botController.updateConfig { it.copy(shootingSpeedMultiplier = speed) }
                    },
                    onDelayChange = { delayMs ->
                        botController.updateConfig { it.copy(delayBetweenShotsMs = delayMs) }
                    }
                )
            }
        }
    }

    private fun launchMediaProjectionConsent() {
        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        mediaProjectionLauncher.launch(manager.createScreenCaptureIntent())
    }

    private fun openAccessibilitySettings() {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(intent)
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }
}
