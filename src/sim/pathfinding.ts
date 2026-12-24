import { cellKey, inBounds, isWalkable, pointToCell } from './grid';
import type { Cell, GridState, Point } from './types';

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
];

function heuristic(a: Cell, b: Cell): number {
  const dx = Math.abs(a.col - b.col);
  const dy = Math.abs(a.row - b.row);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

/**
 * A* هشت‌جهته با ممنوعیت برش گوشه.
 * مسیر برگشتی شامل خانهٔ شروع نیست و خانهٔ مقصد را دارد؛ ناممکن → آرایهٔ خالی.
 */
export function findPath(grid: GridState, start: Cell, goal: Cell): Cell[] {
  if (!inBounds(grid, start.col, start.row) || !inBounds(grid, goal.col, goal.row)) return [];
  if (!isWalkable(grid, start.col, start.row) || !isWalkable(grid, goal.col, goal.row)) return [];
  if (start.col === goal.col && start.row === goal.row) return [];

  const startKey = cellKey(start);
  const goalKey = cellKey(goal);
  const open = new Map<string, { cell: Cell; g: number; f: number }>();
  const cameFrom = new Map<string, string>();
  const cells = new Map<string, Cell>();
  const gScore = new Map<string, number>();

  const startNode = { cell: start, g: 0, f: heuristic(start, goal) };
  open.set(startKey, startNode);
  gScore.set(startKey, 0);
  cells.set(startKey, start);

  while (open.size > 0) {
    // انتخاب قطعی: کمترین f، سپس کمترین h، سپس کوچک‌ترین کلید.
    let currentKey = '';
    let current: { cell: Cell; g: number; f: number } | null = null;
    for (const [key, node] of open) {
      if (
        !current ||
        node.f < current.f - 1e-9 ||
        (Math.abs(node.f - current.f) <= 1e-9 &&
          heuristic(node.cell, goal) < heuristic(current.cell, goal) - 1e-9) ||
        (Math.abs(node.f - current.f) <= 1e-9 &&
          heuristic(node.cell, goal) === heuristic(current.cell, goal) &&
          key < currentKey)
      ) {
        current = node;
        currentKey = key;
      }
    }
    if (!current) break;
    open.delete(currentKey);

    if (currentKey === goalKey) {
      const path: Cell[] = [];
      let walkKey = goalKey;
      while (walkKey !== startKey) {
        const cell = cells.get(walkKey);
        if (!cell) break;
        path.push(cell);
        const prev = cameFrom.get(walkKey);
        if (!prev) break;
        walkKey = prev;
      }
      return path.reverse();
    }

    const { col, row } = current.cell;
    for (const [dc, dr] of DIRECTIONS) {
      const nextCol = col + dc;
      const nextRow = row + dr;
      if (!isWalkable(grid, nextCol, nextRow)) continue;
      const diagonal = dc !== 0 && dr !== 0;
      // ممنوعیت برش گوشه: هر دو خانهٔ مجاور محورها باید قابل‌عبور باشند.
      if (diagonal && (!isWalkable(grid, col + dc, row) || !isWalkable(grid, col, row + dr))) continue;

      const nextKey = `${nextCol},${nextRow}`;
      const stepCost = diagonal ? Math.SQRT2 : 1;
      const tentative = current.g + stepCost;
      const known = gScore.get(nextKey);
      if (known !== undefined && tentative >= known - 1e-9) continue;

      const nextCell: Cell = { col: nextCol, row: nextRow };
      gScore.set(nextKey, tentative);
      cameFrom.set(nextKey, currentKey);
      cells.set(nextKey, nextCell);
      open.set(nextKey, { cell: nextCell, g: tentative, f: tentative + heuristic(nextCell, goal) });
    }
  }
  return [];
}

export interface PathProgress {
  pos: Point;
  path: Cell[];
  facing: number;
  moved: boolean;
}

/** حرکت پیوسته روی مسیر خانه‌ها با سرعت داده‌شده (خانه بر ثانیه). */
export function advanceAlongPath(
  pos: Point,
  path: readonly Cell[],
  facing: number,
  speed: number,
  dt: number,
): PathProgress {
  const remaining = [...path];
  let x = pos.x;
  let y = pos.y;
  let budget = speed * dt;
  let nextFacing = facing;
  let moved = false;

  while (remaining.length > 0 && budget > 1e-9) {
    const target = remaining[0];
    const tx = target.col + 0.5;
    const ty = target.row + 0.5;
    const dx = tx - x;
    const dy = ty - y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 1e-6) {
      remaining.shift();
      continue;
    }
    nextFacing = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (dist <= budget) {
      x = tx;
      y = ty;
      budget -= dist;
      moved = true;
      remaining.shift();
    } else {
      const ratio = budget / dist;
      x += dx * ratio;
      y += dy * ratio;
      budget = 0;
      moved = true;
    }
  }

  return { pos: { x, y }, path: remaining, facing: nextFacing, moved };
}

/** بهترین خانهٔ مجاور قابل‌عبور برای مقصد تعامل (در صورت اشغال‌بودن خود خانه). */
export function nearestWalkableCell(grid: GridState, target: Cell, from?: Point): Cell | null {
  if (isWalkable(grid, target.col, target.row)) return target;
  let best: Cell | null = null;
  let bestDist = Infinity;
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dc === 0 && dr === 0) continue;
      const col = target.col + dc;
      const row = target.row + dr;
      if (!isWalkable(grid, col, row)) continue;
      const d = from ? Math.hypot(col + 0.5 - from.x, row + 0.5 - from.y) : Math.hypot(dc, dr);
      if (d < bestDist) {
        bestDist = d;
        best = { col, row };
      }
    }
  }
  return best;
}

export function cellFromPoint(point: Point): Cell {
  return pointToCell(point);
}
