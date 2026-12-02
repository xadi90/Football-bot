import {
  KeeperDirection,
  ShootingZone,
  ShotOutcome,
  VisionDetectionSnapshot,
  ZoneCandidate,
} from '../types/bot';

export interface SimGameState {
  score: number;
  keeperXNorm: number; // 0.12 .. 0.88 inside goal width
  keeperVx: number; // normalized units/sec
  keeperTime: number;
  keeperDiveTargetX: number | null;
  keeperDiveProgress: number; // 0..1
  ballState: 'READY' | 'FLYING' | 'RESULT';
  ballProgress: number; // 0..1
  ballStartX: number; // normalized canvas X
  ballStartY: number; // normalized canvas Y
  ballTargetXNorm: number; // 0..1 within goal width
  ballTargetYNorm: number; // 0..1 within goal height
  lastShotOutcome: ShotOutcome | null;
  bannerTimerSec: number;
  activeSwipeTrail: {
    startX: number;
    startY: number;
    ctrlX: number;
    ctrlY: number;
    endX: number;
    endY: number;
    progress: number;
  } | null;
}

export function createInitialGameState(initialScore = 0): SimGameState {
  return {
    score: initialScore,
    keeperXNorm: 0.5,
    keeperVx: 0.45,
    keeperTime: 0,
    keeperDiveTargetX: null,
    keeperDiveProgress: 0,
    ballState: 'READY',
    ballProgress: 0,
    ballStartX: 0.5,
    ballStartY: 0.78,
    ballTargetXNorm: 0.5,
    ballTargetYNorm: 0.5,
    lastShotOutcome: null,
    bannerTimerSec: 0,
    activeSwipeTrail: null,
  };
}

export function getGoalGeometry(w: number, h: number) {
  const goalLeft = w * 0.16;
  const goalRight = w * 0.84;
  const goalWidth = goalRight - goalLeft;
  const goalTop = h * 0.25;
  const goalHeight = goalWidth * 0.41;
  const goalBottom = goalTop + goalHeight;
  return { goalLeft, goalRight, goalWidth, goalTop, goalBottom, goalHeight };
}

