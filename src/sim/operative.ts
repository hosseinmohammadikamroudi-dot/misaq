import { angleDeg, angleDiffDeg, hasLineOfSight, isInCone } from './los';
import type { Balance, GridState, GuardRuntime, MissionDefinition, Point, TargetRuntime } from './types';

export type ActionBlockReason = 'guard-aware' | 'range' | 'facing' | 'target-inactive' | 'target-aware';

export type CheckResult = { ok: true } | { ok: false; reason: ActionBlockReason };

function inRect(pos: Point, rect: { colMin: number; colMax: number; rowMin: number; rowMax: number }): boolean {
  return pos.x >= rect.colMin && pos.x <= rect.colMax + 1 && pos.y >= rect.rowMin && pos.y <= rect.rowMax + 1;
}

/** ضریب نور ناحیه (۱ = روشن؛ کوچک‌تر = مخفی‌تر): اسکله/کوچه/حصار. */
export function zoneFactor(
  mission: MissionDefinition,
  balance: Balance,
  pos: Point,
  dockDark: boolean,
): number {
  const { dockRect, darkRects } = mission.lightZones;
  if (inRect(pos, dockRect)) return dockDark ? balance.light.dockDark : balance.light.dockLit;
  if (darkRects.some((rect) => inRect(pos, rect))) return balance.light.shade;
  return balance.light.lit;
}

/** سنجهٔ دید بازیکن = ضریب ناحیه × ضریب وضعیت (ایستاده ۱٫۰ / خزیده ۰٫۸). */
export function playerVisibilityFactor(
  mission: MissionDefinition,
  balance: Balance,
  pos: Point,
  crouched: boolean,
  dockDark: boolean,
): number {
  const stance = crouched ? balance.player.crouchVisibility : balance.player.standVisibility;
  return zoneFactor(mission, balance, pos, dockDark) * stance;
}

export function moveSpeed(balance: Balance, crouched: boolean): number {
  return crouched ? balance.player.crouchSpeed : balance.player.walkSpeed;
}

/** آیا بازیکن در نیم‌صفحهٔ پشت یا پهلو (نه روبه‌رو)ی گارد است؟ */
export function isRearOrFlank(facingDeg: number, guardPos: Point, playerPos: Point): boolean {
  const diff = angleDiffDeg(facingDeg, angleDeg(guardPos, playerPos));
  return diff >= 90 - 1e-6;
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * شرط خنثی‌سازی گارد: غافل (PATROL و توجه زیر آستانهٔ مشکوک)، فاصله ≤ برد،
 * و از پشت/پهلو. حسابدار هدف این تابع نیست.
 */
export function canTakedown(balance: Balance, guard: GuardRuntime, playerPos: Point): CheckResult {
  if (guard.down) return { ok: false, reason: 'target-inactive' };
  if (guard.mode !== 'PATROL' || guard.attention >= balance.vision.suspiciousThreshold) {
    return { ok: false, reason: 'guard-aware' };
  }
  if (dist(guard.pos, playerPos) > balance.player.takedownRange + 1e-6) return { ok: false, reason: 'range' };
  if (!isRearOrFlank(guard.facing, guard.pos, playerPos)) return { ok: false, reason: 'facing' };
  return { ok: true };
}

/**
 * آیا حسابدار بازیکن را می‌بیند؟ (مخروط ۱۰۰°، برد ۴ خانه، خط دید؛
 * یا حس نزدیک ۱٫۲ خانه از هر سو). هنگام اجرای حکم، حس نزدیک ۳۶۰° سرکوب
 * می‌شود تا غافلگیری از پشت ممکن باشد؛ چرخش ناگهانی هدف هنوز از طریق مخروط لو می‌رود.
 */
export function targetSeesPlayer(
  balance: Balance,
  target: TargetRuntime,
  playerPos: Point,
  grid: GridState,
  executing = false,
): boolean {
  if (!target.active || target.executed) return false;
  const d = dist(target.pos, playerPos);
  const near = d <= balance.target.nearRange + 1e-6;
  const inCone = isInCone(target.pos, target.facing, balance.target.fov, balance.target.range, playerPos);
  if (!near && !inCone) return false;
  if (!hasLineOfSight(grid, target.pos, playerPos)) return false;
  if (inCone) return true;
  return near && !executing;
}

/**
 * شرط آغاز/ادامهٔ «اجرای حکم»: هدف فعال، فاصله ≤ ۱٫۲ خانه و هدف متوجه نباشد.
 * (هنگام اجرا، شرط حس نزدیک سرکوب می‌شود؛ برای شروع باید بیرون مخروط هدف باشیم.)
 */
export function canExecute(
  balance: Balance,
  target: TargetRuntime,
  playerPos: Point,
  grid: GridState,
): CheckResult {
  if (!target.active || target.executed) return { ok: false, reason: 'target-inactive' };
  if (dist(target.pos, playerPos) > balance.player.executeRange + 1e-6) return { ok: false, reason: 'range' };
  if (targetSeesPlayer(balance, target, playerPos, grid, true)) return { ok: false, reason: 'target-aware' };
  return { ok: true };
}
