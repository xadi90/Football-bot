package com.autopenaltybot.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.autopenaltybot.model.BotPhase
import com.autopenaltybot.model.BotUiState
import com.autopenaltybot.model.ShotOutcome
import com.autopenaltybot.ui.theme.AmberWarn
import com.autopenaltybot.ui.theme.BorderHairline
import com.autopenaltybot.ui.theme.CanvasDark
import com.autopenaltybot.ui.theme.CrimsonStop
import com.autopenaltybot.ui.theme.ElectricBlue
import com.autopenaltybot.ui.theme.ElectricBlueBright
import com.autopenaltybot.ui.theme.EmeraldGreen
import com.autopenaltybot.ui.theme.SurfaceDark
import com.autopenaltybot.ui.theme.SurfaceElevated
import com.autopenaltybot.ui.theme.TextMuted
import com.autopenaltybot.ui.theme.TextPrimary
import kotlin.math.roundToInt

@Composable
fun DashboardScreen(
    state: BotUiState,
    onRequestMediaProjection: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onStartBot: () -> Unit,
    onStopBot: () -> Unit,
    onPauseResume: () -> Unit,
    onEmergencyStop: () -> Unit,
    onResetStats: () -> Unit,
    onToggleAutoPlay: (Boolean) -> Unit,
    onToggleAutoRetry: (Boolean) -> Unit,
    onTargetScoreChange: (Int) -> Unit,
    onSpeedChange: (Float) -> Unit,
    onDelayChange: (Long) -> Unit
) {
    Scaffold(
        containerColor = CanvasDark
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            item {
                HeaderSection(state)
            }

            item {
                ScoreProgressCard(state)
            }

            item {
                MetricsGridCard(state)
            }

            item {
                PrimaryActionControls(
                    state = state,
                    onStartBot = onStartBot,
                    onStopBot = onStopBot,
                    onPauseResume = onPauseResume,
                    onEmergencyStop = onEmergencyStop,
                    onResetStats = onResetStats
                )
            }

            item {
                SmartControlsCard(
                    state = state,
                    onToggleAutoPlay = onToggleAutoPlay,
                    onToggleAutoRetry = onToggleAutoRetry,
                    onTargetScoreChange = onTargetScoreChange,
                    onSpeedChange = onSpeedChange,
                    onDelayChange = onDelayChange
                )
            }

            item {
                PermissionsAndVisionCard(
                    state = state,
                    onRequestMediaProjection = onRequestMediaProjection,
                    onOpenAccessibilitySettings = onOpenAccessibilitySettings
                )
            }

            if (state.recentShots.isNotEmpty()) {
                item {
                    Text(
                        text = "Recent Verified Shots",
                        color = TextPrimary,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 15.sp,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }

                items(state.recentShots.take(10), key = { it.shotNumber }) { shot ->
                    Surface(
                        color = SurfaceDark,
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, BorderHairline),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(
                                    text = "Shot #${shot.shotNumber} · ${shot.zone.label}",
                                    color = TextPrimary,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium
                                )
                                Text(
                                    text = "Score: ${shot.verifiedScoreAfter}",
                                    color = TextMuted,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.sp
                                )
                            }
                            Text(
                                text = if (shot.outcome == ShotOutcome.GOAL) {
                                    "GOAL +${shot.scoreDelta}"
                                } else {
                                    shot.outcome.label.uppercase()
                                },
                                color = if (shot.outcome == ShotOutcome.GOAL) EmeraldGreen else AmberWarn,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 12.sp
                            )
                        }
                    }
                }
            }

            item {
                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }
}

@Composable
private fun HeaderSection(state: BotUiState) {
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Auto Penalty Bot",
                color = TextPrimary,
                fontSize = 22.sp,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = state.phase.name.replace('_', ' '),
                color = when (state.phase) {
                    BotPhase.TARGET_REACHED -> EmeraldGreen
                    BotPhase.EMERGENCY_STOPPED -> CrimsonStop
                    BotPhase.IDLE, BotPhase.PAUSED -> TextMuted
                    else -> ElectricBlueBright
                },
                fontFamily = FontFamily.Monospace,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold
            )
        }
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = state.statusMessage,
            color = TextMuted,
            fontSize = 13.sp
        )
    }
}

