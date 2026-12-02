import { useCallback, useState } from 'react';
import { Download } from 'lucide-react';
import { ArchitectureView } from './components/ArchitectureView';
import { BotDashboardView } from './components/BotDashboardView';
import { SourceExplorerView } from './components/SourceExplorerView';
import { ANDROID_PROJECT_FILES } from './data/androidProjectFiles';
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
} from './types/bot';
import { buildZipBlob } from './utils/zipBuilder';

type ActiveTab = 'dashboard' | 'source' | 'architecture';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [phase, setPhase] = useState<BotPhase>('IDLE');
  const [statusMessage, setStatusMessage] = useState<string>(
    'Ready. Press Start Bot to run automated vision detection and swipe execution.'
  );
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [currentScore, setCurrentScore] = useState<number>(0);
  const [totalGoals, setTotalGoals] = useState<number>(0);
  const [totalShots, setTotalShots] = useState<number>(0);
  const [failedShots, setFailedShots] = useState<number>(0);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [latestDetection, setLatestDetection] = useState<VisionDetectionSnapshot | null>(null);
  const [shotHistory, setShotHistory] = useState<ShotRecord[]>([]);

  const [config, setConfig] = useState<BotConfig>({
    targetScore: 12000,
    pointsPerGoal: 100,
    autoPlayEnabled: true,
    autoRetryEnabled: true,
    shootingSpeedMultiplier: 1.0,
    delayBetweenShotsMs: 850,
    showVisionOverlay: true,
    screenProfile: SCREEN_PROFILES[0],
  });

  const handleStartBot = useCallback(() => {
    if (currentScore >= config.targetScore) {
      setResetSignal((n) => n + 1);
      setCurrentScore(0);
      setTotalGoals(0);
      setTotalShots(0);
      setFailedShots(0);
      setShotHistory([]);
    }
    setIsRunning(true);
    setIsPaused(false);
    setPhase('SCANNING_KEEPER');
    setStatusMessage('Scanning screen for goalpost, goalkeeper velocity, and ball centroid...');
  }, [currentScore, config.targetScore]);

  const handleStopBot = useCallback(() => {
    setIsRunning(false);
    setIsPaused(false);
    setPhase('IDLE');
    setStatusMessage('Bot stopped cleanly.');
  }, []);

  const handlePauseResume = useCallback(() => {
    if (!isRunning) return;
    setIsPaused((prev) => {
      const next = !prev;
      setPhase(next ? 'PAUSED' : 'SCANNING_KEEPER');
      setStatusMessage(
        next ? 'Paused by user. Click Resume to continue.' : 'Resumed automated gameplay.'
      );
      return next;
    });
  }, [isRunning]);

  const handleEmergencyStop = useCallback(() => {
    setIsRunning(false);
    setIsPaused(false);
    setPhase('EMERGENCY_STOPPED');
    setConfig((prev) => ({ ...prev, autoPlayEnabled: false }));
    setStatusMessage('Emergency Stop activated. Auto Play disabled and all gestures halted.');
  }, []);

  const handleResetSession = useCallback(() => {
    setIsRunning(false);
    setIsPaused(false);
    setCurrentScore(0);
    setTotalGoals(0);
    setTotalShots(0);
    setFailedShots(0);
    setShotHistory([]);
    setResetSignal((n) => n + 1);
    setPhase('IDLE');
    setStatusMessage('Session counters and game score reset to 0.');
  }, []);

  const handlePhaseChange = useCallback((nextPhase: BotPhase, message: string) => {
    setPhase(nextPhase);
    setStatusMessage(message);
  }, []);

  const handleShotVerified = useCallback(
    ({
      zone,
      keeperDirection,
      outcome,
      newScore,
      scoreDelta,
    }: {
      zone: ShootingZone;
      keeperDirection: KeeperDirection;
      outcome: ShotOutcome;
      newScore: number;
      scoreDelta: number;
    }) => {
      const isGoal = outcome === 'GOAL';
      setCurrentScore(newScore);
      setTotalShots((prev) => {
        const nextShotNum = prev + 1;
        setShotHistory((hist) => [
          {
            shotNumber: nextShotNum,
            zone,
            keeperDirection,
            outcome,
            verifiedScoreAfter: newScore,
            scoreDelta,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...hist.slice(0, 49),
        ]);
        return nextShotNum;
      });

      if (isGoal) {
        setTotalGoals((g) => g + 1);
      } else {
        setFailedShots((f) => f + 1);
      }

      if (newScore >= config.targetScore) {
        setIsRunning(false);
        setIsPaused(false);
        setPhase('TARGET_REACHED');
        setStatusMessage(
          `Target score ${config.targetScore.toLocaleString()} verified on screen. Bot stopped automatically.`
        );
        return;
      }

      if (!isGoal && !config.autoRetryEnabled) {
        setIsPaused(true);
        setPhase('PAUSED');
        setStatusMessage(`${outcome} in ${SHOOTING_ZONE_LABELS[zone]} and Auto Retry is OFF. Paused.`);
        return;
      }

      setPhase('RETRY_COOLDOWN');
      setStatusMessage(
        isGoal
          ? `Goal verified (+${scoreDelta}) in ${SHOOTING_ZONE_LABELS[zone]}. HUD Score: ${newScore.toLocaleString()} / ${config.targetScore.toLocaleString()}`
          : `${outcome} detected in ${SHOOTING_ZONE_LABELS[zone]}. Waiting ${config.delayBetweenShotsMs}ms to retry...`
      );
    },
    [config.autoRetryEnabled, config.delayBetweenShotsMs, config.targetScore]
  );

  const handleDownloadAndroidZip = () => {
    const zipBlob = buildZipBlob(
      ANDROID_PROJECT_FILES.map((file) => ({
        path: `AutoPenaltyBot/${file.path}`,
        content: file.content,
      }))
    );
    const url = URL.createObjectURL(zipBlob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'AutoPenaltyBot-Android.zip';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#080D16] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#080D16]/90 backdrop-blur-md border-b border-slate-800/90">
        <div className="max-w-[1380px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Auto Penalty Bot
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'border-emerald-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('source')}
              className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'source'
                  ? 'border-emerald-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Android Source
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('architecture')}
              className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'architecture'
                  ? 'border-emerald-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Architecture
            </button>
          </nav>

          <button
            type="button"
            onClick={handleDownloadAndroidZip}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Android Project</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1380px] w-full mx-auto px-6 py-8">
        {activeTab === 'dashboard' && (
          <BotDashboardView
            phase={phase}
            statusMessage={statusMessage}
            isRunning={isRunning}
            isPaused={isPaused}
            currentScore={currentScore}
            totalGoals={totalGoals}
            totalShots={totalShots}
            failedShots={failedShots}
            config={config}
            resetSignal={resetSignal}
            latestDetection={latestDetection}
            shotHistory={shotHistory}
            onStartBot={handleStartBot}
            onStopBot={handleStopBot}
            onPauseResume={handlePauseResume}
            onEmergencyStop={handleEmergencyStop}
            onResetSession={handleResetSession}
            onUpdateConfig={setConfig}
            onDetectionUpdate={setLatestDetection}
            onPhaseChange={handlePhaseChange}
            onShotVerified={handleShotVerified}
          />
        )}

        {activeTab === 'source' && <SourceExplorerView />}

        {activeTab === 'architecture' && <ArchitectureView />}
      </main>
    </div>
  );
}