export function renderGameScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  game: SimGameState
): void {
  // 1. Night stadium sky + stands
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.42);
  skyGrad.addColorStop(0, '#050913');
  skyGrad.addColorStop(0.6, '#0c1628');
  skyGrad.addColorStop(1, '#122238');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h * 0.44);

  // Subtle stadium floodlight glow
  for (const lx of [w * 0.2, w * 0.8]) {
    const glow = ctx.createRadialGradient(lx, h * 0.11, 2, lx, h * 0.11, w * 0.28);
    glow.addColorStop(0, 'rgba(219, 234, 254, 0.35)');
    glow.addColorStop(1, 'rgba(219, 234, 254, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h * 0.35);
  }

  // Stadium tier silhouette
  ctx.fillStyle = '#0a1220';
  ctx.fillRect(0, h * 0.18, w, h * 0.24);
  ctx.fillStyle = '#17253b';
  for (let row = 0; row < 5; row++) {
    ctx.fillRect(0, h * (0.21 + row * 0.036), w, 2);
  }

  // 2. Pitch turf with mowing stripes
  const turfTop = h * 0.41;
  const turfGrad = ctx.createLinearGradient(0, turfTop, 0, h);
  turfGrad.addColorStop(0, '#14532d');
  turfGrad.addColorStop(0.5, '#15803d');
  turfGrad.addColorStop(1, '#166534');
  ctx.fillStyle = turfGrad;
  ctx.fillRect(0, turfTop, w, h - turfTop);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  const stripeCount = 7;
  const stripeH = (h - turfTop) / stripeCount;
  for (let i = 0; i < stripeCount; i += 2) {
    ctx.fillRect(0, turfTop + i * stripeH, w, stripeH);
  }

  // Penalty box perspective lines
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
  ctx.lineWidth = Math.max(1.5, w * 0.006);
  ctx.beginPath();
  ctx.moveTo(w * 0.04, h * 0.415);
  ctx.lineTo(w * 0.96, h * 0.415);
  ctx.moveTo(w * 0.12, h * 0.415);
  ctx.lineTo(0, h * 0.63);
  ctx.moveTo(w * 0.88, h * 0.415);
  ctx.lineTo(w, h * 0.63);
  ctx.stroke();

  // Penalty spot
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.785, w * 0.025, w * 0.011, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Goalpost & Net
  const { goalLeft, goalRight, goalWidth, goalTop, goalBottom, goalHeight } = getGoalGeometry(w, h);

  // Net mesh
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.fillRect(goalLeft + 4, goalTop + 4, goalWidth - 8, goalHeight - 4);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let nx = goalLeft + 10; nx < goalRight; nx += Math.max(8, goalWidth / 16)) {
    ctx.moveTo(nx, goalTop + 4);
    ctx.lineTo(nx, goalBottom);
  }
  for (let ny = goalTop + 8; ny < goalBottom; ny += Math.max(8, goalHeight / 8)) {
    ctx.moveTo(goalLeft + 4, ny);
    ctx.lineTo(goalRight - 4, ny);
  }
  ctx.stroke();

  // White goalpost frame (high brightness so OpenCV/pixel detector finds it reliably)
  const postThickness = Math.max(4, w * 0.016);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(goalLeft, goalTop, goalWidth, postThickness); // Crossbar
  ctx.fillRect(goalLeft, goalTop, postThickness, goalHeight); // Left post
  ctx.fillRect(goalRight - postThickness, goalTop, postThickness, goalHeight); // Right post

  // 4. Goalkeeper
  const keeperCenterX = goalLeft + goalWidth * game.keeperXNorm;
  const diveLean =
    game.keeperDiveTargetX !== null
      ? (game.keeperDiveTargetX - game.keeperXNorm) * game.keeperDiveProgress * 1.4
      : 0;
  const keeperBodyW = goalWidth * 0.12;
  const keeperBodyH = goalHeight * 0.68;
  const keeperTopY = goalBottom - keeperBodyH - (game.keeperDiveProgress * goalHeight * 0.06);

  ctx.save();
  ctx.translate(keeperCenterX, keeperTopY + keeperBodyH * 0.55);
  ctx.rotate(diveLean * 0.85);

  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, keeperBodyH * 0.45, keeperBodyW * 0.7, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bright high-saturation neon amber/yellow goalkeeper kit for HSV detection
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(-keeperBodyW * 0.42, -keeperBodyH * 0.28, keeperBodyW * 0.84, keeperBodyH * 0.46);

  // Outstretched arms + orange gloves
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = Math.max(3, keeperBodyW * 0.22);
  ctx.beginPath();
  ctx.moveTo(-keeperBodyW * 0.4, -keeperBodyH * 0.16);
  ctx.lineTo(-keeperBodyW * 0.92, -keeperBodyH * 0.24);
  ctx.moveTo(keeperBodyW * 0.4, -keeperBodyH * 0.16);
  ctx.lineTo(keeperBodyW * 0.92, -keeperBodyH * 0.24);
  ctx.stroke();

  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.arc(-keeperBodyW * 0.95, -keeperBodyH * 0.24, keeperBodyW * 0.16, 0, Math.PI * 2);
  ctx.arc(keeperBodyW * 0.95, -keeperBodyH * 0.24, keeperBodyW * 0.16, 0, Math.PI * 2);
  ctx.fill();

  // Shorts + legs
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(-keeperBodyW * 0.36, keeperBodyH * 0.18, keeperBodyW * 0.72, keeperBodyH * 0.16);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(-keeperBodyW * 0.32, keeperBodyH * 0.34, keeperBodyW * 0.22, keeperBodyH * 0.14);
  ctx.fillRect(keeperBodyW * 0.1, keeperBodyH * 0.34, keeperBodyW * 0.22, keeperBodyH * 0.14);

  // Head
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(0, -keeperBodyH * 0.4, keeperBodyW * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 5. Soccer ball
  let ballX = w * game.ballStartX;
  let ballY = h * game.ballStartY;
  let ballRadius = w * 0.056;

  if (game.ballState === 'FLYING' || game.ballState === 'RESULT') {
    const t = Math.min(1, game.ballProgress);
    const destX = goalLeft + goalWidth * game.ballTargetXNorm;
    const destY = goalTop + goalHeight * game.ballTargetYNorm;
    // Slight parabolic arc
    const arcLift = Math.sin(t * Math.PI) * h * 0.085;
    ballX = ballX + (destX - ballX) * t;
    ballY = ballY + (destY - ballY) * t - arcLift;
    ballRadius = w * (0.056 - t * 0.028);
  }

  // Ball ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(ballX, ballY + ballRadius * 0.95, ballRadius * 0.85, ballRadius * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ball sphere
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballRadius * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ballX - ballRadius * 0.55, ballY - ballRadius * 0.35, ballRadius * 0.2, 0, Math.PI * 2);
  ctx.arc(ballX + ballRadius * 0.55, ballY - ballRadius * 0.35, ballRadius * 0.2, 0, Math.PI * 2);
  ctx.fill();

  // 6. Game HUD (Score strip read by ScoreVerifier OCR)
  ctx.fillStyle = 'rgba(8, 13, 22, 0.78)';
  ctx.fillRect(w * 0.06, h * 0.035, w * 0.88, h * 0.07);
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(w * 0.06, h * 0.035, w * 0.88, h * 0.07);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${Math.round(w * 0.034)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SCORE', w * 0.1, h * 0.07);

  ctx.fillStyle = '#10B981';
  ctx.font = `700 ${Math.round(w * 0.056)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(String(game.score), w * 0.9, h * 0.07);

  // Outcome Banner
  if (game.bannerTimerSec > 0 && game.lastShotOutcome) {
    const bannerColor =
      game.lastShotOutcome === 'GOAL'
        ? '#10B981'
        : game.lastShotOutcome === 'SAVED'
        ? '#F59E0B'
        : '#EF4444';
    const bannerLabel =
      game.lastShotOutcome === 'GOAL'
        ? 'GOAL! +100'
        : game.lastShotOutcome === 'SAVED'
        ? 'SAVED!'
        : 'MISS!';

    ctx.fillStyle = 'rgba(8, 13, 22, 0.88)';
    ctx.fillRect(w * 0.2, h * 0.125, w * 0.6, h * 0.058);
    ctx.strokeStyle = bannerColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w * 0.2, h * 0.125, w * 0.6, h * 0.058);

    ctx.fillStyle = bannerColor;
    ctx.font = `700 ${Math.round(w * 0.046)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(bannerLabel, w * 0.5, h * 0.154);
  }
}

