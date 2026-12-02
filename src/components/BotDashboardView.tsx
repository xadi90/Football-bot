import React from 'react';
import {
  OctagonAlert,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import {
  BotConfig,
  BotPhase,
  KeeperDirection,
  SCREEN_PROFILES,
  SHOOTING_ZONE_LABELS,
  ShootingZone,
  ShotOutcome,
  ShotRecord,
  VisionDetectionSnapshot,
} from '../types/bot';
import { PenaltySimulatorCanvas } from './PenaltySimulatorCanvas';

interface BotDashboardViewProps {
  phase: BotPhase;
  statusMessage: string;
  isRunning: boolean;
  isPaused: boolean;
  currentScore: number;
  totalGoals: number;
  totalShots: number;
  failedShots: number;
  config: BotConfig;
  resetSignal: number;
  latestDetection: VisionDetectionSnapshot | null;
  shotHistory: ShotRecord[];
  onStartBot: () => void;
  onStopBot: () => void;
  onPauseResume: () => void;
  onEmergencyStop: () => void;
  onResetSession: () => void;
  onUpdateConfig: (updater: (prev: BotConfig) => BotConfig) => void;
  onDetectionUpdate: (snapshot: VisionDetectionSnapshot) => void;
  onPhaseChange: (phase: BotPhase, message: string) => void;
  onShotVerified: (params: {
    zone: ShootingZone;
    keeperDirection: KeeperDirection;
    outcome: ShotOutcome;
    newScore: number;
    scoreDelta: number;
  }) => void;
}

const TARGET_PRESETS = [3000, 6000, 12000, 24000];

export const BotDashboardView: React.FC<BotDashboardViewProps> = ({
  phase,
  statusMessage,
  isRunning,
  isPaused,
  currentScore,
  totalGoals,
  totalShots,
  failedShots,
  config,
  resetSignal,
  latestDetection,
  shotHistory,
  onStartBot,
  onStopBot,
  onPauseResume,
  onEmergencyStop,
  onResetSession,
  onUpdateConfig,
  onDetectionUpdate,
  onPhaseChange,
  onShotVerified,
}) => {
  const successRate = totalShots === 0 ? 0 : Math.round((totalGoals / totalShots) * 100);
  const progressPct = config.targetScore <= 0
    ? 0
    : Math.min(100, (currentScore / config.targetScore) * 100);
  const remainingGoals = Math.max(
    0,
    Math.ceil((config.targetScore - currentScore) / Math.max(1, config.pointsPerGoal))
  );

  const phaseLabel = phase.replace(/_/g, ' ');
  const phaseTextColor =
    phase === 'TARGET_REACHED'
      ? 'text-emerald-400'
      : phase === 'EMERGENCY_STOPPED'
      ? 'text-red-400'
      : phase === 'IDLE' || phase === 'PAUSED'
      ? 'text-slate-400'
      : 'text-blue-400';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Column: Live Mobile Simulator & Computer Vision Overlay */}
      <section className="lg:col-span-5 xl:col-span-4 rounded-2xl bg-[#0F172A]/85 border border-slate-800 p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-100">
            Live Screen Analysis Simulator
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Runs pixel detection on the rendered penalty frame, predicts keeper motion, and verifies HUD score deltas before counting goals.
          </p>
        </div>

        <PenaltySimulatorCanvas
          phase={phase}
          isRunning={isRunning}
          isPaused={isPaused}
          config={config}
          currentScore={currentScore}
          resetSignal={resetSignal}
          latestDetection={latestDetection}
          onDetectionUpdate={onDetectionUpdate}
          onPhaseChange={onPhaseChange}
          onShotVerified={onShotVerified}
          onToggleVisionOverlay={() =>
            onUpdateConfig((prev) => ({ ...prev, showVisionOverlay: !prev.showVisionOverlay }))
          }
        />
      </section>

      {/* Right Column: Bot Dashboard, Controls & Verified Shot History */}
      <section className="lg:col-span-7 xl:col-span-8 flex flex-col gap-6">
        {/* Progress & Target Card */}
        <div className="rounded-2xl bg-[#0F172A] border border-slate-800 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Current Verified Score</span>
                <span aria-hidden="true">·</span>
                <span className={`font-mono font-semibold ${phaseTextColor}`}>{phaseLabel}</span>
              </div>
              <div className="mt-1.5 font-mono tabular-nums text-3xl sm:text-4xl font-bold text-white tracking-tight">
                {currentScore.toLocaleString()}
                <span className="text-slate-500 text-xl sm:text-2xl font-medium">
                  {' '}
                  / {config.targetScore.toLocaleString()}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-2">{statusMessage}</p>
            </div>

            <div className="text-right font-mono tabular-nums">
              <div className="text-xs text-slate-400">Target: {config.targetScore.toLocaleString()} Points</div>
              <div className="text-lg font-semibold text-emerald-400 mt-0.5">
                {progressPct.toFixed(1)}%
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {remainingGoals} goals remaining ({config.pointsPerGoal} pts each)
              </div>
            </div>
          </div>

          <div className="mt-5 h-3 w-full rounded-md bg-[#162033] overflow-hidden border border-slate-800/80">
            <div
              className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* 4-column KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-slate-800">
            <div>
              <div className="text-xs text-slate-400">Total Goals</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                {totalGoals}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Total Shots</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-100 mt-1">
                {totalShots}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Failed Shots</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
                {failedShots}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Success Rate</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-blue-400 mt-1">
                {successRate}%
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons + Smart Controls */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Primary Bot Execution Controls */}
          <div className="xl:col-span-5 rounded-2xl bg-[#0F172A] border border-slate-800 p-6 flex flex-col justify-between gap-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Bot Controls</h3>
              <p className="text-xs text-slate-400 mt-1">
                Manage automated penalty loop, animation lock, and immediate halt.
              </p>

              <div className="grid grid-cols-2 gap-3 mt-4">
                {!isRunning ? (
                  <button
                    type="button"
                    onClick={onStartBot}
                    className="col-span-2 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start Bot</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStopBot}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    <span>Stop Bot</span>
                  </button>
                )}

                {isRunning && (
                  <button
                    type="button"
                    onClick={onPauseResume}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#162033] hover:bg-slate-800 border border-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    <span>{isPaused ? 'Resume' : 'Pause'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onEmergencyStop}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <OctagonAlert className="w-4 h-4" />
                  <span>Emergency Stop</span>
                </button>

                <button
                  type="button"
                  onClick={onResetSession}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-transparent hover:bg-[#162033] border border-slate-800 text-slate-300 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Score</span>
                </button>
              </div>
            </div>

            {/* Auto Play & Auto Retry Toggles */}
            <div className="pt-4 border-t border-slate-800 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-slate-100">Auto Play</div>
                  <div className="text-xs text-slate-400">
                    Dispatch upward swipes automatically
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.autoPlayEnabled}
                  onClick={() =>
                    onUpdateConfig((prev) => ({ ...prev, autoPlayEnabled: !prev.autoPlayEnabled }))
                  }
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    config.autoPlayEnabled
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400'
                      : 'bg-[#162033] border-slate-700 text-slate-400'
                  }`}
                >
                  {config.autoPlayEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-slate-100">Automatic Retry</div>
                  <div className="text-xs text-slate-400">
                    Continue playing after saves or misses
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.autoRetryEnabled}
                  onClick={() =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      autoRetryEnabled: !prev.autoRetryEnabled,
                    }))
                  }
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    config.autoRetryEnabled
                      ? 'bg-blue-500/15 border-blue-500/50 text-blue-400'
                      : 'bg-[#162033] border-slate-700 text-slate-400'
                  }`}
                >
                  {config.autoRetryEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          </div>

          {/* Smart Tuning Controls */}
          <div className="xl:col-span-7 rounded-2xl bg-[#0F172A] border border-slate-800 p-6 space-y-5">
            <h3 className="text-sm font-semibold text-slate-100">Smart Controls &amp; Calibration</h3>

            {/* Target Score Selector */}
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-300 font-medium">Target Score</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {config.targetScore.toLocaleString()} pts ({Math.round(config.targetScore / config.pointsPerGoal)} goals)
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {TARGET_PRESETS.map((preset) => {
                  const active = config.targetScore === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onUpdateConfig((prev) => ({ ...prev, targetScore: preset }))}
                      className={`py-2 px-2 rounded-lg text-xs font-mono tabular-nums font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-[#162033] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {preset.toLocaleString()}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Shooting Speed Control */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300 font-medium">Shooting Speed</span>
                <span className="font-mono tabular-nums text-blue-400">
                  {config.shootingSpeedMultiplier.toFixed(1)}x ({Math.round(230 / config.shootingSpeedMultiplier)}ms swipe)
                </span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.1}
                value={config.shootingSpeedMultiplier}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    shootingSpeedMultiplier: Number(e.target.value),
                  }))
                }
                className="w-full accent-blue-500 cursor-pointer"
              />
            </div>

            {/* Delay Between Shots */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300 font-medium">Delay Between Shots</span>
                <span className="font-mono tabular-nums text-emerald-400">
                  {config.delayBetweenShotsMs} ms
                </span>
              </div>
              <input
                type="range"
                min={350}
                max={2500}
                step={50}
                value={config.delayBetweenShotsMs}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    delayBetweenShotsMs: Number(e.target.value),
                  }))
                }
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Screen Resolution Profile */}
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-300 font-medium">Adaptive Screen Resolution Profile</span>
                <span className="text-slate-400">Normalized gesture scaling</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {SCREEN_PROFILES.map((profile) => {
                  const selected = config.screenProfile.id === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => onUpdateConfig((prev) => ({ ...prev, screenProfile: profile }))}
                      className={`py-2 px-3 rounded-lg text-xs font-mono tabular-nums border text-left transition-colors cursor-pointer truncate ${
                        selected
                          ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                          : 'bg-[#162033] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {profile.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Verified Shot Log Table */}
        <div className="rounded-2xl bg-[#0F172A] border border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Verified Shot Log</h3>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {shotHistory.length} recorded
            </span>
          </div>

          {shotHistory.length === 0 ? (
            <div className="px-6 py-8 text-center text-sm text-slate-400">
              No shots executed yet. Press <span className="text-emerald-400 font-medium">Start Bot</span> or swipe upward on the simulator pitch to test detection.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#131C2E] text-slate-400 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Shot</th>
                    <th className="py-2.5 px-4 font-medium">Target Zone</th>
                    <th className="py-2.5 px-4 font-medium">Keeper Motion</th>
                    <th className="py-2.5 px-4 font-medium">Outcome</th>
                    <th className="py-2.5 px-4 font-medium text-right">Verified Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {shotHistory.slice(0, 20).map((shot) => (
                    <tr key={shot.shotNumber} className="hover:bg-[#162033]/50">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                        #{shot.shotNumber}
                      </td>
                      <td className="py-2.5 px-4 text-slate-200">
                        {SHOOTING_ZONE_LABELS[shot.zone]}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-400">
                        {shot.keeperDirection}
                      </td>
                      <td
                        className={`py-2.5 px-4 font-mono font-semibold ${
                          shot.outcome === 'GOAL'
                            ? 'text-emerald-400'
                            : shot.outcome === 'SAVED'
                            ? 'text-amber-400'
                            : 'text-red-400'
                        }`}
                      >
                        {shot.outcome === 'GOAL' ? `GOAL +${shot.scoreDelta}` : shot.outcome}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-200">
                        {shot.verifiedScoreAfter.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
