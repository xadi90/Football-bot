package com.autopenaltybot.vision

import android.graphics.Bitmap
import android.graphics.PointF
import android.graphics.RectF
import android.os.SystemClock
import com.autopenaltybot.model.BallDetection
import com.autopenaltybot.model.BotConfig
import com.autopenaltybot.model.FrameAnalysis
import com.autopenaltybot.model.GoalkeeperDetection
import com.autopenaltybot.model.GoalpostDetection
import com.autopenaltybot.model.KeeperDirection
import com.autopenaltybot.model.ShotDecision
import com.autopenaltybot.model.ShootingZone
import org.opencv.android.OpenCVLoader
import org.opencv.android.Utils
import org.opencv.core.Core
import org.opencv.core.CvType
import org.opencv.core.Mat
import org.opencv.core.MatOfPoint
import org.opencv.core.Scalar
import org.opencv.core.Size
import org.opencv.imgproc.Imgproc
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Resolution-adaptive Computer Vision pipeline using OpenCV.
 * Detects goalpost geometry, goalkeeper position + lateral velocity vector,
 * penalty spot ball centroid, and computes an optimal upward swipe trajectory
 * targeting the highest-openness goal zone.
 */
class ScreenAnalyzer {

    private var openCvInitialized = false
    private var previousKeeperXNorm: Float? = null
    private var previousFrameTimestampMs: Long = 0L
    private var smoothedVelocityX: Float = 0f

    init {
        openCvInitialized = runCatching { OpenCVLoader.initLocal() }.getOrDefault(false)
    }

    fun analyzeFrame(
        frame: Bitmap,
        config: BotConfig,
        ocrScoreRead: Int?,
        bannerOutcomeHint: com.autopenaltybot.model.ShotOutcome?
    ): FrameAnalysis {
        val startMs = SystemClock.elapsedRealtime()
        val width = frame.width
        val height = frame.height

        if (!openCvInitialized) {
            openCvInitialized = runCatching { OpenCVLoader.initLocal() }.getOrDefault(false)
        }

        val goalpost = if (openCvInitialized) {
            detectGoalpostOpenCv(frame)
        } else {
            detectGoalpostFallback(frame)
        }

        val keeper = if (goalpost != null && openCvInitialized) {
            detectGoalkeeperOpenCv(frame, goalpost.bounds, startMs)
        } else if (goalpost != null) {
            detectGoalkeeperFallback(frame, goalpost.bounds, startMs)
        } else {
            null
        }

        val ball = if (openCvInitialized) {
            detectBallOpenCv(frame)
        } else {
            detectBallFallback(frame)
        }

        val isGameScreen = goalpost != null && ball != null && goalpost.confidence >= 0.45f

        val decision = if (isGameScreen && goalpost != null && keeper != null && ball != null && ball.isReadyAtSpot) {
            computeOptimalShot(
                screenWidth = width,
                screenHeight = height,
                goalpost = goalpost.bounds,
                keeper = keeper,
                ball = ball,
                config = config
            )
        } else {
            null
        }

        val elapsed = SystemClock.elapsedRealtime() - startMs

        return FrameAnalysis(
            screenWidth = width,
            screenHeight = height,
            isGameScreenActive = isGameScreen,
            goalpost = goalpost,
            goalkeeper = keeper,
            ball = ball,
            recommendedShot = decision,
            ocrScoreRead = ocrScoreRead,
            bannerOutcomeHint = bannerOutcomeHint,
            processingTimeMs = elapsed
        )
    }