/**
 * Pixel-level screen recognition running directly against the rendered canvas ImageData,
 * mirroring ScreenAnalyzer.kt (goalpost crossbar scan, keeper HSV saturation energy,
 * ball luminance centroid, velocity prediction, and dynamic swipe vector computation).
 */
export function analyzeCanvasPixels(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  prevKeeperNormX: number | null,
  prevVelocityX: number,
  dtSec: number,
  speedMultiplier: number,
  screenWidth: number,
  screenHeight: number,
  hudScore: number
): VisionDetectionSnapshot {
  const t0 = performance.now();
  const img = ctx.getImageData(0, 0, w, h).data;

  // 1. Detect white crossbar row in upper-middle ROI
  const yStart = Math.floor(h * 0.18);
  const yEnd = Math.floor(h * 0.42);
  let bestRow = -1;
  let bestSpan = 0;
  let bestLeft = w;
  let bestRight = 0;

  for (let y = yStart; y < yEnd; y += 2) {
    let span = 0;
    let left = -1;
    let right = -1;
    for (let x = Math.floor(w * 0.08); x < Math.floor(w * 0.92); x += 2) {
      const idx = (y * w + x) * 4;
      const r = img[idx];
      const g = img[idx + 1];
      const b = img[idx + 2];
      if (r > 215 && g > 215 && b > 215) {
        if (left === -1) left = x;
        right = x;
        span += 2;
      }
    }
    if (span > bestSpan && right - left > w * 0.35) {
      bestSpan = span;
      bestRow = y;
      bestLeft = left;
      bestRight = right;
    }
  }

  const goalpostBounds =
    bestRow > 0
      ? {
          x: bestLeft,
          y: bestRow,
          w: bestRight - bestLeft,
          h: (bestRight - bestLeft) * 0.41,
        }
      : null;

  // 2. Detect Goalkeeper inside detected goalpost ROI via saturation proxy
  let keeperBounds: { x: number; y: number; w: number; h: number } | null = null;
  let keeperNormX = 0.5;

  if (goalpostBounds) {
    const gx0 = Math.max(0, Math.floor(goalpostBounds.x));
    const gx1 = Math.min(w - 1, Math.floor(goalpostBounds.x + goalpostBounds.w));
    const gy0 = Math.max(0, Math.floor(goalpostBounds.y + goalpostBounds.h * 0.18));
    const gy1 = Math.min(h - 1, Math.floor(goalpostBounds.y + goalpostBounds.h));

    const buckets = 16;
    const bucketW = Math.max(1, (gx1 - gx0) / buckets);
    let maxEnergy = 0;
    let bestBucket = buckets / 2;

    for (let b = 0; b < buckets; b++) {
      let energy = 0;
      const bx0 = Math.floor(gx0 + b * bucketW);
      const bx1 = Math.min(gx1, Math.floor(gx0 + (b + 1) * bucketW));
      for (let y = gy0; y < gy1; y += 2) {
        for (let x = bx0; x < bx1; x += 2) {
          const idx = (y * w + x) * 4;
          const r = img[idx];
          const g = img[idx + 1];
          const bl = img[idx + 2];
          // Yellow/orange keeper jersey & gloves have high R+G and low B
          if (r > 180 && g > 100 && bl < 100) {
            energy++;
          }
        }
      }
      if (energy > maxEnergy) {
        maxEnergy = energy;
        bestBucket = b;
      }
    }

    const detectedCx = gx0 + (bestBucket + 0.5) * bucketW;
    keeperNormX = Math.max(0, Math.min(1, (detectedCx - gx0) / Math.max(1, gx1 - gx0)));
    const kw = goalpostBounds.w * 0.17;
    const kh = goalpostBounds.h * 0.72;
    keeperBounds = {
      x: detectedCx - kw * 0.5,
      y: goalpostBounds.y + goalpostBounds.h - kh,
      w: kw,
      h: kh,
    };
  }

  // 3. Velocity & Motion Prediction
  const safeDt = Math.max(0.016, dtSec);
  const rawVx = prevKeeperNormX !== null ? (keeperNormX - prevKeeperNormX) / safeDt : 0;
  const smoothedVx = prevVelocityX * 0.55 + rawVx * 0.45;
  const keeperDirection: KeeperDirection =
    smoothedVx > 0.1 ? 'RIGHT' : smoothedVx < -0.1 ? 'LEFT' : 'STATIONARY';
  const predictedKeeperNormX = Math.max(0.08, Math.min(0.92, keeperNormX + smoothedVx * 0.34));

  // 4. Detect Ball centroid in lower ROI
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (let y = Math.floor(h * 0.66); y < Math.floor(h * 0.88); y += 2) {
    for (let x = Math.floor(w * 0.34); x < Math.floor(w * 0.66); x += 2) {
      const idx = (y * w + x) * 4;
      if (img[idx] > 225 && img[idx + 1] > 225 && img[idx + 2] > 225) {
        sumX += x;
        sumY += y;
        count++;
      }
    }
  }

  const ballCenter =
    count > 8
      ? { x: sumX / count, y: sumY / count, r: w * 0.06 }
      : { x: w * 0.5, y: h * 0.78, r: w * 0.06 };

  // 5. Evaluate 5 shooting zones
  const zoneCandidates: ZoneCandidate[] = [
    { zone: 'TOP_LEFT', normX: 0.16, normY: 0.24, openness: Math.abs(0.16 - predictedKeeperNormX) + 0.14 },
    { zone: 'TOP_RIGHT', normX: 0.84, normY: 0.24, openness: Math.abs(0.84 - predictedKeeperNormX) + 0.14 },
    { zone: 'TOP_CENTER', normX: 0.50, normY: 0.20, openness: Math.abs(0.50 - predictedKeeperNormX) + 0.04 },
    { zone: 'LOW_LEFT', normX: 0.18, normY: 0.74, openness: Math.abs(0.18 - predictedKeeperNormX) + 0.08 },
    { zone: 'LOW_RIGHT', normX: 0.82, normY: 0.74, openness: Math.abs(0.82 - predictedKeeperNormX) + 0.08 },
  ];

  const bestZone = zoneCandidates.reduce((best, item) =>
    item.openness > best.openness ? item : best
  );

  let swipePath: VisionDetectionSnapshot['swipePath'] = null;
  if (goalpostBounds) {
    const targetX = goalpostBounds.x + goalpostBounds.w * bestZone.normX;
    const targetY = goalpostBounds.y + goalpostBounds.h * bestZone.normY;
    const ctrlX = (ballCenter.x + targetX) * 0.5 - (targetX - ballCenter.x) * 0.16;
    const ctrlY = (ballCenter.y + targetY) * 0.5;
    const durationMs = Math.round(Math.max(110, Math.min(420, 230 / speedMultiplier)));

    swipePath = {
      startX: ballCenter.x,
      startY: ballCenter.y,
      ctrlX,
      ctrlY,
      endX: targetX,
      endY: targetY,
      durationMs,
    };
  }

  return {
    frameWidth: screenWidth,
    frameHeight: screenHeight,
    goalpostBounds,
    keeperBounds,
    keeperNormX,
    keeperVelocityX: smoothedVx,
    keeperDirection,
    predictedKeeperNormX,
    ballCenter,
    recommendedZone: bestZone.zone,
    zoneCandidates,
    swipePath,
    hudVerifiedScore: hudScore,
    processingMs: Number((performance.now() - t0).toFixed(1)),
  };
}

