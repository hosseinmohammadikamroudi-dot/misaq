import type { Cell, GridState, MissionDefinition, Point, TileKind } from './types';

const CHAR_TO_TILE: Record<string, TileKind> = {
  '.': 'floor',
  '#': 'wall',
  C: 'container',
  D: 'door',
  '~': 'water',
};

export function keyOf(col: number, row: number): string {
  return `${col},${row}`;
}

export function cellKey(cell: Cell): string {
  return keyOf(cell.col, cell.row);
}

export function cellCenter(cell: Cell): Point {
  return { x: cell.col + 0.5, y: cell.row + 0.5 };
}

export function pointToCell(point: Point): Cell {
  return { col: Math.floor(point.x), row: Math.floor(point.y) };
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** ساخت شبکه از تعریف مأموریت؛ طول ردیف‌ها از قبل در missionParser بررسی شده است. */
export function parseGrid(mission: MissionDefinition): GridState {
  const tiles: TileKind[][] = [];
  for (let row = 0; row < mission.height; row += 1) {
    const line = mission.tiles[row];
    const out: TileKind[] = [];
    for (let col = 0; col < mission.width; col += 1) {
      const kind = CHAR_TO_TILE[line[col]];
      if (!kind) throw new Error(`نویسهٔ ناشناختهٔ نقشه در (${col}،${row}): «${line[col]}»`);
      out.push(kind);
    }
    tiles.push(out);
  }
  return { cols: mission.width, rows: mission.height, tiles, openDoors: [] };
}

export function inBounds(grid: GridState, col: number, row: number): boolean {
  return col >= 0 && row >= 0 && col < grid.cols && row < grid.rows;
}

export function tileAt(grid: GridState, col: number, row: number): TileKind {
  if (!inBounds(grid, col, row)) return 'water';
  return grid.tiles[row][col];
}

export function isDoorOpen(grid: GridState, col: number, row: number): boolean {
  return grid.openDoors.includes(keyOf(col, row));
}

export function openDoorAt(grid: GridState, col: number, row: number): void {
  const key = keyOf(col, row);
  if (!grid.openDoors.includes(key)) grid.openDoors.push(key);
}

export function isWalkable(grid: GridState, col: number, row: number): boolean {
  if (!inBounds(grid, col, row)) return false;
  const tile = grid.tiles[row][col];
  if (tile === 'floor') return true;
  if (tile === 'door') return isDoorOpen(grid, col, row);
  return false;
}

export function isWalkableCell(grid: GridState, cell: Cell): boolean {
  return isWalkable(grid, cell.col, cell.row);
}

/** همسایه‌های هشت‌جهتهٔ قابل‌عبور و داخل مرز. */
export function neighbors8(grid: GridState, col: number, row: number): Cell[] {
  const out: Cell[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dc === 0 && dr === 0) continue;
      if (isWalkable(grid, col + dc, row + dr)) out.push({ col: col + dc, row: row + dr });
    }
  }
  return out;
}

/** کپی شبکه با همهٔ درها باز (برای مسیریابی بازیکن دارای کارت). */
export function gridWithDoorsOpen(grid: GridState): GridState {
  const openDoors = [...grid.openDoors];
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      if (grid.tiles[row][col] === 'door' && !openDoors.includes(keyOf(col, row))) {
        openDoors.push(keyOf(col, row));
      }
    }
  }
  return { ...grid, openDoors };
}

export function blocksSightAt(grid: GridState, col: number, row: number): boolean {
  if (!inBounds(grid, col, row)) return true;
  const tile = grid.tiles[row][col];
  if (tile === 'wall' || tile === 'container') return true;
  if (tile === 'door') return !isDoorOpen(grid, col, row);
  return false;
}

export function blocksNoiseAt(grid: GridState, col: number, row: number): boolean {
  return blocksSightAt(grid, col, row);
}

export function isDarkTile(grid: GridState, col: number, row: number): boolean {
  void grid;
  void col;
  void row;
  return false;
}