    private fun detectGoalpostOpenCv(bitmap: Bitmap): GoalpostDetection? {
        val rgba = Mat()
        val hsv = Mat()
        val whiteMask = Mat()
        val edges = Mat()
        val lines = Mat()

        return try {
            Utils.bitmapToMat(bitmap, rgba)
            // Focus on upper-middle ROI (12%..56% of screen height) where goalpost resides on all aspect ratios
            val roiTop = (bitmap.height * 0.12f).toInt()
            val roiBottom = (bitmap.height * 0.56f).toInt()
            val roiRect = org.opencv.core.Rect(0, roiTop, bitmap.width, roiBottom - roiTop)
            val roiMat = Mat(rgba, roiRect)

            Imgproc.cvtColor(roiMat, hsv, Imgproc.COLOR_RGBA2RGB)
            Imgproc.cvtColor(hsv, hsv, Imgproc.COLOR_RGB2HSV)

            // White goalposts: low saturation, high value
            Core.inRange(hsv, Scalar(0.0, 0.0, 195.0), Scalar(180.0, 55.0, 255.0), whiteMask)

            val kernel = Imgproc.getStructuringElement(Imgproc.MORPH_RECT, Size(5.0, 5.0))
            Imgproc.morphologyEx(whiteMask, whiteMask, Imgproc.MORPH_CLOSE, kernel)
            Imgproc.Canny(whiteMask, edges, 60.0, 160.0)

            val minLineWidth = bitmap.width * 0.30
            Imgproc.HoughLinesP(edges, lines, 1.0, Math.PI / 180.0, 45, minLineWidth, 25.0)

            var bestCrossbarY = -1f
            var minX = Float.MAX_VALUE
            var maxX = 0f

            for (i in 0 until lines.rows()) {
                val vec = lines.get(i, 0) ?: continue
                val x1 = vec[0].toFloat()
                val y1 = vec[1].toFloat()
                val x2 = vec[2].toFloat()
                val y2 = vec[3].toFloat()
                val dx = abs(x2 - x1)
                val dy = abs(y2 - y1)

                // Horizontal crossbar candidate
                if (dx > bitmap.width * 0.30f && dy < bitmap.height * 0.03f) {
                    val avgY = roiTop + (y1 + y2) * 0.5f
                    if (bestCrossbarY < 0f || avgY < bestCrossbarY) {
                        bestCrossbarY = avgY
                    }
                    minX = min(minX, min(x1, x2))
                    maxX = max(maxX, max(x1, x2))
                }
            }

            roiMat.release()
            kernel.release()

            if (bestCrossbarY > 0f && maxX > minX + bitmap.width * 0.25f) {
                val goalWidth = maxX - minX
                val goalHeight = goalWidth * 0.38f // Standard FIFA goal aspect ratio scaled in perspective
                val bounds = RectF(
                    minX.coerceIn(0f, bitmap.width.toFloat()),
                    bestCrossbarY.coerceIn(0f, bitmap.height.toFloat()),
                    maxX.coerceIn(0f, bitmap.width.toFloat()),
                    (bestCrossbarY + goalHeight).coerceIn(0f, bitmap.height.toFloat())
                )
                GoalpostDetection(bounds = bounds, confidence = 0.90f)
            } else {
                detectGoalpostFallback(bitmap)
            }
        } catch (_: Throwable) {
            detectGoalpostFallback(bitmap)
        } finally {
            rgba.release()
            hsv.release()
            whiteMask.release()
            edges.release()
            lines.release()
        }
    }

    private fun detectGoalkeeperOpenCv(
        bitmap: Bitmap,
        goalBounds: RectF,
        timestampMs: Long
    ): GoalkeeperDetection {
        val rgba = Mat()
        val hsv = Mat()
        val kitMask = Mat()
        val hierarchy = Mat()
        val contours = ArrayList<MatOfPoint>()

        return try {
            Utils.bitmapToMat(bitmap, rgba)
            val rx = goalBounds.left.toInt().coerceIn(0, bitmap.width - 2)
            val ry = goalBounds.top.toInt().coerceIn(0, bitmap.height - 2)
            val rw = goalBounds.width().toInt().coerceIn(2, bitmap.width - rx)
            val rh = goalBounds.height().toInt().coerceIn(2, bitmap.height - ry)
            val goalRoi = Mat(rgba, org.opencv.core.Rect(rx, ry, rw, rh))

            Imgproc.cvtColor(goalRoi, hsv, Imgproc.COLOR_RGBA2RGB)
            Imgproc.cvtColor(hsv, hsv, Imgproc.COLOR_RGB2HSV)

            // Detect high-saturation goalkeeper jersey/gloves (yellow, red, orange, neon green, cyan)
            // while excluding white goalposts and dark net background.
            Core.inRange(hsv, Scalar(0.0, 95.0, 75.0), Scalar(180.0, 255.0, 255.0), kitMask)

            val kernel = Imgproc.getStructuringElement(Imgproc.MORPH_ELLIPSE, Size(7.0, 7.0))
            Imgproc.morphologyEx(kitMask, kitMask, Imgproc.MORPH_OPEN, kernel)
            Imgproc.morphologyEx(kitMask, kitMask, Imgproc.MORPH_DILATE, kernel)

            Imgproc.findContours(kitMask, contours, hierarchy, Imgproc.RETR_EXTERNAL, Imgproc.CHAIN_APPROX_SIMPLE)

            var bestRect: org.opencv.core.Rect? = null
            var bestArea = 0.0
            for (contour in contours) {
                val area = Imgproc.contourArea(contour)
                if (area > bestArea && area > (rw * rh * 0.015)) {
                    bestArea = area
                    bestRect = Imgproc.boundingRect(contour)
                }
                contour.release()
            }

            goalRoi.release()
            kernel.release()

            val keeperBounds = if (bestRect != null) {
                RectF(
                    (rx + bestRect.x).toFloat(),
                    (ry + bestRect.y).toFloat(),
                    (rx + bestRect.x + bestRect.width).toFloat(),
                    (ry + bestRect.y + bestRect.height).toFloat()
                )
            } else {
                // Fallback to vertical column luminance variance inside goal bounds
                return detectGoalkeeperFallback(bitmap, goalBounds, timestampMs)
            }

            buildKeeperTelemetry(keeperBounds, goalBounds, timestampMs, confidence = 0.88f)
        } catch (_: Throwable) {
            detectGoalkeeperFallback(bitmap, goalBounds, timestampMs)
        } finally {
            rgba.release()
            hsv.release()
            kitMask.release()
            hierarchy.release()
        }
    }

