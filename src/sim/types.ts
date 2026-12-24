import type { Point } from './iso';

export type { Point };

export type TileKind = 'floor' | 'wall' | 'container' | 'door' | 'water';

export interface GridState {
  cols: number;
  rows: number;
  tiles: TileKind[][];
  /** کلید خانه‌های درِ بازشده به شکل «col,row». */
  openDoors: string[];
}

export interface Cell {
  col: number;
  row: number;
}

export interface Waypoint extends Cell {
  wait?: number;
  /** جهت نگاه هنگام توقف، درجه (۰ = شرق، ۹۰ = جنوب). */
  facing?: number;
}

export interface RectZone {
  colMin: number;
  colMax: number;
  rowMin: number;
  rowMax: number;
}

export type InteractableType = 'card' | 'evidence' | 'fusebox-camera' | 'fusebox-lights';

export interface InteractableDef extends Cell {
  id: string;
  type: InteractableType;
  label: string;
  duration: number;
  range: number;
}

export interface HideSpotDef extends Cell {
  id: string;
  label: string;
}

export interface GuardDef {
  id: string;
  name: string;
  waypoints: Waypoint[];
}

export interface TargetDef {
  id: string;
  name: string;
  waypoints: Waypoint[];
}

export interface CameraDef extends Cell {
  id: string;
  baseAngle: number;
  swingAngle: number;
  period: number;
}

export interface MissionDefinition {
  id: string;
  title: string;
  rank: number;
  rankLabel: string;
  targetName: string;
  summary: string;
  width: number;
  height: number;
  tiles: string[];
  entry: Cell;
  extraction: Cell & { label: string };
  extractionZone: RectZone;
  doors: Array<{ id: string; col: number; row: number; label?: string }>;
  hideSpots: HideSpotDef[];
  interactables: InteractableDef[];
  guards: GuardDef[];
  accountant: TargetDef;
  camera: CameraDef;
  lightZones: {
    darkRects: RectZone[];
    dockRect: RectZone;
  };
}

export interface Balance {
  player: {
    walkSpeed: number;
    crouchSpeed: number;
    noiseWalk: number;
    noiseCrouch: number;
    noiseStepInterval: number;
    crouchVisibility: number;
    standVisibility: number;
    takedownTime: number;
    takedownRange: number;
    executeTime: number;
    executeRange: number;
    evidenceTime: number;
    extractTime: number;
    hideBodyTime: number;
    fuseboxTime: number;
    cardTime: number;
    interactRange: number;
    noisemakerCount: number;
    noisemakerRange: number;
    noisemakerFuse: number;
    noisemakerNoise: number;
  };
  vision: {
    fov: number;
    range: number;
    baseDetectTime: number;
    suspiciousThreshold: number;
    detectThreshold: number;
    attentionDecay: number;
    nearSenseRadius: number;
  };
  guard: {
    patrolSpeed: number;
    suspiciousExitDelay: number;
    suspiciousToInvestigateDelay: number;
    investigateSpeed: number;
    investigateLookTime: number;
    searchSpeed: number;
    searchDuration: number;
    chaseSpeed: number;
    loseTime: number;
    catchRange: number;
    bodySpotRange: number;
    bodySpotDelay: number;
    alarmDuration: number;
    alarmNearCount: number;
  };
  camera: {
    fov: number;
    range: number;
    fillTime: number;
    swingAngle: number;
    period: number;
  };
  target: {
    fov: number;
    range: number;
    nearRange: number;
    speed: number;
  };
  noise: {
    wallAttenuation: number;
    maxBranches: number;
  };
  light: {
    lit: number;
    shade: number;
    dockLit: number;
    dockDark: number;
  };
  evaluation: {
    silentMult: number;
    cleanMult: number;
    bloodyMult: number;
    baseReward: number;
    evidenceCredits: number;
    evidenceIntel: number;
    repeatFactor: number;
  };
  heat: {
    silent: number;
    clean: number;
    bloody: number;
    max: number;
  };
}

export type MissionRating = 'silent' | 'clean' | 'bloody';
export type GuardMode = 'PATROL' | 'SUSPICIOUS' | 'INVESTIGATE' | 'SEARCH' | 'CHASE';
export type ActionType =
  | 'takedown'
  | 'execute'
  | 'evidence'
  | 'card'
  | 'fusebox-camera'
  | 'fusebox-lights'
  | 'hide-body'
  | 'extract';

export type MissionStatus = 'running' | 'won' | 'captured' | 'soft-fail';

export interface MissionCheckpoint {
  missionId: string;
  evidenceTaken: boolean;
  targetDone: boolean;
}

export interface MissionStats {
  alarms: number;
  fullDetections: number;
  bodyFound: boolean;
  cameraTriggered: boolean;
}

export interface ActionState {
  type: ActionType;
  targetId: string;
  label: string;
  elapsed: number;
  duration: number;
  range: number;
}

export interface PlayerState {
  pos: Point;
  facing: number;
  crouched: boolean;
  moving: boolean;
  path: Cell[];
  action: ActionState | null;
  pendingInteraction: string | null;
  noisemakers: number;
  stepNoiseTimer: number;
}

