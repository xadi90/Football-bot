export type BotPhase =
  | 'IDLE'
  | 'CALIBRATING'
  | 'SCANNING_KEEPER'
  | 'AIMING'
  | 'EXECUTING_SWIPE'
  | 'AWAITING_OUTCOME'
  | 'RETRY_COOLDOWN'
  | 'PAUSED'
  | 'TARGET_REACHED'
  | 'EMERGENCY_STOPPED';

export type ShootingZone =
  | 'TOP_LEFT'
  | 'TOP_CENTER'
  | 'TOP_RIGHT'
  | 'LOW_LEFT'
  | 'LOW_RIGHT';

export const SHOOTING_ZONE_LABELS: Record<ShootingZone, string> = {
  TOP_LEFT: 'Top Left',
  TOP_CENTER: 'Top Center',
  TOP_RIGHT: 'Top Right',
  LOW_LEFT: 'Low Left',
  LOW_RIGHT: 'Low Right',
};

export type ShotOutcome = 'GOAL' | 'SAVED' | 'MISS';
export type KeeperDirection = 'LEFT' | 'STATIONARY' | 'RIGHT';

export interface ScreenProfile {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const SCREEN_PROFILES: ScreenProfile[] = [
  { id: 'fhd_tall', label: '1080 × 2400 (20:9)', width: 1080, height: 2400 },
  { id: 'qhd_tall', label: '1440 × 3120 (19.5:9)', width: 1440, height: 3120 },
  { id: 'hd_tall', label: '720 × 1600 (20:9)', width: 720, height: 1600 },
];

export interface BotConfig {
  targetScore: number;
  pointsPerGoal: number;
  autoPlayEnabled: boolean;
  autoRetryEnabled: boolean;
  shootingSpeedMultiplier: number;
  delayBetweenShotsMs: number;
  showVisionOverlay: boolean;
  screenProfile: ScreenProfile;
}

export interface ZoneCandidate {
  zone: ShootingZone;
  normX: number;
  normY: number;
  openness: number;
}

export interface VisionDetectionSnapshot {
  frameWidth: number;
  frameHeight: number;
  goalpostBounds: { x: number; y: number; w: number; h: number } | null;
  keeperBounds: { x: number; y: number; w: number; h: number } | null;
  keeperNormX: number;
  keeperVelocityX: number;
  keeperDirection: KeeperDirection;
  predictedKeeperNormX: number;
  ballCenter: { x: number; y: number; r: number } | null;
  recommendedZone: ShootingZone;
  zoneCandidates: ZoneCandidate[];
  swipePath: {
    startX: number;
    startY: number;
    ctrlX: number;
    ctrlY: number;
    endX: number;
    endY: number;
    durationMs: number;
  } | null;
  hudVerifiedScore: number;
  processingMs: number;
}

export interface ShotRecord {
  shotNumber: number;
  zone: ShootingZone;
  keeperDirection: KeeperDirection;
  outcome: ShotOutcome;
  verifiedScoreAfter: number;
  scoreDelta: number;
  timestamp: string;
}