export function drawVisionOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  detection: VisionDetectionSnapshot,
  game: SimGameState
): void {
  // OCR Score Region Box
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(w * 0.055, h * 0.032, w * 0.89, h * 0.076);
  ctx.setLineDash([]);
  ctx.fillStyle = '#10B981';
  ctx.font = '600 9px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`OCR SCORE: ${detection.hudVerifiedScore}`, w * 0.06, h * 0.022);

  // Goalpost bounding box
  if (detection.goalpostBounds) {
    const gp = detection.goalpostBounds;
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(gp.x, gp.y, gp.w, gp.h);
    ctx.fillStyle = '#60A5FA';
    ctx.fillText('GOALPOST ROI', gp.x, gp.y - 5);

    // Zone candidates inside goal
    for (const candidate of detection.zoneCandidates) {
      const zx = gp.x + gp.w * candidate.normX;
      const zy = gp.y + gp.h * candidate.normY;
      const isBest = candidate.zone === detection.recommendedZone;
      ctx.beginPath();
      ctx.arc(zx, zy, isBest ? 7 : 4, 0, Math.PI * 2);
      ctx.fillStyle = isBest ? 'rgba(16, 185, 129, 0.9)' : 'rgba(148, 163, 184, 0.45)';
      ctx.fill();
      if (isBest) {
        ctx.strokeStyle = '#ECFDF5';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  // Goalkeeper box + predicted velocity arrow
  if (detection.keeperBounds && detection.goalpostBounds) {
    const kb = detection.keeperBounds;
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(kb.x, kb.y, kb.w, kb.h);

    const predX = detection.goalpostBounds.x + detection.goalpostBounds.w * detection.predictedKeeperNormX;
    const curX = kb.x + kb.w * 0.5;
    const arrowY = kb.y + kb.h * 0.45;
    if (Math.abs(predX - curX) > 4) {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(curX, arrowY);
      ctx.lineTo(predX, arrowY);
      ctx.stroke();
    }
  }

  // Ball circle
  if (detection.ballCenter) {
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(detection.ballCenter.x, detection.ballCenter.y, detection.ballCenter.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Computed swipe gesture curve
  if (detection.swipePath) {
    const sp = detection.swipePath;
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(sp.startX, sp.startY);
    ctx.quadraticCurveTo(sp.ctrlX, sp.ctrlY, sp.endX, sp.endY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Active animated swipe trail when AccessibilityService dispatches a gesture
  if (game.activeSwipeTrail) {
    const tr = game.activeSwipeTrail;
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(tr.startX, tr.startY);
    ctx.quadraticCurveTo(tr.ctrlX, tr.ctrlY, tr.endX, tr.endY);
    ctx.stroke();
  }
}
