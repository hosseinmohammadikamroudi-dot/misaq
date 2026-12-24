/**
 * ریاضیات مختصات ایزومتریک ۲:۱ (شبکه ↔ صفحه).
 *
 * قرارداد:
 * - `gridToIso(col, row)` مختصات پیوستهٔ شبکه را به صفحه می‌برد؛ اعداد صحیح رأس‌های شبکه‌اند.
 *   x به راست و y به پایین است و مبدأ (۰،۰) در مرکز نشان/صفحه قرار می‌گیرد.
 * - خانهٔ (col,row) ناحیهٔ `[col, col+1) × [row, row+1)` است؛ لوزی آن با `isoDiamondAt`
 *   و مرکز بصری‌اش با `tileCenter` به‌دست می‌آید.
 * - `pickIsoTile` خانهٔ زیر یک نقطهٔ صفحه را برمی‌گرداند (کف‌گیری `isoToGrid`).
 * - `isoDepth(col,row) = col + row`؛ مقدار بزرگ‌تر دیرتر رسم می‌شود (جلوتر دیده می‌شود).
 * - `isoDiamond(cx, cy, ...)` صرفاً یک لوزی با مرکز دلخواه می‌سازد (نشان‌ها، هایلایت‌ها و افکت‌ها).
 */

export interface Point {
  x: number;
  y: number;
}

export interface GridPoint {
  col: number;
  row: number;
}

export const DEFAULT_TILE_WIDTH = 64;
export const DEFAULT_TILE_HEIGHT = 32;

/** مختصات پیوستهٔ شبکه → مختصات صفحه (نسبت به مبدأ ایزومتریک). */
export function gridToIso(
  col: number,
  row: number,
  tileWidth: number = DEFAULT_TILE_WIDTH,
  tileHeight: number = DEFAULT_TILE_HEIGHT,
): Point {
  return {
    x: (col - row) * (tileWidth / 2),
    y: (col + row) * (tileHeight / 2),
  };
}

/** مختصات صفحه → مختصات پیوستهٔ شبکه (معکوس دقیق `gridToIso`). */
export function isoToGrid(
  x: number,
  y: number,
  tileWidth: number = DEFAULT_TILE_WIDTH,
  tileHeight: number = DEFAULT_TILE_HEIGHT,
): GridPoint {
  const halfW = tileWidth / 2;
  const halfH = tileHeight / 2;
  return {
    col: (x / halfW + y / halfH) / 2,
    row: (y / halfH - x / halfW) / 2,
  };
}

/** خانهٔ شبکه‌ای که نقطهٔ صفحه درون آن است. */
export function pickIsoTile(
  x: number,
  y: number,
  tileWidth: number = DEFAULT_TILE_WIDTH,
  tileHeight: number = DEFAULT_TILE_HEIGHT,
): GridPoint {
  const { col, row } = isoToGrid(x, y, tileWidth, tileHeight);
  return { col: Math.floor(col), row: Math.floor(row) };
}

/** مرکز بصری خانهٔ (col,row). */
export function tileCenter(
  col: number,
  row: number,
  tileWidth: number = DEFAULT_TILE_WIDTH,
  tileHeight: number = DEFAULT_TILE_HEIGHT,
): Point {
  return gridToIso(col + 0.5, row + 0.5, tileWidth, tileHeight);
}

/** چهار گوشهٔ لوزی خانهٔ (col,row) به ترتیب: بالا، راست، پایین، چپ. */
export function isoDiamondAt(
  col: number,
  row: number,
  tileWidth: number = DEFAULT_TILE_WIDTH,
  tileHeight: number = DEFAULT_TILE_HEIGHT,
): [Point, Point, Point, Point] {
  return [
    gridToIso(col, row, tileWidth, tileHeight),
    gridToIso(col + 1, row, tileWidth, tileHeight),
    gridToIso(col + 1, row + 1, tileWidth, tileHeight),
    gridToIso(col, row + 1, tileWidth, tileHeight),
  ];
}

/** کلید مرتب‌سازی عمق: جمع ستون و ردیف. */
export function isoDepth(col: number, row: number): number {
  return col + row;
}

/** چهار گوشهٔ یک لوزی با مرکز دلخواه، به ترتیب: بالا، راست، پایین، چپ. */
export function isoDiamond(
  centerX: number,
  centerY: number,
  tileWidth: number = DEFAULT_TILE_WIDTH,
  tileHeight: number = DEFAULT_TILE_HEIGHT,
): [Point, Point, Point, Point] {
  const halfW = tileWidth / 2;
  const halfH = tileHeight / 2;
  return [
    { x: centerX, y: centerY - halfH },
    { x: centerX + halfW, y: centerY },
    { x: centerX, y: centerY + halfH },
    { x: centerX - halfW, y: centerY },
  ];
}
