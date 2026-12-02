package com.autopenaltybot.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val CanvasDark = Color(0xFF080D16)
val SurfaceDark = Color(0xFF0F172A)
val SurfaceElevated = Color(0xFF162033)
val BorderHairline = Color(0xFF1E293B)
val ElectricBlue = Color(0xFF2563EB)
val ElectricBlueBright = Color(0xFF60A5FA)
val EmeraldGreen = Color(0xFF10B981)
val CrimsonStop = Color(0xFFDC2626)
val AmberWarn = Color(0xFFF59E0B)
val TextPrimary = Color(0xFFF1F5F9)
val TextMuted = Color(0xFF94A3B8)

private val AutoPenaltyColorScheme = darkColorScheme(
    primary = ElectricBlue,
    onPrimary = Color.White,
    secondary = EmeraldGreen,
    onSecondary = Color(0xFF032318),
    tertiary = ElectricBlueBright,
    background = CanvasDark,
    onBackground = TextPrimary,
    surface = SurfaceDark,
    onSurface = TextPrimary,
    surfaceVariant = SurfaceElevated,
    onSurfaceVariant = TextMuted,
    outline = BorderHairline,
    error = CrimsonStop,
    onError = Color.White
)

private val AutoPenaltyTypography = Typography(
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        color = TextPrimary
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
        color = TextPrimary
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        color = TextMuted
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        color = TextMuted
    )
)

@Composable
fun AutoPenaltyBotTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = AutoPenaltyColorScheme,
        typography = AutoPenaltyTypography,
        content = content
    )
}
