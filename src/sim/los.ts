import { blocksSightAt } from './grid';
import type { CameraDef, GridState, Point } from './types';

/** زاویهٔ جهت‌دار از a به b بر حسب درجه (۰ = شرق، ۹۰ = جنوب). */
export function angleDeg(a: Point, b: Point): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

/** اختلاف مطلق دو زاویه در بازهٔ [۰، ۱۸۰]. */
export function angleDiffDeg(a: number, b: number): number {
  const raw = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return raw;
}

/** آیا نقطه در مخروط دید (زاویهٔ مرکز + نیم‌زاویه) و برد داده‌شده است؟ */
export function isInCone(
  origin: Point,
  facingDeg: number,
  fovDeg: number,
  range: number,
  point: Point,
): boolean {
  const dist = Math.hypot(point.x - origin.x, point.y - origin.y);
  if (dist > range + 1e-9) return false;
  if (dist < 1e-9) return true;
  return angleDiffDeg(angleDeg(origin, point), facingDeg) <= fovDeg / 2 + 1e-6;
}

export function distancePoints(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * خط دید شبکه‌ای: نمونه‌برداری متراکم روی پاره‌خط.
 * خانهٔ دیوار/کانتینر/درِ بسته در میانهٔ مسیر دید را می‌بندد.
 */
export function hasLineOfSight(grid: GridState, from: Point, to: Point): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-9) return true;
  const steps = Math.max(2, Math.ceil(dist / 0.05));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const x = from.x + dx * t;
    const y = from.y + dy * t;
    if (blocksSightAt(grid, Math.floor(x), Math.floor(y))) return false;
  }
  return true;
}

/** پالیگان دید (مختصات شبکه) برای رندر؛ از مرکز موجودیت تا نخستین مانع در هر پرتو. */
export function computeVisionPolygon(
  grid: GridState,
  origin: Point,
  facingDeg: number,
  fovDeg: number,
  range: number,
  rays = 28,
): Point[] {
  const points: Point[] = [{ x: origin.x, y: origin.y }];
  const half = fovDeg / 2;
  const step = 0.08;
  const count = Math.max(2, rays);
  for (let i = 0; i <= count; i += 1) {
    const angle = ((facingDeg - half + (i / count) * fovDeg) * Math.PI) / 180;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    let travelled = 0;
    let hitX = origin.x + ux * range;
    let hitY = origin.y + uy * range;
    while (travelled < range) {
      const next = Math.min(range, travelled + step);
      const x = origin.x + ux * next;
      const y = origin.y + uy * next;
      if (blocksSightAt(grid, Math.floor(x), Math.floor(y))) {
        hitX = origin.x + ux * Math.max(0.1, travelled - 0.05);
        hitY = origin.y + uy * Math.max(0.1, travelled - 0.05);
        break;
      }
      travelled = next;
    }
    points.push({ x: hitX, y: hitY });
  }
  return points;
}

/** زاویهٔ فعلی دوربین در زمان t (چرخش رفت‌وبرگشتی سینوسی با دورهٔ داده‌شده). */
export function cameraAngleAt(camera: Pick<CameraDef, 'baseAngle' | 'swingAngle' | 'period'>, time: number): number {
  if (!camera.period) return camera.baseAngle;
  return camera.baseAngle + camera.swingAngle * Math.sin((2 * Math.PI * time) / camera.period);
}
