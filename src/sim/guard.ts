import { pointToCell } from './grid';
import { hasLineOfSight, isInCone, angleDeg } from './los';
import { advanceAlongPath, findPath, nearestWalkableCell } from './pathfinding';
import type { Balance, BodyState, GridState, GuardMode, GuardRuntime, MissionEvent, Point } from './types';

/** بافت یک تیک گارد؛ همهٔ اثرات بیرونی (آلارم، کشف جسد، دستگیری) با کالبک به مأموریت اعلام می‌شوند. */
export interface GuardTickContext {
  grid: GridState;
  balance: Balance;
  time: number;
  alarmUntil: number;
  playerPos: Point;
  playerAlive: boolean;
  /** سنجهٔ دید بازیکن در لحظه (ضریب ناحیه × وضعیت). */
  playerVisibility: number;
  /** صدایی که این گارد در همین تیک شنیده (یا null). */
  heardNoise: Point | null;
  /** گارد در حال خنثی‌سازی است: حرکت گشت متوقف می‌شود. */
  held?: boolean;
  bodies: BodyState[];
  emit: (event: MissionEvent) => void;
  raiseAlarm: (source: GuardRuntime, pos: Point) => void;
  raiseLocalAlarm: (source: GuardRuntime, pos: Point) => void;
  onCapture: (guard: GuardRuntime, playerPos: Point) => void;
  onBodyDiscovered: (guard: GuardRuntime, body: BodyState) => void;
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** نرخ انباشت توجه از دید مستقیم: (1.6 − 0.6·d/برد) × ضریب دید ÷ زمان تشخیص پایه. */
export function visionRate(balance: Balance, distance: number, visibility: number): number {
  const normalized = Math.min(1, Math.max(0, distance / balance.vision.range));
  return ((1.6 - 0.6 * normalized) * visibility) / balance.vision.baseDetectTime;
}

/**
 * نرخ حس نزدیک (حضور در شعاع ۱٫۶ خانه): کندتر از دید مستقیم و مقیاس‌شده با ضریب دید.
 * پایه ۱/(۶·زمان تشخیص) و در فاصلهٔ ≤۱ خانه (پشت/پهلو در گشت) دو برابر می‌شود؛
 * بنابراین خنثی‌سازی ۱٫۲ ثانیه‌ای از پشت ممکن است، ولی ماندن پشت گارد او را مشکوک می‌کند.
 */
export function nearSenseRate(balance: Balance, visibility: number): number {
  return visibility / (balance.vision.baseDetectTime * 6);
}

/** آیا بازیکن در مخروط دید گارد (۷۰°، ۷ خانه) با خط دید است؟ */
export function guardSeesPlayer(
  guard: GuardRuntime,
  playerPos: Point,
  grid: GridState,
  balance: Balance,
  visibility?: number,
): boolean {
  void visibility;
  if (!isInCone(guard.pos, guard.facing, balance.vision.fov, balance.vision.range, playerPos)) return false;
  return hasLineOfSight(grid, guard.pos, playerPos);
}

function changeMode(guard: GuardRuntime, mode: GuardMode, ctx: GuardTickContext): void {
  if (guard.mode === mode) return;
  guard.mode = mode;
  guard.stateTime = 0;
  ctx.emit({ type: 'guard-mode', guardId: guard.id, mode });
}

function enterPatrol(guard: GuardRuntime, ctx: GuardTickContext): void {
  changeMode(guard, 'PATROL', ctx);
  guard.path = [];
  guard.pathTarget = null;
  guard.waitTimer = 0;
  guard.lookTimer = 0;
  guard.attention = 0;
  guard.stimulusKind = null;
  guard.searchBound = false;
  guard.bodySpotProgress = 0;
}

function enterSuspicious(guard: GuardRuntime, ctx: GuardTickContext, stimulus: Point): void {
  changeMode(guard, 'SUSPICIOUS', ctx);
  guard.stimulusPos = stimulus;
  guard.path = [];
  guard.pathTarget = null;
  guard.suspiciousLowTime = 0;
  guard.facing = angleDeg(guard.pos, stimulus);
}

function enterInvestigate(guard: GuardRuntime, ctx: GuardTickContext, target: Point, kind: 'noise' | 'body' | 'player'): void {
  changeMode(guard, 'INVESTIGATE', ctx);
  guard.stimulusPos = target;
  guard.lastKnown = target;
  guard.stimulusKind = kind;
  guard.lookAnchor = target;
  guard.lookTimer = 0;
  guard.path = [];
  guard.pathTarget = null;
  guard.waitTimer = 0;
}

function enterChase(guard: GuardRuntime, ctx: GuardTickContext, target: Point): void {
  const fresh = guard.mode !== 'CHASE';
  changeMode(guard, 'CHASE', ctx);
  guard.attention = 1;
  guard.lastKnown = target;
  if (fresh) {
    guard.chaseLoseTimer = 0;
    guard.repathTimer = 0;
    guard.path = [];
    guard.pathTarget = null;
    guard.lookTimer = 0;
    ctx.raiseAlarm(guard, target);
  }
}

/**
 * فرستادن گارد به SEARCH در نقطه‌ای مشخص.
 * `bound` یعنی تا پایان آلارم سراسری تمدید شود؛ `duration` مدت ثابت (مثلاً آلارم محلی) را تعیین می‌کند.
 */
export function orderSearch(
  guard: GuardRuntime,
  ctx: GuardTickContext,
  origin: Point,
  opts: { bound?: boolean; duration?: number } = {},
): void {
  if (guard.down) return;
  changeMode(guard, 'SEARCH', ctx);
  guard.lastKnown = origin;
  guard.searchOrigin = origin;
  guard.searchBound = Boolean(opts.bound) && ctx.alarmUntil > ctx.time;
  if (opts.duration !== undefined) {
    guard.searchUntil = ctx.time + opts.duration;
    guard.searchBound = false;
  } else if (guard.searchBound) {
    guard.searchUntil = Math.min(ctx.time + ctx.balance.guard.searchDuration, ctx.alarmUntil);
  } else {
    guard.searchUntil = ctx.time + ctx.balance.guard.searchDuration;
  }
  guard.searchWaypointIndex = 0;
  guard.path = [];
  guard.pathTarget = null;
  guard.waitTimer = 0;
  guard.lookTimer = 0;
  guard.attention = 0;
  guard.stimulusKind = null;
  guard.bodySpotProgress = 0;
}

function advanceGuard(guard: GuardRuntime, speed: number, dt: number): boolean {
  const step = advanceAlongPath(guard.pos, guard.path, guard.facing, speed, dt);
  guard.pos = step.pos;
  guard.path = step.path;
  guard.facing = step.facing;
  return step.moved;
}

function planPathTo(guard: GuardRuntime, grid: GridState, goal: Point, from: Point = guard.pos): void {
  const start = pointToCell(from);
  const goalCell = nearestWalkableCell(grid, pointToCell(goal), goal);
  guard.path = [];
  guard.pathTarget = null;
  if (!goalCell) return;
  const path = findPath(grid, start, goalCell);
  if (path.length > 0) {
    guard.path = path;
    guard.pathTarget = goalCell;
  }
}

/** گام حرکت در PATROL: پیمایش نقاط با توقف‌های تعیین‌شده. */
function patrolMove(guard: GuardRuntime, ctx: GuardTickContext, dt: number): void {
  if (guard.waitTimer > 0) {
    guard.waitTimer = Math.max(0, guard.waitTimer - dt);
    return;
  }
  const { grid, balance } = ctx;
  const waypoints = guard.waypoints;
  if (waypoints.length === 0) return;
  const wp = waypoints[guard.waypointIndex % waypoints.length];
  const target: Point = { x: wp.col + 0.5, y: wp.row + 0.5 };
  if (dist(guard.pos, target) <= 0.06) {
    guard.pos = { ...target };
    guard.waitTimer = wp.wait ?? 0;
    const nextWp = waypoints[(guard.waypointIndex + 1) % waypoints.length];
    guard.facing = wp.facing ?? angleDeg(target, { x: nextWp.col + 0.5, y: nextWp.row + 0.5 });
    guard.waypointIndex = (guard.waypointIndex + 1) % waypoints.length;
    guard.path = [];
    guard.pathTarget = null;
    return;
  }
  const needsPlan =
    guard.path.length === 0 ||
    !guard.pathTarget ||
    guard.pathTarget.col !== wp.col ||
    guard.pathTarget.row !== wp.row;
  if (needsPlan) {
    const path = findPath(grid, pointToCell(guard.pos), { col: wp.col, row: wp.row });
    if (path.length === 0) {
      // مسیر بسته یا ناموجود: به نقطهٔ بعدی رد می‌شویم تا گارد گیر نکند.
      guard.waypointIndex = (guard.waypointIndex + 1) % waypoints.length;
      guard.path = [];
      guard.pathTarget = null;
      return;
    }
    guard.path = path;
    guard.pathTarget = { col: wp.col, row: wp.row };
  }
  advanceGuard(guard, balance.guard.patrolSpeed, dt);
}

/** جست‌وجوی اطراف آخرین نقطهٔ معلوم: دورزدن میان چند خانهٔ قابل‌عبور نزدیک. */
function searchMove(guard: GuardRuntime, ctx: GuardTickContext, dt: number): void {
  const { grid, balance } = ctx;
  const origin = guard.searchOrigin ?? guard.lastKnown ?? guard.pos;
  const originCell = nearestWalkableCell(grid, pointToCell(origin), origin) ?? pointToCell(guard.pos);
  const offsets: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [2, 0],
    [0, 2],
    [-2, 0],
    [0, -2],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  const candidates: Point[] = offsets.map(([dc, dr]) => ({ x: originCell.col + dc + 0.5, y: originCell.row + dr + 0.5 }));

  for (let attempt = 0; attempt < candidates.length; attempt += 1) {
    const target = candidates[guard.searchWaypointIndex % candidates.length];
    if (guard.path.length === 0) {
      if (dist(guard.pos, target) <= 0.12) {
        guard.searchWaypointIndex = (guard.searchWaypointIndex + 1) % candidates.length;
        continue;
      }
      const goalCell = nearestWalkableCell(grid, pointToCell(target), target);
      if (!goalCell || dist(guard.pos, { x: goalCell.col + 0.5, y: goalCell.row + 0.5 }) <= 0.12) {
        guard.searchWaypointIndex = (guard.searchWaypointIndex + 1) % candidates.length;
        continue;
      }
      const path = findPath(grid, pointToCell(guard.pos), goalCell);
      if (path.length === 0) {
        guard.searchWaypointIndex = (guard.searchWaypointIndex + 1) % candidates.length;
        continue;
      }
      guard.path = path;
      guard.pathTarget = goalCell;
    }
    advanceGuard(guard, balance.guard.searchSpeed, dt);
    return;
  }
}

/** گام INVESTIGATE: رفتن به سمت محرک، سپس ۳ ثانیه نگاه‌کردن. */
function investigateMove(guard: GuardRuntime, ctx: GuardTickContext, dt: number): boolean {
  const { grid, balance } = ctx;
  const target = guard.stimulusPos ?? guard.lastKnown ?? guard.pos;
  const targetCell = nearestWalkableCell(grid, pointToCell(target), target);
  if (!targetCell) return true;
  const center: Point = { x: targetCell.col + 0.5, y: targetCell.row + 0.5 };
  const arrived = dist(guard.pos, center) <= 0.2;
  if (!arrived) {
    if (guard.path.length === 0) {
      const path = findPath(grid, pointToCell(guard.pos), targetCell);
      if (path.length === 0) {
        // در همان خانه هستیم یا مسیر بسته است.
        if (dist(guard.pos, { x: pointToCell(guard.pos).col + 0.5, y: pointToCell(guard.pos).row + 0.5 }) <= 0.25) {
          return true;
        }
        return false;
      }
      guard.path = path;
      guard.pathTarget = targetCell;
    }
    advanceGuard(guard, balance.guard.investigateSpeed, dt);
    return false;
  }
  guard.path = [];
  guard.pathTarget = null;
  guard.pos = center;
  guard.facing = angleDeg(guard.pos, target);
  return true;
}

function spotBody(guard: GuardRuntime, ctx: GuardTickContext, dt: number): boolean {
  const { grid, balance } = ctx;
  let spotted: BodyState | null = null;
  let spottedDist = Infinity;
  for (const body of ctx.bodies) {
    if (body.hidden || body.discovered) continue;
    const d = dist(guard.pos, body.pos);
    if (d > balance.guard.bodySpotRange + 1e-9) continue;
    if (!hasLineOfSight(grid, guard.pos, body.pos)) continue;
    if (d < spottedDist) {
      spotted = body;
      spottedDist = d;
    }
  }
  if (!spotted) {
    guard.bodySpotProgress = 0;
    return false;
  }
  guard.bodySpotProgress += dt;
  if (guard.bodySpotProgress < balance.guard.bodySpotDelay) return false;
  guard.bodySpotProgress = 0;
  spotted.discovered = true;
  ctx.onBodyDiscovered(guard, spotted);
  enterInvestigate(guard, ctx, spotted.pos, 'body');
  return true;
}

/** یک تیک کامل ماشین حالت گارد (پنج حالت). */
export function updateGuard(guard: GuardRuntime, ctx: GuardTickContext, dt: number): void {
  if (guard.down) return;
  const { grid, balance, time } = ctx;
  const { vision } = balance;
  const visible =
    ctx.playerAlive && guardSeesPlayer(guard, ctx.playerPos, grid, balance);
  guard.seesPlayer = visible;
  const d = dist(guard.pos, ctx.playerPos);
  const near = ctx.playerAlive && d <= vision.nearSenseRadius + 1e-6 && hasLineOfSight(grid, guard.pos, ctx.playerPos);

  if (guard.mode === 'CHASE') {
    // نزدیک‌ترین فاصله برای دستگیری
    if (ctx.playerAlive && d <= balance.guard.catchRange + 1e-9 && hasLineOfSight(grid, guard.pos, ctx.playerPos)) {
      ctx.onCapture(guard, ctx.playerPos);
      guard.stateTime += dt;
      return;
    }
    const seesInChase =
      ctx.playerAlive && d <= vision.range + 1e-9 && hasLineOfSight(grid, guard.pos, ctx.playerPos);
    if (seesInChase) {
      guard.lastKnown = ctx.playerPos;
      guard.chaseLoseTimer = 0;
    } else {
      guard.chaseLoseTimer += dt;
    }
    if (guard.chaseLoseTimer >= balance.guard.loseTime) {
      const origin = guard.lastKnown ?? guard.pos;
      const bound = ctx.alarmUntil > time;
      orderSearch(guard, ctx, origin, { bound });
      return;
    }
    const goal = seesInChase ? ctx.playerPos : guard.lastKnown ?? guard.pos;
    const goalCell = pointToCell(goal);
    if (seesInChase) {
      guard.repathTimer -= dt;
      if (guard.repathTimer <= 0 || !guard.pathTarget || guard.pathTarget.col !== goalCell.col || guard.pathTarget.row !== goalCell.row) {
        planPathTo(guard, grid, goal);
        guard.repathTimer = 0.25;
      }
    } else if (guard.path.length === 0 || !guard.pathTarget) {
      planPathTo(guard, grid, goal);
    }
    advanceGuard(guard, balance.guard.chaseSpeed, dt);
    if (seesInChase) guard.facing = angleDeg(guard.pos, ctx.playerPos);
    if (ctx.playerAlive && dist(guard.pos, ctx.playerPos) <= balance.guard.catchRange + 1e-9 && hasLineOfSight(grid, guard.pos, ctx.playerPos)) {
      ctx.onCapture(guard, ctx.playerPos);
    }
    guard.stateTime += dt;
    return;
  }

  // کشف جسد (در همهٔ حالت‌های غیر تعقیب)
  if (guard.mode !== 'INVESTIGATE' || guard.stimulusKind !== 'body') {
    if (spotBody(guard, ctx, dt)) {
      guard.stateTime += dt;
      return;
    }
  }

  if (guard.mode === 'PATROL') {
    let rate = 0;
    if (visible) {
      rate = visionRate(balance, d, ctx.playerVisibility);
      if (d <= 1.0 + 1e-9) rate *= 2;
      guard.lastKnown = ctx.playerPos;
      guard.stimulusPos = ctx.playerPos;
      guard.stimulusKind = 'player';
    } else if (near) {
      rate = nearSenseRate(balance, ctx.playerVisibility) * (d <= 1.0 + 1e-9 ? 2 : 1);
      guard.stimulusPos = ctx.playerPos;
    }
    if (rate > 0) guard.attention = Math.min(1.5, guard.attention + rate * dt);
    else guard.attention = Math.max(0, guard.attention - vision.attentionDecay * dt);

    if (guard.attention >= vision.detectThreshold) {
      enterChase(guard, ctx, ctx.playerPos);
      guard.stateTime += dt;
      return;
    }
    if (ctx.heardNoise) {
      enterInvestigate(guard, ctx, ctx.heardNoise, 'noise');
      guard.stateTime += dt;
      return;
    }
    if (guard.attention >= vision.suspiciousThreshold) {
      enterSuspicious(guard, ctx, guard.stimulusPos ?? ctx.playerPos);
      guard.stateTime += dt;
      return;
    }
    if (!ctx.held) patrolMove(guard, ctx, dt);
    guard.stateTime += dt;
    return;
  }

  if (guard.mode === 'SUSPICIOUS') {
    if (near && !visible) {
      guard.attention = Math.min(1.5, guard.attention + nearSenseRate(balance, ctx.playerVisibility) * dt);
    } else if (visible) {
      // گارد به سمت محرک چرخیده؛ اگر بازیکن هنوز در دید باشد توجه ادامه می‌یابد.
      const rate = visionRate(balance, d, ctx.playerVisibility);
      guard.attention = Math.min(1.5, guard.attention + rate * dt);
      guard.lastKnown = ctx.playerPos;
      guard.stimulusPos = ctx.playerPos;
    } else {
      guard.attention = Math.max(0, guard.attention - vision.attentionDecay * dt);
    }
    if (guard.stimulusPos) guard.facing = angleDeg(guard.pos, guard.stimulusPos);

    if (guard.attention < vision.suspiciousThreshold) {
      guard.suspiciousLowTime += dt;
    } else {
      guard.suspiciousLowTime = 0;
    }
    if (guard.suspiciousLowTime >= balance.guard.suspiciousExitDelay) {
      enterPatrol(guard, ctx);
      return;
    }
    if (ctx.heardNoise && guard.suspiciousLowTime < balance.guard.suspiciousExitDelay) {
      enterInvestigate(guard, ctx, ctx.heardNoise, 'noise');
      guard.stateTime += dt;
      return;
    }
    if (
      guard.attention >= vision.detectThreshold ||
      (guard.attention >= vision.suspiciousThreshold && guard.stateTime >= balance.guard.suspiciousToInvestigateDelay)
    ) {
      enterInvestigate(guard, ctx, guard.lastKnown ?? guard.stimulusPos ?? guard.pos, 'player');
      guard.stateTime += dt;
      return;
    }
    guard.stateTime += dt;
    return;
  }

  if (guard.mode === 'INVESTIGATE') {
    if (visible) {
      guard.lastKnown = ctx.playerPos;
      enterChase(guard, ctx, ctx.playerPos);
      guard.stateTime += dt;
      return;
    }
    if (near) {
      guard.attention = Math.min(1.5, guard.attention + nearSenseRate(balance, ctx.playerVisibility) * dt);
      if (guard.attention >= vision.detectThreshold) {
        guard.lastKnown = ctx.playerPos;
        enterChase(guard, ctx, ctx.playerPos);
        guard.stateTime += dt;
        return;
      }
    } else {
      guard.attention = Math.max(0, guard.attention - vision.attentionDecay * dt);
    }
    if (ctx.heardNoise) {
      enterInvestigate(guard, ctx, ctx.heardNoise, 'noise');
      guard.stateTime += dt;
      return;
    }
    const arrived = investigateMove(guard, ctx, dt);
    if (arrived) {
      guard.lookTimer += dt;
      if (guard.lookTimer >= balance.guard.investigateLookTime) {
        const kind = guard.stimulusKind;
        const at = guard.stimulusPos ?? guard.pos;
        if (kind === 'body') {
          guard.attention = 0;
          enterPatrol(guard, ctx);
          ctx.raiseLocalAlarm(guard, at);
          return;
        }
        enterPatrol(guard, ctx);
        return;
      }
    }
    guard.stateTime += dt;
    return;
  }

  if (guard.mode === 'SEARCH') {
    if (visible) {
      guard.lastKnown = ctx.playerPos;
      enterChase(guard, ctx, ctx.playerPos);
      guard.stateTime += dt;
      return;
    }
    if (near) {
      guard.attention = Math.min(1.5, guard.attention + nearSenseRate(balance, ctx.playerVisibility) * dt);
      if (guard.attention >= vision.detectThreshold) {
        guard.lastKnown = ctx.playerPos;
        enterChase(guard, ctx, ctx.playerPos);
        guard.stateTime += dt;
        return;
      }
    }
    if (time >= guard.searchUntil) {
      if (guard.searchBound && ctx.alarmUntil > time) {
        guard.searchUntil = Math.min(time + balance.guard.searchDuration, ctx.alarmUntil);
      } else {
        enterPatrol(guard, ctx);
        return;
      }
    }
    searchMove(guard, ctx, dt);
    guard.stateTime += dt;
    return;
  }
}
