import React, { useEffect, useRef } from 'react';
import { Eye, EyeOff, Hand } from 'lucide-react';
import {
  BotConfig,
  BotPhase,
  KeeperDirection,
  SHOOTING_ZONE_LABELS,
  ShootingZone,
  ShotOutcome,
  VisionDetectionSnapshot,
} from '../types/bot';
import {
  SimGameState,
  analyzeCanvasPixels,
  createInitialGameState,
  drawVisionOverlay,
  getGoalGeometry,
  renderGameScene,
} from '../engine/visionSimulator';

interface PenaltySimulatorCanvasProps {
  phase: BotPhase;
  isRunning: boolean;
  isPaused: boolean;
  config: BotConfig;
  currentScore: number;
  resetSignal: number;
  latestDetection: VisionDetectionSnapshot | null;
  onDetectionUpdate: (snapshot: VisionDetectionSnapshot) => void;
  onPhaseChange: (phase: BotPhase, statusMessage: string) => void;
  onShotVerified: (params: {
    zone: ShootingZone;
    keeperDirection: KeeperDirection;
    outcome: ShotOutcome;
    newScore: number;
    scoreDelta: number;
  }) => void;
  onToggleVisionOverlay: () => void;
}

const CANVAS_W = 300;
const CANVAS_H = 620;

