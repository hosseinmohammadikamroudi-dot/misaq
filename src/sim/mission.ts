import {
  cellCenter,
  gridWithDoorsOpen,
  isDoorOpen,
  isWalkable,
  isWalkableCell,
  openDoorAt,
  parseGrid,
  pointToCell,
  tileAt,
} from './grid';
import { advanceAlongPath, findPath, nearestWalkableCell } from './pathfinding';
import { angleDeg, cameraAngleAt, hasLineOfSight, isInCone } from './los';
import { canHear, stepNoiseRadius } from './noise';
import { canExecute, canTakedown, moveSpeed, playerVisibilityFactor, targetSeesPlayer } from './operative';
import { orderSearch, updateGuard } from './guard';
import type { GuardTickContext } from './guard';
import type {
  ActionType,
  Balance,
  CameraRuntime,
  Cell,
  GuardRuntime,
  HideSpotRuntime,
  InteractableRuntime,
  MissionCheckpoint,
  MissionCommand,
  MissionDefinition,
  MissionEvent,
  MissionHudSnapshot,
  MissionRating,
  MissionState,
  MissionStats,
  PendingNoise,
  PlayerState,
  Point,
  TargetRuntime,
} from './types';

const EPS = 1e-6;

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function sameCell(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row;
}

/** ساخت وضعیت آغازین مأموریت (یا بازخوانی از چک‌پوینت با گاردهای ریست و هدف حذف‌شده در صورت targetDone). */
export function createMissionState(
  mission: MissionDefinition,
  balance: Balance,
  checkpoint?: MissionCheckpoint | null,
): MissionState {
  const grid = parseGrid(mission);
  const cp =
    checkpoint && checkpoint.missionId === mission.id && checkpoint.evidenceTaken
      ? { missionId: mission.id, evidenceTaken: true, targetDone: Boolean(checkpoint.targetDone) }
      : null;
  const evidenceTaken = Boolean(cp);
  const targetDone = Boolean(cp?.targetDone);

  const player: PlayerState = {
    pos: cellCenter(mission.entry),
    facing: 0,
    crouched: false,
    moving: false,
    path: [],
    action: null,
    pendingInteraction: null,
    noisemakers: balance.player.noisemakerCount,
    stepNoiseTimer: 0,
  };

  const guards: GuardRuntime[] = mission.guards.map((def) => {
    const wps = def.waypoints;
    const first = wps[0];
    const next = wps[1 % wps.length];
    const pos = cellCenter(first);
    const facing = first.facing ?? angleDeg(pos, cellCenter(next));
    return {
      id: def.id,
      name: def.name,
      pos,
      facing,
      mode: 'PATROL',
      attention: 0,
      waypoints: wps,
      waypointIndex: wps.length > 1 ? 1 : 0,
      waitTimer: first.wait ?? 0,
      path: [],
      pathTarget: null,
      stateTime: 0,
      suspiciousLowTime: 0,
      investigateTimer: 0,
      lookTimer: 0,
      lookAnchor: null,
      searchUntil: 0,
      searchOrigin: null,
      chaseLoseTimer: 0,
      repathTimer: 0,
      lastKnown: null,
      stimulusPos: null,
      down: false,
      downAt: null,
      hidden: false,
      bodySpotProgress: 0,
      seesPlayer: false,
      searchWaypointIndex: 0,
      stimulusKind: null,
      searchBound: false,
    };
  });

  const tWps = mission.accountant.waypoints;
  const tFirst = tWps[0];
  const tNext = tWps[1 % tWps.length];
  const tPos = cellCenter(tFirst);
  const target: TargetRuntime = {
    id: mission.accountant.id,
    name: mission.accountant.name,
    pos: tPos,
    facing: angleDeg(tPos, cellCenter(tNext)),
    active: !targetDone,
    waypoints: tWps,
    waypointIndex: tWps.length > 1 ? 1 : 0,
    waitTimer: tFirst.wait ?? 0,
    path: [],
    pathTarget: null,
    executed: targetDone,
  };

  const camera: CameraRuntime = {
    id: mission.camera.id,
    pos: cellCenter(mission.camera),
    disabled: false,
    angle: cameraAngleAt(mission.camera, 0),
    fill: 0,
    alertedUntil: 0,
  };

  // کارت دفتر همراه با دفتر کل برداشته شده است؛ هر دو در بازخوانی چک‌پوینت مصرف‌شده‌اند.
  const interactables: InteractableRuntime[] = mission.interactables.map((item) => ({
    ...item,
    used: evidenceTaken && (item.type === 'evidence' || item.type === 'card'),
  }));
  const hideSpots: HideSpotRuntime[] = mission.hideSpots.map((spot) => ({ ...spot, occupiedBodies: 0 }));

  return {
    mission,
    balance,
    time: 0,
    paused: false,
    grid,
    player,
    guards,
    target,
    camera,
    interactables,
    hideSpots,
    pendingNoises: [],
    bodies: [],
    cardTaken: evidenceTaken,
    evidenceTaken,
    targetDone,
    dockDark: false,
    noisemakerSelected: false,
    alarmCount: 0,
    alarmUntil: 0,
    alarmLastKnown: null,
    stats: { alarms: 0, fullDetections: 0, bodyFound: false, cameraTriggered: false },
    checkpoint: cp ?? { missionId: mission.id, evidenceTaken: false, targetDone: false },
    status: 'running',
    softFailMessage: null,
    showVision: false,
    events: [],
    noiseBursts: [],
    lastSeenReason: null,
  };
}