    private fun detectBallOpenCv(bitmap: Bitmap): BallDetection? {
        val rgba = Mat()
        val gray = Mat()
        val circles = Mat()

        return try {
            Utils.bitmapToMat(bitmap, rgba)
            val roiTop = (bitmap.height * 0.58f).toInt()
            val roiHeight = (bitmap.height * 0.34f).toInt().coerceAtMost(bitmap.height - roiTop)
            val ballRoi = Mat(rgba, org.opencv.core.Rect(0, roiTop, bitmap.width, roiHeight))

            Imgproc.cvtColor(ballRoi, gray, Imgproc.COLOR_RGBA2GRAY)
            Imgproc.GaussianBlur(gray, gray, Size(9.0, 9.0), 2.0, 2.0)

            val minRadius = (bitmap.width * 0.025).toInt().coerceAtLeast(10)
            val maxRadius = (bitmap.width * 0.095).toInt().coerceAtLeast(minRadius + 8)

            Imgproc.HoughCircles(
                gray,
                circles,
                Imgproc.HOUGH_GRADIENT,
                1.2,
                bitmap.width * 0.15,
                110.0,
                28.0,
                minRadius,
                maxRadius
            )

            ballRoi.release()

            if (circles.cols() > 0) {
                var bestCenter = PointF(bitmap.width * 0.5f, bitmap.height * 0.78f)
                var bestRadius = minRadius.toFloat()
                var bestScore = Float.MAX_VALUE

                for (i in 0 until circles.cols()) {
                    val data = circles.get(0, i) ?: continue
                    val cx = data[0].toFloat()
                    val cy = roiTop + data[1].toFloat()
                    val r = data[2].toFloat()
                    // Prefer circles near horizontal center penalty spot
                    val centerDist = abs(cx - bitmap.width * 0.5f)
                    if (centerDist < bestScore) {
                        bestScore = centerDist
                        bestCenter = PointF(cx, cy)
                        bestRadius = r
                    }
                }

                val isCentered = abs(bestCenter.x - bitmap.width * 0.5f) < bitmap.width * 0.14f
                BallDetection(
                    center = bestCenter,
                    radiusPx = bestRadius,
                    isReadyAtSpot = isCentered,
                    confidence = 0.87f
                )
            } else {
                detectBallFallback(bitmap)
            }
        } catch (_: Throwable) {
            detectBallFallback(bitmap)
        } finally {
            rgba.release()
            gray.release()
            circles.release()
        }
    }

