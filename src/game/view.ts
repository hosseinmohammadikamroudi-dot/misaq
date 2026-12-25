import { gridToIso, isoToGrid, tileCenter } from '../sim/iso';
import type { GridPoint, Point } from '../sim/iso';

/** ثابت‌های هندسی نمای ایزومتریک صحنهٔ مأموریت. */
export const TILE_W = 96;
export const TILE_H = 48;
export const OFFSET_X = 800;
export const OFFSET_Y = 120;

export const WALL_HEIGHT = 28;
export const CONTAINER_HEIGHT = 26;
export const DOOR_HEIGHT = 22;

export const CAMERA_ZOOM_MIN = 0.75;
export const CAMERA_ZOOM_MAX = 1.5;
export const CAMERA_ZOOM_START = 0.82;

// کمی متمایل به چپ‌تر از مرکز هندسی نقشه تا ورودی و مأمور در آغاز بازی کنار HUD سمت راست پنهان نمانند.
export const WORLD_CENTER: Point = { x: 950, y: 596 };
export const WORLD_BOUNDS = {
  minX: -80,
  maxX: 2060,
  minY: 60,
  maxY: 1140,
} as const;

/** نقطهٔ پیوستهٔ شبکه (ستون، ردیف) → مختصات جهانی ایزومتریک. */
export function gridPointToWorld(gx: number, gy: number): Point {
  const iso = gridToIso(gx, gy, TILE_W, TILE_H);
  return { x: iso.x + OFFSET_X, y: iso.y + OFFSET_Y };
}

/** مرکز خانهٔ شبکه → مختصات جهانی. */
export function cellCenterWorld(col: number, row: number): Point {
  const iso = tileCenter(col, row, TILE_W, TILE_H);
  return { x: iso.x + OFFSET_X, y: iso.y + OFFSET_Y };
}

/** مختصات جهانی → مختصات پیوستهٔ شبکه (معکوس دقیق). */
export function worldToGrid(wx: number, wy: number): GridPoint {
  return isoToGrid(wx - OFFSET_X, wy - OFFSET_Y, TILE_W, TILE_H);
}

/** دایره‌ای در دستگاه شبکه (شعاع بر حسب خانه) به چندضلعی در دستگاه جهانی. */
export function gridCircleToWorld(
  cx: number,
  cy: number,
  radius: number,
  segments = 28,
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < segments; i += 1) {
    const angle = (Math.PI * 2 * i) / segments;
    points.push(gridPointToWorld(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius));
  }
  return points;
}