/** سنجهٔ دید بازیکن در وضعیت کنونی. */
export function currentVisibility(state: MissionState): number {
  return playerVisibilityFactor(
    state.mission,
    state.balance,
    state.player.pos,
    state.player.crouched,
    state.dockDark,
  );
}

/** رویداد صدا: ثبت حلقهٔ بصری + رویداد برای شنیدن گاردها در همین گام. */
export function emitNoise(
  state: MissionState,
  pos: Point,
  radius: number,
  kind: 'step' | 'noisemaker' | 'impact',
): void {
  state.noiseBursts = state.noiseBursts.filter((burst) => burst.startTime >= state.time - 1.2);
  state.noiseBursts.push({ pos: { x: pos.x, y: pos.y }, radius, startTime: state.time, kind });
  state.events.push({ type: 'noise', pos: { x: pos.x, y: pos.y }, radius, kind });
}

function pushToast(state: MissionState, message: string): void {
  state.events.push({ type: 'toast', message });
}

function pushEvent(state: MissionState, event: MissionEvent): void {
  state.events.push(event);
}

export function evaluateRating(stats: MissionStats): MissionRating {
  if (stats.alarms > 0) return 'bloody';
  if (stats.bodyFound || stats.fullDetections > 0) return 'clean';
  return 'silent';
}

/** آیا فرمان لغو (Esc) چیزی برای لغو دارد؟ */
export function hasCancellable(state: MissionState): boolean {
  const p = state.player;
  return Boolean(state.noisemakerSelected || p.action || p.pendingInteraction || p.path.length > 0);
}

function cancelAction(state: MissionState, reason: string): void {
  const action = state.player.action;
  if (!action) return;
  state.player.action = null;
  pushEvent(state, { type: 'action-cancelled', reason });
}

function startAction(
  state: MissionState,
  type: ActionType,
  targetId: string,
  label: string,
  duration: number,
  range: number,
): void {
  const player = state.player;
  if (player.action) return;
  player.path = [];
  player.pendingInteraction = null;
  player.action = { type, targetId, label, elapsed: 0, duration, range };
  pushEvent(state, { type: 'action-start', actionType: type, label });
}

function markInteractableUsed(state: MissionState, id: string): void {
  const item = state.interactables.find((entry) => entry.id === id);
  if (item) item.used = true;
}

function actionTypeOf(item: InteractableRuntime): ActionType {
  return item.type;
}

function actionLabelOf(item: InteractableRuntime): string {
  switch (item.type) {
    case 'evidence':
      return 'برداشتن دفتر کل';
    case 'fusebox-camera':
      return 'خاموش‌کردن دوربین';
    case 'fusebox-lights':
      return 'خاموش‌کردن چراغ‌های اسکله';
    default:
      return item.label;
  }
}

function playerPath(state: MissionState, start: Cell, goal: Cell): Cell[] {
  const grid = state.cardTaken ? gridWithDoorsOpen(state.grid) : state.grid;
  return findPath(grid, start, goal);
}

function findTargetApproach(state: MissionState): { cell: Cell; path: Cell[] } | null {
  const { balance, grid, target, player } = state;
  const targetCell = pointToCell(target.pos);
  const startCell = pointToCell(player.pos);
  let best: { cell: Cell; path: Cell[] } | null = null;
  let bestLen = Infinity;
  for (const [dc, dr] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const cell: Cell = { col: targetCell.col + dc, row: targetCell.row + dr };
    if (!isWalkable(grid, cell.col, cell.row)) continue;
    const center = cellCenter(cell);
    // خانهٔ رویکرد باید هم در برد اجرا باشد و هم بیرون مخروط دید هدف (غافلگیری از پشت/پهلو).
    if (!canExecute(balance, target, center, grid).ok) continue;
    if (sameCell(cell, startCell)) return { cell, path: [] };
    const path = playerPath(state, startCell, cell);
    if (path.length === 0) continue;
    if (path.length < bestLen) {
      best = { cell, path };
      bestLen = path.length;
    }
  }
  return best;
}