    /**
     * Pure-Kotlin pixel projection fallback if OpenCV native binary is unavailable in emulator/preview.
     */
    private fun detectGoalpostFallback(bitmap: Bitmap): GoalpostDetection? {
        val w = bitmap.width
        val h = bitmap.height
        val startY = (h * 0.14f).toInt()
        val endY = (h * 0.42f).toInt()
        val stepX = max(2, w / 160)

        var bestRow = -1
        var bestWhiteSpan = 0
        var bestLeft = w
        var bestRight = 0

        for (y in startY until endY step 2) {
            var span = 0
            var left = -1
            var right = -1
            for (x in (w * 0.10f).toInt() until (w * 0.90f).toInt() step stepX) {
                val pixel = bitmap.getPixel(x, y)
                val r = (pixel shr 16) and 0xFF
                val g = (pixel shr 8) and 0xFF
                val b = pixel and 0xFF
                if (r > 210 && g > 210 && b > 210) {
                    if (left == -1) left = x
                    right = x
                    span += stepX
                }
            }
            if (span > bestWhiteSpan && right - left > w * 0.35f) {
                bestWhiteSpan = span
                bestRow = y
                bestLeft = left
                bestRight = right
            }
        }

        if (bestRow < 0) return null
        val goalWidth = (bestRight - bestLeft).toFloat()
        val goalHeight = goalWidth * 0.38f
        return GoalpostDetection(
            bounds = RectF(bestLeft.toFloat(), bestRow.toFloat(), bestRight.toFloat(), bestRow + goalHeight),
            confidence = 0.68f
        )
    }

    private fun detectGoalkeeperFallback(
        bitmap: Bitmap,
        goalBounds: RectF,
        timestampMs: Long
    ): GoalkeeperDetection {
        val left = goalBounds.left.toInt().coerceIn(0, bitmap.width - 1)
        val right = goalBounds.right.toInt().coerceIn(left + 1, bitmap.width)
        val top = (goalBounds.top + goalBounds.height() * 0.25f).toInt().coerceIn(0, bitmap.height - 1)
        val bottom = goalBounds.bottom.toInt().coerceIn(top + 1, bitmap.height)

        val buckets = 12
        val bucketWidth = max(1, (right - left) / buckets)
        var maxEnergy = -1
        var bestBucket = buckets / 2

        for (b in 0 until buckets) {
            var energy = 0
            val bxStart = left + b * bucketWidth
            val bxEnd = min(right, bxStart + bucketWidth)
            for (y in top until bottom step 4) {
                for (x in bxStart until bxEnd step 3) {
                    val p = bitmap.getPixel(x, y)
                    val red = (p shr 16) and 0xFF
                    val green = (p shr 8) and 0xFF
                    val blue = p and 0xFF
                    val saturationProxy = max(red, max(green, blue)) - min(red, min(green, blue))
                    if (saturationProxy > 55) energy++
                }
            }
            if (energy > maxEnergy) {
                maxEnergy = energy
                bestBucket = b
            }
        }

        val centerX = left + (bestBucket + 0.5f) * bucketWidth
        val keeperWidth = goalBounds.width() * 0.14f
        val bounds = RectF(
            (centerX - keeperWidth * 0.5f).coerceAtLeast(goalBounds.left),
            goalBounds.top + goalBounds.height() * 0.18f,
            (centerX + keeperWidth * 0.5f).coerceAtMost(goalBounds.right),
            goalBounds.bottom
        )
        return buildKeeperTelemetry(bounds, goalBounds, timestampMs, confidence = 0.64f)
    }

    private fun detectBallFallback(bitmap: Bitmap): BallDetection {
        val w = bitmap.width
        val h = bitmap.height
        val searchTop = (h * 0.65f).toInt()
        val searchBottom = (h * 0.88f).toInt()
        val searchLeft = (w * 0.35f).toInt()
        val searchRight = (w * 0.65f).toInt()

        var sumX = 0L
        var sumY = 0L
        var count = 0

        for (y in searchTop until searchBottom step 4) {
            for (x in searchLeft until searchRight step 4) {
                val p = bitmap.getPixel(x, y)
                val r = (p shr 16) and 0xFF
                val g = (p shr 8) and 0xFF
                val b = p and 0xFF
                if (r > 220 && g > 220 && b > 220) {
                    sumX += x
                    sumY += y
                    count++
                }
            }
        }

        val center = if (count > 12) {
            PointF((sumX / count).toFloat(), (sumY / count).toFloat())
        } else {
            PointF(w * 0.5f, h * 0.77f)
        }

        return BallDetection(
            center = center,
            radiusPx = w * 0.048f,
            isReadyAtSpot = count > 8,
            confidence = if (count > 12) 0.72f else 0.45f
        )
    }