@Composable
private fun ScoreProgressCard(state: BotUiState) {
    Surface(
        color = SurfaceDark,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, BorderHairline),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Bottom
            ) {
                Column {
                    Text(
                        text = "Current Verified Score",
                        color = TextMuted,
                        fontSize = 12.sp
                    )
                    Text(
                        text = "${state.currentScore} / ${state.config.targetScore}",
                        color = TextPrimary,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        fontSize = 26.sp
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = "Target: ${state.config.targetScore} pts",
                        color = EmeraldGreen,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = "${state.remainingGoalsEstimate} goals remaining",
                        color = TextMuted,
                        fontSize = 12.sp
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            LinearProgressIndicator(
                progress = { state.progressFraction },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(10.dp)
                    .clip(RoundedCornerShape(5.dp)),
                color = EmeraldGreen,
                trackColor = SurfaceElevated
            )
        }
    }
}

@Composable
private fun MetricsGridCard(state: BotUiState) {
    Surface(
        color = SurfaceDark,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, BorderHairline),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 14.dp, horizontal = 12.dp),
            horizontalArrangement = Arrangement.SpaceEvenly
        ) {
            MetricColumn("Total Goals", state.totalGoals.toString(), EmeraldGreen)
            MetricColumn("Total Shots", state.totalShots.toString(), TextPrimary)
            MetricColumn("Failed", state.failedShots.toString(), AmberWarn)
            MetricColumn("Success Rate", "${state.successRatePercent.roundToInt()}%", ElectricBlueBright)
        }
    }
}

@Composable
private fun MetricColumn(label: String, value: String, valueColor: Color) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            text = value,
            color = valueColor,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold,
            fontSize = 20.sp
        )
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = label,
            color = TextMuted,
            fontSize = 11.sp
        )
    }
}

@Composable
private fun PrimaryActionControls(
    state: BotUiState,
    onStartBot: () -> Unit,
    onStopBot: () -> Unit,
    onPauseResume: () -> Unit,
    onEmergencyStop: () -> Unit,
    onResetStats: () -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Button(
                onClick = if (state.isRunning && !state.isPaused) onStopBot else onStartBot,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (state.isRunning && !state.isPaused) ElectricBlue else EmeraldGreen,
                    contentColor = if (state.isRunning && !state.isPaused) Color.White else Color(0xFF041F15)
                ),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
            ) {
                Text(
                    text = if (state.isRunning && !state.isPaused) "Stop Bot" else "Start Bot",
                    fontWeight = FontWeight.SemiBold
                )
            }

            OutlinedButton(
                onClick = onPauseResume,
                enabled = state.isRunning,
                border = BorderStroke(1.dp, BorderHairline),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
            ) {
                Text(
                    text = if (state.isPaused) "Resume" else "Pause",
                    color = if (state.isRunning) TextPrimary else TextMuted
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Button(
                onClick = onEmergencyStop,
                colors = ButtonDefaults.buttonColors(
                    containerColor = CrimsonStop,
                    contentColor = Color.White
                ),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .weight(1.4f)
                    .height(46.dp)
            ) {
                Text("Emergency Stop", fontWeight = FontWeight.Bold)
            }

            OutlinedButton(
                onClick = onResetStats,
                border = BorderStroke(1.dp, BorderHairline),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(46.dp)
            ) {
                Text("Reset Score", color = TextPrimary)
            }
        }
    }
}