function resolvePending(state: MissionState): void {
  const { balance, grid, mission } = state;
  const p = state.player;
  const pending = p.pendingInteraction;
  if (!pending || p.action) return;

  if (pending === 'target') {
    const target = state.target;
    if (!target.active || target.executed) {
      p.pendingInteraction = null;
      p.path = [];
      return;
    }
    const check = canExecute(balance, target, p.pos, grid);
    if (check.ok) {
      startAction(state, 'execute', target.id, `اجرای حکم — ${target.name}`, balance.player.executeTime, balance.player.executeRange);
      return;
    }
    if (check.reason === 'target-aware') {
      p.pendingInteraction = null;
      p.path = [];
      return;
    }
    const approach = findTargetApproach(state);
    if (!approach) {
      pushToast(state, 'راه نزدیک به هدف بسته است — حکم ممکن نیست');
      p.pendingInteraction = null;
      p.path = [];
      return;
    }
    if (p.path.length === 0) {
      if (approach.path.length > 0) p.path = approach.path;
      else if (!sameCell(pointToCell(p.pos), approach.cell)) {
        pushToast(state, 'راه نزدیک به هدف بسته است — حکم ممکن نیست');
        p.pendingInteraction = null;
      }
    }
    return;
  }

  if (pending.startsWith('guard:')) {
    const guard = state.guards.find((g) => g.id === pending.slice('guard:'.length));
    if (!guard || guard.down) {
      p.pendingInteraction = null;
      p.path = [];
      return;
    }
    if (dist(p.pos, guard.pos) <= balance.player.takedownRange + EPS) {
      const check = canTakedown(balance, guard, p.pos);
      if (check.ok) {
        startAction(state, 'takedown', guard.id, `خنثی‌سازی — ${guard.name}`, balance.player.takedownTime, balance.player.takedownRange);
        return;
      }
      if (check.reason === 'guard-aware') pushToast(state, 'گارد متوجه توست — خنثی‌سازی ممکن نیست');
      else if (check.reason === 'facing') pushToast(state, 'خنثی‌سازی فقط از پشت یا پهلو ممکن است');
      else pushToast(state, 'برای خنثی‌سازی نزدیک‌تر شو');
      p.pendingInteraction = null;
      p.path = [];
      return;
    }
    if (p.path.length === 0) {
      const path = playerPath(state, pointToCell(p.pos), pointToCell(guard.pos));
      if (path.length > 0) p.path = path;
      else if (!sameCell(pointToCell(p.pos), pointToCell(guard.pos))) {
        pushToast(state, 'مسیر به گارد بسته است');
        p.pendingInteraction = null;
      }
    }
    return;
  }

  if (pending.startsWith('interactable:')) {
    const id = pending.slice('interactable:'.length);
    const item = state.interactables.find((entry) => entry.id === id);
    if (!item || item.used) {
      p.pendingInteraction = null;
      p.path = [];
      return;
    }
    const center = cellCenter(item);
    const range = Math.max(item.range, balance.player.interactRange);
    if (item.type === 'card') {
      // کارت به‌صورت خودکار هنگام نزدیک‌شدن برداشته می‌شود.
      if (dist(p.pos, center) <= balance.player.interactRange + EPS) {
        p.pendingInteraction = null;
        p.path = [];
        return;
      }
      if (p.path.length === 0) {
        const goal = isWalkableCell(grid, item) ? { col: item.col, row: item.row } : nearestWalkableCell(grid, item, p.pos);
        const path = goal ? playerPath(state, pointToCell(p.pos), goal) : [];
        if (path.length > 0) p.path = path;
        else {
          pushToast(state, 'مسیر کارت بسته است');
          p.pendingInteraction = null;
        }
      }
      return;
    }
    if (dist(p.pos, center) <= range + EPS) {
      startAction(state, actionTypeOf(item), item.id, actionLabelOf(item), item.duration, range);
      return;
    }
    if (p.path.length === 0) {
      const goal = isWalkableCell(grid, item) ? { col: item.col, row: item.row } : nearestWalkableCell(grid, item, p.pos);
      const path = goal ? playerPath(state, pointToCell(p.pos), goal) : [];
      if (path.length > 0) p.path = path;
      else {
        pushToast(state, 'مسیر بسته است — برای دفتر سرپرست کارت لازم است');
        p.pendingInteraction = null;
      }
    }
    return;
  }

  if (pending.startsWith('hide:')) {
    const spot = state.hideSpots.find((entry) => entry.id === pending.slice('hide:'.length));
    if (!spot) {
      p.pendingInteraction = null;
      p.path = [];
      return;
    }
    const center = cellCenter(spot);
    if (dist(p.pos, center) <= balance.player.interactRange + EPS) {
      const body = state.bodies.find((b) => !b.hidden && dist(b.pos, center) <= 2.5 + EPS);
      if (!body) {
        pushToast(state, 'جنازه‌ای نزدیک این مخفیگاه نیست');
        p.pendingInteraction = null;
        return;
      }
      startAction(state, 'hide-body', spot.id, `پنهان‌کردن جسد — ${spot.label}`, balance.player.hideBodyTime, balance.player.interactRange);
      return;
    }
    if (p.path.length === 0) {
      const goal = nearestWalkableCell(grid, spot, center);
      const path = goal ? playerPath(state, pointToCell(p.pos), goal) : [];
      if (path.length > 0) p.path = path;
      else {
        pushToast(state, 'مسیر مخفیگاه بسته است');
        p.pendingInteraction = null;
      }
    }
    return;
  }

  if (pending === 'extract') {
    if (!state.targetDone) {
      pushToast(state, 'ابتدا حکم اجرا شود');
      p.pendingInteraction = null;
      return;
    }
    const ex = mission.extraction;
    const center = cellCenter(ex);
    if (dist(p.pos, center) <= balance.player.interactRange + EPS) {
      startAction(state, 'extract', ex.label, 'استخراج از حصار ساحلی', balance.player.extractTime, balance.player.interactRange);
      return;
    }
    if (p.path.length === 0) {
      const path = playerPath(state, pointToCell(p.pos), ex);
      if (path.length > 0) p.path = path;
      else {
        pushToast(state, 'مسیر استخراج بسته است');
        p.pendingInteraction = null;
      }
    }
    return;
  }

  p.pendingInteraction = null;
}