export const PenaltySimulatorCanvas: React.FC<PenaltySimulatorCanvasProps> = ({
  phase,
  isRunning,
  isPaused,
  config,
  currentScore,
  resetSignal,
  latestDetection,
  onDetectionUpdate,
  onPhaseChange,
  onShotVerified,
  onToggleVisionOverlay,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<SimGameState>(createInitialGameState(currentScore));
  const prevKeeperNormXRef = useRef<number | null>(null);
  const prevVelocityXRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(performance.now());
  const nextShotAtRef = useRef<number>(0);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const currentShotMetaRef = useRef<{
    zone: ShootingZone;
    keeperDir: KeeperDirection;
    scoreBefore: number;
    targetXNorm: number;
    targetYNorm: number;
  } | null>(null);

  // Sync external score resets
  useEffect(() => {
    gameRef.current = createInitialGameState(0);
    currentShotMetaRef.current = null;
    nextShotAtRef.current = performance.now() + 300;
  }, [resetSignal]);

  // Keep game score synced if needed
  useEffect(() => {
    if (currentScore === 0 && gameRef.current.score !== 0 && !isRunning) {
      gameRef.current.score = 0;
    }
  }, [currentScore, isRunning]);

  const launchShot = (
    targetXNorm: number,
    targetYNorm: number,
    zone: ShootingZone,
    keeperDir: KeeperDirection,
    swipeTrail: SimGameState['activeSwipeTrail']
  ) => {
    const game = gameRef.current;
    if (game.ballState !== 'READY') return;

    currentShotMetaRef.current = {
      zone,
      keeperDir,
      scoreBefore: game.score,
      targetXNorm,
      targetYNorm,
    };

    game.ballState = 'FLYING';
    game.ballProgress = 0;
    game.ballTargetXNorm = targetXNorm;
    game.ballTargetYNorm = targetYNorm;
    game.activeSwipeTrail = swipeTrail;

    // Keeper dives ~170ms after kick toward either side or slightly delayed toward shot
    const randomDiveBias = Math.random();
    if (randomDiveBias < 0.16) {
      // Keeper guesses the exact corner on rare occasions (creates realistic saves!)
      game.keeperDiveTargetX = Math.max(0.12, Math.min(0.88, targetXNorm));
    } else if (randomDiveBias < 0.58) {
      // Keeper dives opposite or stays near center
      game.keeperDiveTargetX = targetXNorm < 0.5 ? 0.78 : 0.22;
    } else {
      game.keeperDiveTargetX = game.keeperXNorm;
    }
    game.keeperDiveProgress = 0;

    onPhaseChange('EXECUTING_SWIPE', `Dispatching swipe toward ${SHOOTING_ZONE_LABELS[zone]}...`);
  };

  useEffect(() => {
    let rafId = 0;
    let lastDetectionEmit = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;

      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const game = gameRef.current;

      // Update goalkeeper lateral patrol when ball is ready
      if (game.ballState === 'READY') {
        game.keeperTime += dt;
        const patrolX = 0.5 + Math.sin(game.keeperTime * 1.95) * 0.28 + Math.sin(game.keeperTime * 0.7) * 0.08;
        const clamped = Math.max(0.14, Math.min(0.86, patrolX));
        game.keeperVx = (clamped - game.keeperXNorm) / Math.max(0.016, dt);
        game.keeperXNorm = clamped;
      }

      if (game.bannerTimerSec > 0) {
        game.bannerTimerSec = Math.max(0, game.bannerTimerSec - dt);
      }

      // Advance flying ball physics
      if (game.ballState === 'FLYING') {
        const flightSpeed = 1.65 * Math.max(0.75, Math.min(1.4, config.shootingSpeedMultiplier));
        game.ballProgress = Math.min(1, game.ballProgress + dt * flightSpeed);

        if (game.ballProgress > 0.22 && game.keeperDiveTargetX !== null) {
          game.keeperDiveProgress = Math.min(1, game.keeperDiveProgress + dt * 2.6);
          game.keeperXNorm =
            game.keeperXNorm + (game.keeperDiveTargetX - game.keeperXNorm) * Math.min(1, dt * 6.5);
        }

        if (game.ballProgress >= 1) {
          game.ballState = 'RESULT';
          game.activeSwipeTrail = null;
          const meta = currentShotMetaRef.current;
          const keeperDist = Math.abs(game.keeperXNorm - game.ballTargetXNorm);

          // Determine authentic physics outcome: out-of-bounds miss, keeper save, or verified goal
          let outcome: ShotOutcome = 'GOAL';
          if (game.ballTargetXNorm < 0.05 || game.ballTargetXNorm > 0.95 || game.ballTargetYNorm < 0.06) {
            outcome = 'MISS';
          } else if (keeperDist < 0.145) {
            outcome = 'SAVED';
          }

          let scoreDelta = 0;
          if (outcome === 'GOAL') {
            scoreDelta = config.pointsPerGoal;
            game.score = Math.min(config.targetScore + config.pointsPerGoal, game.score + scoreDelta);
          }

          game.lastShotOutcome = outcome;
          game.bannerTimerSec = 1.1;

          if (meta) {
            onShotVerified({
              zone: meta.zone,
              keeperDirection: meta.keeperDir,
              outcome,
              newScore: game.score,
              scoreDelta,
            });
          }

          nextShotAtRef.current = now + config.delayBetweenShotsMs;
        }
      } else if (game.ballState === 'RESULT') {
        if (now >= nextShotAtRef.current) {
          game.ballState = 'READY';
          game.ballProgress = 0;
          game.keeperDiveTargetX = null;
          game.keeperDiveProgress = 0;
          if (isRunning && !isPaused && game.score < config.targetScore) {
            onPhaseChange('SCANNING_KEEPER', 'Scanning goalkeeper trajectory for next shot...');
          }
        }
      }

      // Render raw game frame first (so pixel CV scans clean game pixels!)
      renderGameScene(ctx, CANVAS_W, CANVAS_H, game);

      // Run pixel-level CV detector
      const detection = analyzeCanvasPixels(
        ctx,
        CANVAS_W,
        CANVAS_H,
        prevKeeperNormXRef.current,
        prevVelocityXRef.current,
        dt,
        config.shootingSpeedMultiplier,
        config.screenProfile.width,
        config.screenProfile.height,
        game.score
      );
      prevKeeperNormXRef.current = detection.keeperNormX;
      prevVelocityXRef.current = detection.keeperVelocityX;

      if (now - lastDetectionEmit > 90) {
        lastDetectionEmit = now;
        onDetectionUpdate(detection);
      }

      // Draw CV overlay after pixel capture if enabled
      if (config.showVisionOverlay) {
        drawVisionOverlay(ctx, CANVAS_W, CANVAS_H, detection, game);
      }

      // Auto-shoot logic when bot is active
      if (
        isRunning &&
        !isPaused &&
        config.autoPlayEnabled &&
        game.ballState === 'READY' &&
        now >= nextShotAtRef.current &&
        game.score < config.targetScore &&
        detection.goalpostBounds &&
        detection.swipePath
      ) {
        const chosen = detection.zoneCandidates.find((z) => z.zone === detection.recommendedZone);
        if (chosen) {
          // Small realistic variance proportional to shooting speed
          const jitterX = (Math.random() - 0.5) * (config.shootingSpeedMultiplier > 1.35 ? 0.08 : 0.03);
          const jitterY = (Math.random() - 0.5) * 0.04;
          const targetX = Math.max(0.08, Math.min(0.92, chosen.normX + jitterX));
          const targetY = Math.max(0.14, Math.min(0.84, chosen.normY + jitterY));

          launchShot(targetX, targetY, chosen.zone, detection.keeperDirection, {
            startX: detection.swipePath.startX,
            startY: detection.swipePath.startY,
            ctrlX: detection.swipePath.ctrlX,
            ctrlY: detection.swipePath.ctrlY,
            endX: detection.swipePath.endX,
            endY: detection.swipePath.endY,
            progress: 1,
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [config, isRunning, isPaused]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    dragStartRef.current = {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const endX = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const endY = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
    const start = dragStartRef.current;
    dragStartRef.current = null;

    // Require an upward swipe or tap in the goal region
    if (start.y - endY < 20 && endY > CANVAS_H * 0.45) return;

    const { goalLeft, goalWidth, goalTop, goalHeight } = getGoalGeometry(CANVAS_W, CANVAS_H);
    const normX = Math.max(0.03, Math.min(0.97, (endX - goalLeft) / goalWidth));
    const normY = Math.max(0.05, Math.min(0.88, (endY - goalTop) / goalHeight));

    const manualZone: ShootingZone =
      normX < 0.35
        ? normY < 0.5
          ? 'TOP_LEFT'
          : 'LOW_LEFT'
        : normX > 0.65
        ? normY < 0.5
          ? 'TOP_RIGHT'
          : 'LOW_RIGHT'
        : 'TOP_CENTER';

    launchShot(
      normX,
      normY,
      manualZone,
      latestDetection?.keeperDirection ?? 'STATIONARY',
      {
        startX: start.x,
        startY: start.y,
        ctrlX: (start.x + endX) * 0.5,
        ctrlY: (start.y + endY) * 0.5,
        endX,
        endY,
        progress: 1,
      }
    );
  };

  return (
    <div className="flex flex-col items-center">
      <div className="w-full max-w-[330px] flex items-center justify-between mb-3">
        <span className="text-xs font-mono text-slate-400 tabular-nums">
          {config.screenProfile.width} × {config.screenProfile.height}
        </span>
        <button
          type="button"
          onClick={onToggleVisionOverlay}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-800 bg-[#0F172A] text-slate-200 hover:border-blue-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {config.showVisionOverlay ? <Eye className="w-3.5 h-3.5 text-emerald-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
          <span>{config.showVisionOverlay ? 'Vision Overlay On' : 'Vision Overlay Off'}</span>
        </button>
      </div>

      {/* Android Device Viewport Frame */}
      <div className="relative p-2.5 rounded-[28px] bg-[#0B111E] border border-slate-800 shadow-2xl shadow-black/60">
        <div className="w-16 h-1.5 rounded-full bg-slate-800 mx-auto mb-2" />
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          className="w-[290px] sm:w-[300px] h-auto rounded-[18px] border border-slate-800/90 cursor-crosshair touch-none block"
        />
        <div className="mt-2.5 px-1 flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
          <span>
            {latestDetection
              ? `Keeper ${latestDetection.keeperDirection} · ${latestDetection.processingMs}ms`
              : 'Initializing CV...'}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400">
            <Hand className="w-3 h-3 text-blue-400" />
            <span>Swipeable</span>
          </span>
        </div>
      </div>

      {/* Live Vision Telemetry Strip */}
      <div className="w-full max-w-[330px] mt-3 p-3 rounded-xl bg-[#0F172A] border border-slate-800 text-xs">
        <div className="flex items-center justify-between text-slate-400 mb-1.5">
          <span>Recommended Target</span>
          <span className="font-mono font-semibold text-emerald-400">
            {latestDetection ? SHOOTING_ZONE_LABELS[latestDetection.recommendedZone] : 'Scanning'}
          </span>
        </div>
        <div className="flex items-center justify-between text-slate-400">
          <span>Swipe Vector</span>
          <span className="font-mono text-blue-400 tabular-nums">
            {latestDetection?.swipePath
              ? `(${Math.round(latestDetection.swipePath.startX)},${Math.round(
                  latestDetection.swipePath.startY
                )}) → (${Math.round(latestDetection.swipePath.endX)},${Math.round(
                  latestDetection.swipePath.endY
                )}) · ${latestDetection.swipePath.durationMs}ms`
              : 'Waiting'}
          </span>
        </div>
      </div>
    </div>
  );
};
