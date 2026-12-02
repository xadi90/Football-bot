package com.autopenaltybot.vision

import android.graphics.Bitmap
import com.autopenaltybot.model.ShotOutcome
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

data class OcrHudResult(
    val detectedScore: Int?,
    val outcomeHint: ShotOutcome?
)

/**
 * Verifies actual on-screen score changes and shot outcome banners using ML Kit Text Recognition.
 * Never assumes a shot was a goal; only increments verified totals when the game's rendered HUD
 * score genuinely increases (e.g. +100 points).
 */
class ScoreVerifier {

    private val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    suspend fun readScoreAndBanner(frame: Bitmap): OcrHudResult {
        val width = frame.width
        val height = frame.height

        // Top HUD strip (top 22% of screen) where penalty games display Score + Goal/Save banners
        val hudHeight = (height * 0.26f).toInt().coerceIn(1, height)
        val hudCrop = Bitmap.createBitmap(frame, 0, 0, width, hudHeight)

        return try {
            val text = recognizeText(hudCrop).uppercase()
            val parsedScore = extractScoreValue(text)
            val outcomeHint = when {
                text.contains("GOAL") || text.contains("+100") -> ShotOutcome.GOAL
                text.contains("SAVED") || text.contains("BLOCKED") -> ShotOutcome.SAVED
                text.contains("MISS") || text.contains("WIDE") || text.contains("POST") -> ShotOutcome.MISS
                else -> null
            }
            OcrHudResult(detectedScore = parsedScore, outcomeHint = outcomeHint)
        } finally {
            if (!hudCrop.isRecycled) {
                hudCrop.recycle()
            }
        }
    }

    private fun extractScoreValue(upperText: String): Int? {
        // Match explicit SCORE labels first, e.g. "SCORE 300" or "SCORE: 1,200"
        val labeledRegex = Regex("""SCORE[:\s]*([0-9][0-9,\.]{0,6})""")
        val labeledMatch = labeledRegex.find(upperText)
        if (labeledMatch != null) {
            return labeledMatch.groupValues[1].replace(",", "").replace(".", "").toIntOrNull()
        }

        // Otherwise inspect multi-digit multiples of 100 in the HUD strip (0..99900)
        val numberRegex = Regex("""\b([0-9]{1,5})\b""")
        val candidates = numberRegex.findAll(upperText)
            .mapNotNull { it.groupValues[1].toIntOrNull() }
            .filter { it == 0 || (it % 100 == 0 && it in 100..50_000) }
            .toList()

        return candidates.maxOrNull()
    }

    private suspend fun recognizeText(bitmap: Bitmap): String =
        suspendCancellableCoroutine { continuation ->
            val image = InputImage.fromBitmap(bitmap, 0)
            recognizer.process(image)
                .addOnSuccessListener { result ->
                    if (continuation.isActive) {
                        continuation.resume(result.text)
                    }
                }
                .addOnFailureListener {
                    if (continuation.isActive) {
                        continuation.resume("")
                    }
                }
        }

    fun close() {
        recognizer.close()
    }
}