function isExtractionCell(mission: MissionDefinition, cell: Cell): boolean {
  const zone = mission.extractionZone;
  return cell.col >= zone.colMin && cell.col <= zone.colMax && cell.row >= zone.rowMin && cell.row <= zone.rowMax;
}

function applyClick(state: MissionState, cell: Cell): void {
  const { grid, mission } = state;
  const p = state.player;
  const point = cellCenter(cell);

  interface Candidate {
    kind: 'target' | 'guard' | 'interactable' | 'hide';
    id: string;
    d: number;
    prio: number;
  }
  const candidates: Candidate[] = [];
  if (state.target.active && !state.target.executed) {
    const d = dist(point, state.target.pos);
    if (d <= 0.8) candidates.push({ kind: 'target', id: state.target.id, d, prio: 0 });
  }
  for (const guard of state.guards) {
    if (guard.down) continue;
    const d = dist(point, guard.pos);
    if (d <= 0.8) candidates.push({ kind: 'guard', id: guard.id, d, prio: 1 });
  }
  for (const item of state.interactables) {
    if (item.used) continue;
    if (sameCell(cell, item)) candidates.push({ kind: 'interactable', id: item.id, d: 0, prio: 2 });
  }
  for (const spot of state.hideSpots) {
    if (sameCell(cell, spot)) candidates.push({ kind: 'hide', id: spot.id, d: 0, prio: 3 });
  }
  candidates.sort((a, b) => a.d - b.d || a.prio - b.prio);
  const hit = candidates[0];

  // فرمان جدید: اقدام/اشارهٔ قبلی لغو می‌شود.
  if (p.action) cancelAction(state, 'فرمان جدید');
  p.pendingInteraction = null;
  p.path = [];

  if (hit) {
    if (hit.kind === 'interactable') p.pendingInteraction = `interactable:${hit.id}`;
    else if (hit.kind === 'guard') p.pendingInteraction = `guard:${hit.id}`;
    else if (hit.kind === 'hide') p.pendingInteraction = `hide:${hit.id}`;
    else p.pendingInteraction = 'target';
    resolvePending(state);
    return;
  }

  const inExtraction = isExtractionCell(mission, cell);
  if (inExtraction) {
    if (!state.targetDone) {
      pushToast(state, 'ابتدا حکم اجرا شود');
      // با این حال به سمت نقطهٔ استخراج می‌رود (شکست نرم/بازخورد روشن).
    } else {
      p.pendingInteraction = 'extract';
      resolvePending(state);
      return;
    }
  }

  const doorTile = tileAt(grid, cell.col, cell.row) === 'door';
  if (doorTile && !state.cardTaken) {
    pushToast(state, 'درِ کارتی بسته است — ابتدا کارت دفتر را بردارید');
  }
  let goal: Cell | null = cell;
  const reachableDirect = isWalkable(grid, cell.col, cell.row) && (!doorTile || state.cardTaken);
  if (!reachableDirect) {
    goal = nearestWalkableCell(grid, cell, p.pos);
  }
  if (!goal) {
    pushToast(state, 'مسیر بسته است');
    return;
  }
  const path = playerPath(state, pointToCell(p.pos), goal);
  if (path.length > 0) {
    p.path = path;
  } else if (!sameCell(pointToCell(p.pos), goal)) {
    const viaOpen = state.cardTaken ? [] : findPath(gridWithDoorsOpen(grid), pointToCell(p.pos), goal);
    const needsCard = viaOpen.some((cell) => tileAt(grid, cell.col, cell.row) === 'door');
    pushToast(
      state,
      needsCard ? 'درِ کارتی بسته است — ابتدا کارت دفتر را بردارید' : 'مسیر بسته است',
    );
  }
}

function applyCommand(state: MissionState, command: MissionCommand): void {
  const { balance } = state;
  const p = state.player;
  switch (command.type) {
    case 'togglePause':
      state.paused = !state.paused;
      return;
    case 'setCrouch':
      p.crouched = command.crouched;
      return;
    case 'setVision':
      state.showVision = command.show;
      return;
    case 'selectNoisemaker':
      if (p.noisemakers <= 0) {
        state.noisemakerSelected = false;
        pushToast(state, 'طعمهٔ صوتی تمام شده است');
        return;
      }
      state.noisemakerSelected = !state.noisemakerSelected;
      if (state.noisemakerSelected) pushToast(state, 'طعمهٔ صوتی: مقصدی تا ۵ خانه انتخاب کن (Esc لغو)');
      return;
    case 'noisemakerClick': {
      if (!state.noisemakerSelected) return;
      if (p.noisemakers <= 0) {
        state.noisemakerSelected = false;
        pushToast(state, 'طعمهٔ صوتی تمام شده است');
        return;
      }
      if (dist(p.pos, command.pos) > balance.player.noisemakerRange + EPS) {
        pushToast(state, 'مقصد دورتر از برد طعمه است (حداکثر ۵ خانه)');
        return;
      }
      p.noisemakers -= 1;
      state.noisemakerSelected = false;
      const pending: PendingNoise = {
        pos: { x: command.pos.x, y: command.pos.y },
        triggerAt: state.time + balance.player.noisemakerFuse,
        radius: balance.player.noisemakerNoise,
      };
      state.pendingNoises.push(pending);
      pushEvent(state, { type: 'noisemaker-thrown', pos: { ...pending.pos }, at: pending.triggerAt });
      pushToast(state, 'طعمهٔ صوتی فعال شد — پس از ۰٫۶ ثانیه صدا می‌دهد');
      return;
    }
    case 'cancel': {
      if (state.noisemakerSelected) {
        state.noisemakerSelected = false;
        return;
      }
      if (p.action) {
        cancelAction(state, 'بازیکن لغو کرد');
        p.path = [];
        p.pendingInteraction = null;
        return;
      }
      if (p.pendingInteraction || p.path.length > 0) {
        p.pendingInteraction = null;
        p.path = [];
        pushEvent(state, { type: 'action-cancelled', reason: 'بازیکن لغو کرد' });
      }
      return;
    }
    case 'click':
      applyClick(state, command.cell);
      return;
  }
}