    private fun buildKeeperTelemetry(
        keeperBounds: RectF,
        goalBounds: RectF,
        timestampMs: Long,
        confidence: Float
    ): GoalkeeperDetection {
        val currentNorm = ((keeperBounds.centerX() - goalBounds.left) / goalBounds.width().coerceAtLeast(1f))
            .coerceIn(0f, 1f)

        val prevX = previousKeeperXNorm
        val dtSec = ((timestampMs - previousFrameTimestampMs) / 1000f).coerceAtLeast(0.016f)
        val rawVelocity = if (prevX != null && previousFrameTimestampMs > 0L) {
            (currentNorm - prevX) / dtSec
        } else {
            0f
        }

        smoothedVelocityX = smoothedVelocityX * 0.55f + rawVelocity * 0.45f
        previousKeeperXNorm = currentNorm
        previousFrameTimestampMs = timestampMs

        val direction = when {
            smoothedVelocityX > 0.12f -> KeeperDirection.RIGHT
            smoothedVelocityX < -0.12f -> KeeperDirection.LEFT
            else -> KeeperDirection.STATIONARY
        }

        // Predict keeper's normalized X position ~340ms after swipe initiation
        val predictedX = (currentNorm + smoothedVelocityX * 0.34f).coerceIn(0.08f, 0.92f)

        return GoalkeeperDetection(
            bounds = keeperBounds,
            centerXNormalized = currentNorm,
            velocityXPerSec = smoothedVelocityX,
            direction = direction,
            predictedCenterX = predictedX,
            confidence = confidence
        )
    }

    /**
     * Evaluates 5 goal zones against the goalkeeper's current & predicted position,
     * selecting the widest open zone and computing a natural curved swipe gesture.
     */
    private fun computeOptimalShot(
        screenWidth: Int,
        screenHeight: Int,
        goalpost: RectF,
        keeper: GoalkeeperDetection,
        ball: BallDetection,
        config: BotConfig
    ): ShotDecision {
        data class Candidate(val zone: ShootingZone, val normX: Float, val normY: Float, val openness: Float)

        val keeperX = keeper.predictedCenterX
        val candidates = listOf(
            Candidate(ShootingZone.TOP_LEFT, 0.16f, 0.24f, abs(0.16f - keeperX) + 0.14f),
            Candidate(ShootingZone.TOP_RIGHT, 0.84f, 0.24f, abs(0.84f - keeperX) + 0.14f),
            Candidate(ShootingZone.TOP_CENTER, 0.50f, 0.20f, abs(0.50f - keeperX) + 0.04f),
            Candidate(ShootingZone.LOW_LEFT, 0.18f, 0.74f, abs(0.18f - keeperX) + 0.08f),
            Candidate(ShootingZone.LOW_RIGHT, 0.82f, 0.74f, abs(0.82f - keeperX) + 0.08f)
        )

        val best = candidates.maxBy { it.openness }

        val targetX = goalpost.left + goalpost.width() * best.normX
        val targetY = goalpost.top + goalpost.height() * best.normY

        val start = PointF(ball.center.x, ball.center.y)
        // Slight realistic curve control point to clear keeper reach
        val curveOffset = (targetX - start.x) * 0.16f
        val control = PointF(
            (start.x + targetX) * 0.5f - curveOffset,
            (start.y + targetY) * 0.5f
        )

        // Extend swipe slightly past crossbar/target proportionally to screen height and speed multiplier
        val speedFactor = config.shootingSpeedMultiplier.coerceIn(0.6f, 1.6f)
        val swipeEndX = (start.x + (targetX - start.x) * 1.05f).coerceIn(screenWidth * 0.08f, screenWidth * 0.92f)
        val swipeEndY = (targetY - screenHeight * 0.03f).coerceIn(screenHeight * 0.08f, start.y - screenHeight * 0.22f)

        val baseDurationMs = 230L
        val durationMs = (baseDurationMs / speedFactor).toLong().coerceIn(110L, 420L)

        return ShotDecision(
            zone = best.zone,
            swipeStart = start,
            swipeControl = control,
            swipeEnd = PointF(swipeEndX, swipeEndY),
            durationMs = durationMs,
            zoneOpennessScore = best.openness.coerceIn(0f, 1f)
        )
    }

    fun resetTracking() {
        previousKeeperXNorm = null
        previousFrameTimestampMs = 0L
        smoothedVelocityX = 0f
    }
}