@Composable
private fun SmartControlsCard(
    state: BotUiState,
    onToggleAutoPlay: (Boolean) -> Unit,
    onToggleAutoRetry: (Boolean) -> Unit,
    onTargetScoreChange: (Int) -> Unit,
    onSpeedChange: (Float) -> Unit,
    onDelayChange: (Long) -> Unit
) {
    val targetOptions = listOf(3_000, 6_000, 12_000, 24_000)

    Surface(
        color = SurfaceDark,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, BorderHairline),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Smart Controls",
                color = TextPrimary,
                fontWeight = FontWeight.SemiBold,
                fontSize = 15.sp
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("Auto Play", color = TextPrimary, fontSize = 14.sp)
                    Text("Dispatch adaptive swipe gestures automatically", color = TextMuted, fontSize = 12.sp)
                }
                Switch(
                    checked = state.config.autoPlayEnabled,
                    onCheckedChange = onToggleAutoPlay,
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = Color.White,
                        checkedTrackColor = EmeraldGreen
                    )
                )
            }

            HorizontalDivider(color = BorderHairline)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("Automatic Retry", color = TextPrimary, fontSize = 14.sp)
                    Text("Continue shooting automatically after a save or miss", color = TextMuted, fontSize = 12.sp)
                }
                Switch(
                    checked = state.config.autoRetryEnabled,
                    onCheckedChange = onToggleAutoRetry,
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = Color.White,
                        checkedTrackColor = ElectricBlue
                    )
                )
            }

            HorizontalDivider(color = BorderHairline)

            Column {
                Text("Target Score Selector", color = TextPrimary, fontSize = 13.sp)
                Spacer(modifier = Modifier.height(6.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    targetOptions.forEach { target ->
                        val selected = state.config.targetScore == target
                        FilterChip(
                            selected = selected,
                            onClick = { onTargetScoreChange(target) },
                            label = {
                                Text(
                                    text = target.toString(),
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.sp
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = ElectricBlue,
                                selectedLabelColor = Color.White,
                                containerColor = SurfaceElevated,
                                labelColor = TextMuted
                            ),
                            border = FilterChipDefaults.filterChipBorder(
                                enabled = true,
                                selected = selected,
                                borderColor = BorderHairline
                            )
                        )
                    }
                }
            }

            Column {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Shooting Speed", color = TextPrimary, fontSize = 13.sp)
                    Text(
                        text = "${String.format("%.1f", state.config.shootingSpeedMultiplier)}x",
                        color = ElectricBlueBright,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 13.sp
                    )
                }
                Slider(
                    value = state.config.shootingSpeedMultiplier,
                    onValueChange = onSpeedChange,
                    valueRange = 0.6f..1.6f,
                    colors = SliderDefaults.colors(
                        thumbColor = ElectricBlueBright,
                        activeTrackColor = ElectricBlue
                    )
                )
            }

            Column {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Delay Between Shots", color = TextPrimary, fontSize = 13.sp)
                    Text(
                        text = "${state.config.delayBetweenShotsMs} ms",
                        color = EmeraldGreen,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 13.sp
                    )
                }
                Slider(
                    value = state.config.delayBetweenShotsMs.toFloat(),
                    onValueChange = { onDelayChange(it.roundToInt().toLong()) },
                    valueRange = 400f..3000f,
                    colors = SliderDefaults.colors(
                        thumbColor = EmeraldGreen,
                        activeTrackColor = EmeraldGreen
                    )
                )
            }
        }
    }
}

@Composable
private fun PermissionsAndVisionCard(
    state: BotUiState,
    onRequestMediaProjection: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit
) {
    Surface(
        color = SurfaceDark,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, BorderHairline),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                text = "Authorized Android Services",
                color = TextPrimary,
                fontWeight = FontWeight.SemiBold,
                fontSize = 15.sp
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Screen Capture (MediaProjection)", color = TextPrimary, fontSize = 13.sp)
                    Text(
                        text = if (state.isCaptureReady) "Active" else "Permission required",
                        color = if (state.isCaptureReady) EmeraldGreen else AmberWarn,
                        fontSize = 12.sp
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                OutlinedButton(
                    onClick = onRequestMediaProjection,
                    border = BorderStroke(1.dp, BorderHairline),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text(if (state.isCaptureReady) "Granted" else "Grant", color = TextPrimary, fontSize = 12.sp)
                }
            }

            HorizontalDivider(color = BorderHairline)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Gesture Engine (AccessibilityService)", color = TextPrimary, fontSize = 13.sp)
                    Text(
                        text = if (state.isAccessibilityReady) "Connected" else "Enable in Settings",
                        color = if (state.isAccessibilityReady) EmeraldGreen else AmberWarn,
                        fontSize = 12.sp
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                OutlinedButton(
                    onClick = onOpenAccessibilitySettings,
                    border = BorderStroke(1.dp, BorderHairline),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text(if (state.isAccessibilityReady) "Enabled" else "Open Settings", color = TextPrimary, fontSize = 12.sp)
                }
            }

            state.latestAnalysis?.let { analysis ->
                HorizontalDivider(color = BorderHairline)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(SurfaceElevated, RoundedCornerShape(8.dp))
                        .padding(10.dp)
                ) {
                    Text(
                        text = "Vision: ${analysis.screenWidth}x${analysis.screenHeight} · " +
                            "Keeper=${analysis.goalkeeper?.direction?.name ?: "N/A"} · " +
                            "Target=${analysis.recommendedShot?.zone?.label ?: "Scanning"} · " +
                            "${analysis.processingTimeMs}ms",
                        color = TextMuted,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp
                    )
                }
            }
        }
    }
}