function tickPendingNoises(state: MissionState): void {
  const due = state.pendingNoises.filter((noise) => noise.triggerAt <= state.time + EPS);
  if (due.length === 0) return;
  state.pendingNoises = state.pendingNoises.filter((noise) => noise.triggerAt > state.time + EPS);
  for (const noise of due) {
    emitNoise(state, noise.pos, noise.radius, 'noisemaker');
  }
}

function completeAction(state: MissionState, action: NonNullable<PlayerState['action']>): void {
  const { mission } = state;
  const p = state.player;
  p.action = null;
  pushEvent(state, { type: 'action-complete', actionType: action.type });

  switch (action.type) {
    case 'takedown': {
      const guard = state.guards.find((g) => g.id === action.targetId);
      if (!guard || guard.down) return;
      guard.down = true;
      guard.downAt = { ...guard.pos };
      guard.hidden = false;
      guard.attention = 0;
      guard.path = [];
      guard.seesPlayer = false;
      guard.bodySpotProgress = 0;
      state.bodies.push({ id: guard.id, kind: 'guard', pos: { ...guard.pos }, hidden: false, discovered: false });
      pushEvent(state, { type: 'guard-down', guardId: guard.id, pos: { ...guard.pos } });
      pushToast(state, `${guard.name} از کار افتاد — جسد را پنهان کن`);
      return;
    }
    case 'execute': {
      const target = state.target;
      if (!target.active || target.executed) return;
      target.executed = true;
      target.active = false;
      target.waitTimer = 0;
      target.path = [];
      state.targetDone = true;
      state.checkpoint = { ...state.checkpoint, targetDone: true };
      pushEvent(state, { type: 'target-executed', pos: { ...target.pos } });
      pushToast(state, 'حکم اجرا شد — اکنون به حصار ساحلی برو و استخراج کن');
      if (state.checkpoint.evidenceTaken) {
        pushEvent(state, { type: 'checkpoint', checkpoint: { ...state.checkpoint } });
      }
      return;
    }
    case 'evidence': {
      markInteractableUsed(state, action.targetId);
      state.evidenceTaken = true;
      state.checkpoint = { missionId: mission.id, evidenceTaken: true, targetDone: state.targetDone };
      pushEvent(state, { type: 'evidence-taken' });
      pushEvent(state, { type: 'checkpoint', checkpoint: { ...state.checkpoint } });
      pushToast(state, 'دفتر کل برداشته شد — چک‌پوینت ثبت شد');
      return;
    }
    case 'card': {
      markInteractableUsed(state, action.targetId);
      state.cardTaken = true;
      pushEvent(state, { type: 'card-taken' });
      pushToast(state, 'کارت دفتر برداشته شد');
      return;
    }
    case 'fusebox-camera': {
      markInteractableUsed(state, action.targetId);
      state.camera.disabled = true;
      state.camera.fill = 0;
      state.camera.alertedUntil = state.time + 1;
      pushEvent(state, { type: 'fusebox', which: 'camera' });
      pushToast(state, 'دوربین مداربسته خاموش شد');
      return;
    }
    case 'fusebox-lights': {
      markInteractableUsed(state, action.targetId);
      state.dockDark = true;
      pushEvent(state, { type: 'fusebox', which: 'lights' });
      pushToast(state, 'چراغ‌های اسکله خاموش شد — در اسکله مخفی‌تر شدی');
      return;
    }
    case 'hide-body': {
      const spot = state.hideSpots.find((entry) => entry.id === action.targetId);
      if (!spot) return;
      const center = cellCenter(spot);
      const body = state.bodies.find((b) => !b.hidden && dist(b.pos, center) <= 2.5 + EPS);
      if (!body) return;
      body.hidden = true;
      const guard = state.guards.find((g) => g.id === body.id);
      if (guard) guard.hidden = true;
      spot.occupiedBodies += 1;
      pushEvent(state, { type: 'body-hidden', spotId: spot.id });
      pushToast(state, 'جسد در مخفیگاه پنهان شد');
      return;
    }
    case 'extract': {
      if (!state.targetDone) {
        pushToast(state, 'ابتدا حکم اجرا شود');
        return;
      }
      state.status = 'won';
      state.noisemakerSelected = false;
      const rating = evaluateRating(state.stats);
      pushEvent(state, {
        type: 'won',
        rating,
        evidenceTaken: state.evidenceTaken,
        stats: { ...state.stats },
      });
      return;
    }
  }
}

