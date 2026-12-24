import { blocksNoiseAt } from './grid';
import type { Balance, GridState, Point } from './types';

/** شعاع صدای قدم بازیکن بر اساس وضعیت خزیدن. */
export function stepNoiseRadius(balance: Balance, crouched: boolean): number {
  return crouched ? balance.player.noiseCrouch : balance.player.noiseWalk;
}

/** شمار موانع (دیوار/کانتینر/در بسته) روی خط میان منبع و شنونده، حداکثر تا سقف شاخه‌ها. */
export function wallCutsBetween(grid: GridState, source: Point, listener: Point, maxCuts: number): number {
  const dx = listener.x - source.x;
  const dy = listener.y - source.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-9) return 0;
  const steps = Math.max(2, Math.ceil(dist / 0.05));
  const seen = new Set<string>();
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const col = Math.floor(source.x + dx * t);
    const row = Math.floor(source.y + dy * t);
    if (!blocksNoiseAt(grid, col, row)) continue;
    seen.add(`${col},${row}`);
  }
  return Math.min(seen.size, maxCuts);
}

/** شعاع مؤثر پس از تضعیف هر مانع (۴۰٪ و سپس ۶۴٪؛ حداکثر دو برش). */
export function effectiveNoiseRadius(
  baseRadius: number,
  grid: GridState,
  source: Point,
  listener: Point,
  balance: Balance,
): number {
  const cuts = wallCutsBetween(grid, source, listener, balance.noise.maxBranches);
  return baseRadius * Math.pow(1 - balance.noise.wallAttenuation, cuts);
}

/** آیا شنونده صدای انتشار یافته در منبع را می‌شنود؟ */
export function canHear(
  grid: GridState,
  source: Point,
  baseRadius: number,
  listener: Point,
  balance: Balance,
): boolean {
  const dist = Math.hypot(listener.x - source.x, listener.y - source.y);
  return dist <= effectiveNoiseRadius(baseRadius, grid, source, listener, balance) + 1e-9;
}