export interface GuardRuntime {
  id: string;
  name: string;
  pos: Point;
  facing: number;
  mode: GuardMode;
  attention: number;
  waypoints: Waypoint[];
  waypointIndex: number;
  waitTimer: number;
  path: Cell[];
  pathTarget: Cell | null;
  stateTime: number;
  suspiciousLowTime: number;
  investigateTimer: number;
  lookTimer: number;
  lookAnchor: Point | null;
  searchUntil: number;
  searchOrigin: Point | null;
  chaseLoseTimer: number;
  repathTimer: number;
  lastKnown: Point | null;
  stimulusPos: Point | null;
  down: boolean;
  downAt: Point | null;
  hidden: boolean;
  bodySpotProgress: number;
  seesPlayer: boolean;
  searchWaypointIndex: number;
  /** نوع آخرین محرک برای پایان INVESTIGATE (صدا/جسد/بازیکن). */
  stimulusKind: 'noise' | 'body' | 'player' | null;
  /** آیا SEARCH فعلی به آلارم سراسری گره خورده است (تمدید تا پایان آلارم). */
  searchBound: boolean;
}

export interface TargetRuntime {
  id: string;
  name: string;
  pos: Point;
  facing: number;
  active: boolean;
  waypoints: Waypoint[];
  waypointIndex: number;
  waitTimer: number;
  path: Cell[];
  pathTarget: Cell | null;
  executed: boolean;
}

export interface CameraRuntime {
  id: string;
  pos: Point;
  disabled: boolean;
  angle: number;
  fill: number;
  alertedUntil: number;
}

export interface InteractableRuntime extends InteractableDef {
  used: boolean;
}

export interface HideSpotRuntime extends HideSpotDef {
  occupiedBodies: number;
}

export interface PendingNoise {
  pos: Point;
  triggerAt: number;
  radius: number;
}

export interface BodyState {
  id: string;
  kind: 'guard' | 'target';
  pos: Point;
  hidden: boolean;
  discovered: boolean;
}

export interface NoiseBurst {
  pos: Point;
  radius: number;
  startTime: number;
  kind: 'step' | 'noisemaker' | 'impact';
}

export type MissionEvent =
  | { type: 'toast'; message: string }
  | { type: 'noise'; pos: Point; radius: number; kind: 'step' | 'noisemaker' | 'impact' }
  | { type: 'noisemaker-thrown'; pos: Point; at: number }
  | { type: 'guard-mode'; guardId: string; mode: GuardMode }
  | { type: 'alarm'; pos: Point; source: 'guard' | 'camera' | 'target'; count: number }
  | { type: 'alarm-local'; pos: Point }
  | { type: 'guard-down'; guardId: string; pos: Point }
  | { type: 'body-hidden'; spotId: string }
  | { type: 'body-found'; pos: Point }
  | { type: 'card-taken' }
  | { type: 'door-opened'; id: string }
  | { type: 'evidence-taken' }
  | { type: 'checkpoint'; checkpoint: MissionCheckpoint }
  | { type: 'target-executed'; pos: Point }
  | { type: 'fusebox'; which: 'camera' | 'lights' }
  | { type: 'action-start'; actionType: ActionType; label: string }
  | { type: 'action-complete'; actionType: ActionType }
  | { type: 'action-cancelled'; reason: string }
  | { type: 'captured'; evidenceTaken: boolean; targetDone: boolean }
  | { type: 'soft-fail'; message: string; evidenceTaken: boolean; targetDone: boolean }
  | { type: 'won'; rating: MissionRating; evidenceTaken: boolean; stats: MissionStats };

export interface MissionState {
  mission: MissionDefinition;
  balance: Balance;
  time: number;
  paused: boolean;
  grid: GridState;
  player: PlayerState;
  guards: GuardRuntime[];
  target: TargetRuntime;
  camera: CameraRuntime;
  interactables: InteractableRuntime[];
  hideSpots: HideSpotRuntime[];
  pendingNoises: PendingNoise[];
  bodies: BodyState[];
  cardTaken: boolean;
  evidenceTaken: boolean;
  targetDone: boolean;
  /** چراغ‌های اسکله پس از کشیدن فیوز خاموش شده‌اند. */
  dockDark: boolean;
  noisemakerSelected: boolean;
  alarmCount: number;
  alarmUntil: number;
  alarmLastKnown: Point | null;
  stats: MissionStats;
  checkpoint: MissionCheckpoint;
  status: MissionStatus;
  softFailMessage: string | null;
  /** نمایش دید و مسیر گشت دشمنان (نگه‌داشتن Tab). */
  showVision: boolean;
  events: MissionEvent[];
  noiseBursts: NoiseBurst[];
  /** برای نمایش دیباگ: آخرین دلیل دیده‌شدن. */
  lastSeenReason: string | null;
}

export interface MissionHudSnapshot {
  runId: number;
  callsign: string;
  missionTitle: string;
  missionTarget: string;
  objectiveTitle: string;
  objectiveDetail: string;
  visibility: number;
  crouched: boolean;
  noisemakers: number;
  noisemakerSelected: boolean;
  paused: boolean;
  alert: 'calm' | 'suspicious' | 'alarm';
  alertText: string;
  alarmCount: number;
  evidenceTaken: boolean;
  targetDone: boolean;
  cardTaken: boolean;
  action: { label: string; progress: number } | null;
  prompt: string | null;
  time: number;
  showVision: boolean;
}

/** فرمان‌های ورودی به شبیه‌سازی (از صحنه/رابط؛ همه سریال‌پذیر و قطعی). */
export type MissionCommand =
  | { type: 'click'; cell: Cell }
  | { type: 'noisemakerClick'; pos: Point }
  | { type: 'selectNoisemaker' }
  | { type: 'cancel' }
  | { type: 'togglePause' }
  | { type: 'setCrouch'; crouched: boolean }
  | { type: 'setVision'; show: boolean };

export interface MissionStartPayload {
  runId: number;
  callsign: string;
  checkpoint: MissionCheckpoint | null;
  targetName: string;
}