function tickAction(state: MissionState, dt: number): void {
  const { balance } = state;
  const p = state.player;
  const action = p.action;
  if (!action) return;
  p.moving = false;

  if (action.type === 'takedown') {
    const guard = state.guards.find((g) => g.id === action.targetId);
    if (!guard || guard.down) {
      cancelAction(state, 'هدف از کار افتاده');
      return;
    }
    if (guard.mode !== 'PATROL' || guard.attention >= balance.vision.suspiciousThreshold) {
      cancelAction(state, 'گارد متوجه شد');
      pushToast(state, 'گارد متوجه شد — خنثی‌سازی لغو شد');
      return;
    }
  }

  if (action.type === 'execute') {
    const target = state.target;
    if (!target.active || target.executed) {
      cancelAction(state, 'هدف در دسترس نیست');
      return;
    }
    if (dist(p.pos, target.pos) > balance.player.executeRange + 0.15) {
      cancelAction(state, 'هدف از برد خارج شد');
      pushToast(state, 'هدف از برد خارج شد — حکم لغو شد');
      return;
    }
  }

  action.elapsed += dt;
  if (action.elapsed >= action.duration - EPS) {
    completeAction(state, action);
  }
}

function tickPlayer(state: MissionState, dt: number): void {
  const { balance, grid, mission } = state;
  const p = state.player;

  // برداشتن خودکار کارت دفتر هنگام نزدیک‌شدن.
  for (const item of state.interactables) {
    if (item.type !== 'card' || item.used) continue;
    if (dist(p.pos, cellCenter(item)) <= balance.player.interactRange + EPS) {
      item.used = true;
      state.cardTaken = true;
      pushEvent(state, { type: 'card-taken' });
      pushToast(state, 'کارت دفتر برداشته شد');
      if (p.pendingInteraction === `interactable:${item.id}`) {
        p.pendingInteraction = null;
        p.path = [];
      }
    }
  }

  // باز شدن خودکار درِ کارتی نزدیک بازیکن.
  if (state.cardTaken) {
    for (const door of mission.doors) {
      if (isDoorOpen(grid, door.col, door.row)) continue;
      if (dist(p.pos, cellCenter(door)) <= 1.6 + EPS) {
        openDoorAt(grid, door.col, door.row);
        pushEvent(state, { type: 'door-opened', id: door.id });
        pushToast(state, `${door.label ?? 'درِ کارتی'} باز شد`);
      }
    }
  }

  if (p.action) {
    tickAction(state, dt);
    return;
  }

  if (p.path.length > 0) {
    const res = advanceAlongPath(p.pos, p.path, p.facing, moveSpeed(balance, p.crouched), dt);
    p.pos = res.pos;
    p.path = res.path;
    p.facing = res.facing;
    p.moving = p.path.length > 0 && res.moved;
    if (res.moved) {
      p.stepNoiseTimer -= dt;
      if (p.stepNoiseTimer <= 0) {
        emitNoise(state, p.pos, stepNoiseRadius(balance, p.crouched), 'step');
        p.stepNoiseTimer = balance.player.noiseStepInterval;
      }
    }
  } else {
    p.moving = false;
  }
  if (!p.moving) p.stepNoiseTimer = 0;
  resolvePending(state);
}

function failTargetSpotted(state: MissionState): void {
  if (state.status !== 'running') return;
  const { balance } = state;
  state.status = 'soft-fail';
  state.softFailMessage = 'عملیات لو رفت — هدف فرار کرد';
  state.player.path = [];
  state.player.action = null;
  state.noisemakerSelected = false;
  state.alarmCount += 1;
  state.alarmUntil = state.time + balance.guard.alarmDuration;
  state.alarmLastKnown = { ...state.target.pos };
  pushEvent(state, { type: 'alarm', pos: { ...state.target.pos }, source: 'target', count: state.alarmCount });
  pushEvent(state, {
    type: 'soft-fail',
    message: state.softFailMessage,
    evidenceTaken: state.evidenceTaken,
    targetDone: state.targetDone,
  });
  pushToast(state, state.softFailMessage);
}

function tickTarget(state: MissionState, dt: number): void {
  const { balance, grid, target } = state;
  if (!target.active || target.executed) return;
  const executing = state.player.action?.type === 'execute' && state.player.action.targetId === target.id;
  if (targetSeesPlayer(balance, target, state.player.pos, grid, executing)) {
    failTargetSpotted(state);
    return;
  }
  const wps = target.waypoints;
  if (wps.length === 0) return;
  if (target.waitTimer > 0) {
    target.waitTimer = Math.max(0, target.waitTimer - dt);
    return;
  }
  const wp = wps[target.waypointIndex % wps.length];
  const targetPoint = cellCenter(wp);
  if (dist(target.pos, targetPoint) <= 0.06) {
    target.waitTimer = wp.wait ?? 0;
    const nextWp = wps[(target.waypointIndex + 1) % wps.length];
    target.facing = wp.facing ?? angleDeg(targetPoint, cellCenter(nextWp));
    target.waypointIndex = (target.waypointIndex + 1) % wps.length;
    target.path = [];
    target.pathTarget = null;
    return;
  }
  if (target.path.length === 0 || !target.pathTarget || !sameCell(target.pathTarget, { col: wp.col, row: wp.row })) {
    const path = findPath(grid, pointToCell(target.pos), { col: wp.col, row: wp.row });
    if (path.length === 0) {
      target.waitTimer = 0.5;
      target.waypointIndex = (target.waypointIndex + 1) % wps.length;
      return;
    }
    target.path = path;
    target.pathTarget = { col: wp.col, row: wp.row };
  }
  const step = advanceAlongPath(target.pos, target.path, target.facing, balance.target.speed, dt);
  target.pos = step.pos;
  target.path = step.path;
  target.facing = step.facing;
}

function guardAlarmCtx(state: MissionState): GuardTickContext {
  return {
    grid: state.grid,
    balance: state.balance,
    time: state.time,
    alarmUntil: state.alarmUntil,
    playerPos: state.player.pos,
    playerAlive: state.status === 'running',
    playerVisibility: 1,
    heardNoise: null,
    bodies: state.bodies,
    emit: (event) => pushEvent(state, event),
    raiseAlarm: () => undefined,
    raiseLocalAlarm: () => undefined,
    onCapture: () => undefined,
    onBodyDiscovered: () => undefined,
  };
}

function triggerCameraAlarm(state: MissionState, pos: Point): void {
  const { balance } = state;
  state.stats.alarms += 1;
  state.stats.cameraTriggered = true;
  state.alarmCount += 1;
  state.alarmUntil = state.time + balance.guard.alarmDuration;
  state.alarmLastKnown = { ...pos };
  pushEvent(state, { type: 'alarm', pos: { ...pos }, source: 'camera', count: state.alarmCount });
  pushToast(state, 'دوربین شناسایی کرد — آلارم سراسری!');
  const ctx = guardAlarmCtx(state);
  for (const guard of state.guards) {
    if (guard.down) continue;
    orderSearch(guard, ctx, pos, { bound: true });
  }
}

function tickCamera(state: MissionState, dt: number): void {
  const { balance, camera, grid, mission } = state;
  camera.angle = cameraAngleAt(mission.camera, state.time);
  if (camera.disabled) {
    camera.fill = Math.max(0, camera.fill - balance.vision.attentionDecay * dt);
    return;
  }
  const p = state.player;
  const canLook = state.time >= camera.alertedUntil;
  const inSight =
    canLook &&
    isInCone(camera.pos, camera.angle, balance.camera.fov, balance.camera.range, p.pos) &&
    hasLineOfSight(grid, camera.pos, p.pos);
  if (inSight) {
    const visibility = playerVisibilityFactor(mission, balance, p.pos, p.crouched, state.dockDark);
    camera.fill = Math.min(1, camera.fill + (dt * visibility) / balance.camera.fillTime);
    if (camera.fill >= 1 - EPS) {
      camera.fill = 0;
      camera.alertedUntil = state.time + 2.5;
      triggerCameraAlarm(state, p.pos);
    }
  } else {
    camera.fill = Math.max(0, camera.fill - balance.vision.attentionDecay * dt);
  }
}

function makeGuardCtx(
  state: MissionState,
  heardNoise: Point | null,
  visibility: number,
): GuardTickContext {
  const { balance, grid } = state;
  const ctx: GuardTickContext = {
    grid,
    balance,
    time: state.time,
    alarmUntil: state.alarmUntil,
    playerPos: state.player.pos,
    playerAlive: state.status === 'running',
    playerVisibility: visibility,
    heardNoise,
    bodies: state.bodies,
    emit: (event) => pushEvent(state, event),
    raiseAlarm: (source, pos) => {
      const firstGlobal = state.stats.alarms === 0;
      state.stats.fullDetections += 1;
      state.stats.alarms += 1;
      state.alarmCount += 1;
      state.alarmLastKnown = { ...pos };
      pushEvent(state, { type: 'alarm', pos: { ...pos }, source: 'guard', count: state.alarmCount });
      if (firstGlobal) {
        state.alarmUntil = state.time + balance.guard.alarmDuration;
      }
      ctx.alarmUntil = state.alarmUntil;
      if (firstGlobal) {
        pushToast(state, 'آلارم! همهٔ گاردها در جست‌وجو هستند');
        for (const guard of state.guards) {
          if (guard === source || guard.down) continue;
          orderSearch(guard, ctx, pos, { bound: true });
        }
      } else {
        const near = state.guards
          .filter((g) => g !== source && !g.down && g.mode !== 'CHASE')
          .sort((a, b) => dist(a.pos, pos) - dist(b.pos, pos))
          .slice(0, balance.guard.alarmNearCount);
        pushToast(state, 'آلارم — گاردهای نزدیک به جست‌وجو آمدند');
        for (const guard of near) {
          orderSearch(guard, ctx, pos, { duration: balance.guard.searchDuration });
        }
      }
    },
    raiseLocalAlarm: (source, pos) => {
      void source;
      pushEvent(state, { type: 'alarm-local', pos: { ...pos } });
      pushToast(state, 'آلارم محلی — گاردهای نزدیک به جست‌وجو آمدند');
      const near = state.guards
        .filter((g) => !g.down)
        .sort((a, b) => dist(a.pos, pos) - dist(b.pos, pos))
        .slice(0, balance.guard.alarmNearCount);
      const searchCtx = guardAlarmCtx(state);
      for (const guard of near) {
        orderSearch(guard, searchCtx, pos, { duration: balance.guard.alarmDuration });
      }
    },
    onCapture: (_guard, playerPos) => {
      if (state.status !== 'running') return;
      state.status = 'captured';
      state.player.path = [];
      state.player.action = null;
      state.noisemakerSelected = false;
      pushEvent(state, {
        type: 'captured',
        evidenceTaken: state.evidenceTaken,
        targetDone: state.targetDone,
      });
      void playerPos;
    },
    onBodyDiscovered: (_guard, body) => {
      state.stats.bodyFound = true;
      pushEvent(state, { type: 'body-found', pos: { ...body.pos } });
      pushToast(state, 'جسد کشف شد! گاردها هوشیار شدند');
    },
  };
  return ctx;
}

function tickGuards(state: MissionState, dt: number): void {
  const { balance, grid } = state;
  const freshNoises = state.noiseBursts.filter((burst) => burst.startTime === state.time);
  const visibility = currentVisibility(state);
  const action = state.player.action;
  const heldId = action?.type === 'takedown' ? action.targetId : null;
  for (const guard of state.guards) {
    if (guard.down) continue;
    const heard =
      freshNoises
        .filter((burst) => canHear(grid, burst.pos, burst.radius, guard.pos, balance))
        .sort((a, b) => b.radius - a.radius)[0] ?? null;
    const ctx = makeGuardCtx(state, heard ? heard.pos : null, visibility);
    ctx.held = guard.id === heldId;
    updateGuard(guard, ctx, dt);
    if (state.status !== 'running') break;
  }
}

/**
 * یک گام شبیه‌سازی قطعی: ابتدا فرمان‌ها (حتی در مکث تاکتیکی)، سپس در صورت نبود مکث
 * جهان را به اندازهٔ dt جلو می‌برد. تغییر درجا؛ همان وضعیت برگردانده می‌شود.
 */
export function stepMission(state: MissionState, commands: readonly MissionCommand[], dt: number): MissionState {
  if (state.status !== 'running') return state;
  for (const command of commands) {
    applyCommand(state, command);
    if (state.status !== 'running') return state;
  }
  if (state.paused) return state;
  const step = Math.max(0, dt);
  if (step <= 0) return state;

  state.time += step;
  tickPlayer(state, step);
  if (state.status !== 'running') return state;
  tickPendingNoises(state);
  tickTarget(state, step);
  if (state.status !== 'running') return state;
  tickCamera(state, step);
  if (state.status !== 'running') return state;
  tickGuards(state, step);
  return state;
}

/** ساخت Snapshot سبک HUD (برای به‌روزرسانی React با نرخ محدود). */
export function buildHudSnapshot(
  state: MissionState,
  meta: { runId: number; callsign: string },
): MissionHudSnapshot {
  const { balance } = state;
  const activeGuards = state.guards.filter((g) => !g.down);
  const alarm = activeGuards.some((g) => g.mode === 'CHASE' || g.mode === 'SEARCH');
  const suspicious =
    !alarm &&
    activeGuards.some(
      (g) => g.mode === 'SUSPICIOUS' || g.mode === 'INVESTIGATE' || g.attention >= balance.vision.suspiciousThreshold,
    );
  const alert: MissionHudSnapshot['alert'] = alarm ? 'alarm' : suspicious ? 'suspicious' : 'calm';
  const alertText =
    alert === 'alarm'
      ? 'آلارم فعال — تعقیب یا جست‌وجو'
      : alert === 'suspicious'
        ? 'گاردها مشکوک شده‌اند'
        : 'اوضاع آرام است';

  let objectiveTitle: string;
  let objectiveDetail: string;
  if (state.status === 'won') {
    objectiveTitle = 'عملیات کامل شد';
    objectiveDetail = 'حکم اجرا و از حصار ساحلی استخراج شد';
  } else if (!state.targetDone) {
    objectiveTitle = 'اجرای حکم حسابدار';
    objectiveDetail = state.evidenceTaken
      ? 'دفتر کل برداشته شد — در دفتر سرپرست حکم را اجرا کن'
      : 'در دفتر سرپرست؛ دفتر کل روی میز است (جانبی: چک‌پوینت)';
  } else {
    objectiveTitle = 'استخراج از حصار ساحلی';
    objectiveDetail = 'به حصار ساحلی در غرب نقشه برو و ۲ ثانیه تعامل کن';
  }

  const action = state.player.action
    ? {
        label: state.player.action.label,
        progress: Math.max(0, Math.min(1, state.player.action.elapsed / state.player.action.duration)),
      }
    : null;
  const prompt = state.paused
    ? 'مکث تاکتیکی — فرمان بده؛ Space ادامه می‌دهد'
    : state.noisemakerSelected
      ? 'طعمهٔ صوتی: مقصدی تا ۵ خانه انتخاب کن (Esc لغو)'
      : null;

  return {
    runId: meta.runId,
    callsign: meta.callsign,
    missionTitle: state.mission.title,
    missionTarget: state.mission.targetName,
    objectiveTitle,
    objectiveDetail,
    visibility: Math.round(currentVisibility(state) * 100) / 100,
    crouched: state.player.crouched,
    noisemakers: state.player.noisemakers,
    noisemakerSelected: state.noisemakerSelected,
    paused: state.paused,
    alert,
    alertText,
    alarmCount: state.alarmCount,
    evidenceTaken: state.evidenceTaken,
    targetDone: state.targetDone,
    cardTaken: state.cardTaken,
    action,
    prompt,
    time: state.time,
    showVision: state.showVision,
  };
}
