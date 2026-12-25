import type Phaser from 'phaser';
import { isoDiamondAt } from '../sim/iso';
import type { GridState, MissionDefinition, Point, RectZone } from '../sim/types';
import {
  CONTAINER_HEIGHT,
  DOOR_HEIGHT,
  OFFSET_X,
  OFFSET_Y,
  TILE_H,
  TILE_W,
  WALL_HEIGHT,
  gridPointToWorld,
} from './view';

/** پالت صحنهٔ بارانی بندر (سل-شید، شبانه). */
const C = {
  deep: 0x091720,
  waterA: 0x0f2a35,
  waterB: 0x0c222c,
  waterEdge: 0x1d4a58,
  tileEdge: 0x0e131b,
  shadeA: 0x1c2431,
  shadeB: 0x18202b,
  litA: 0x2b3340,
  litB: 0x262e3a,
  dockLitA: 0x313c46,
  dockLitB: 0x2b353f,
  dockDarkA: 0x1a2734,
  dockDarkB: 0x17232f,
  teal: 0x52bdb5,
  tealDeep: 0x2e8a85,
  amber: 0xf0b45a,
  blood: 0xd6333f,
  bone: 0xece4d3,
} as const;

interface BoxPalette {
  top: number;
  left: number;
  right: number;
  seam: number;
  accent: number;
}

const WALL_PALETTE: BoxPalette = {
  top: 0x48566b,
  left: 0x2f3b4c,
  right: 0x222c3a,
  seam: 0x0d1219,
  accent: 0x7d90aa,
};

const DOOR_PALETTE: BoxPalette = {
  top: 0x87612f,
  left: 0x5e4323,
  right: 0x412e18,
  seam: 0x1b120a,
  accent: 0xf0b45a,
};

const CONTAINER_PALETTES: readonly BoxPalette[] = [
  { top: 0x36566c, left: 0x243e52, right: 0x1a2f40, seam: 0x0d1922, accent: 0x52bdb5 },
  { top: 0x5d4b35, left: 0x413425, right: 0x2e2519, seam: 0x1a130c, accent: 0xf0b45a },
  { top: 0x4d4050, left: 0x352c38, right: 0x261f29, seam: 0x140f16, accent: 0xd6333f },
];

type Corners = [Point, Point, Point, Point];

function fillPoly(
  g: Phaser.GameObjects.Graphics,
  points: readonly Point[],
  closeShape = true,
  closePath = true,
): void {
  g.fillPoints(points as unknown as Phaser.Math.Vector2[], closeShape, closePath);
}

function strokePoly(
  g: Phaser.GameObjects.Graphics,
  points: readonly Point[],
  closeShape = true,
  closePath = true,
): void {
  g.strokePoints(points as unknown as Phaser.Math.Vector2[], closeShape, closePath);
}

function inRect(rect: RectZone, x: number, y: number): boolean {
  return x >= rect.colMin && x <= rect.colMax + 1 && y >= rect.rowMin && y <= rect.rowMax + 1;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

function tileCorners(col: number, row: number, lift = 0): Corners {
  const [n, e, s, w] = isoDiamondAt(col, row, TILE_W, TILE_H);
  const shift = (p: Point): Point => ({ x: p.x + OFFSET_X, y: p.y + OFFSET_Y - lift });
  return [shift(n), shift(e), shift(s), shift(w)];
}

function floorPair(
  mission: MissionDefinition,
  col: number,
  row: number,
  dockDark: boolean,
): [number, number] {
  const x = col + 0.5;
  const y = row + 0.5;
  if (inRect(mission.lightZones.dockRect, x, y)) {
    return dockDark ? [C.dockDarkA, C.dockDarkB] : [C.dockLitA, C.dockLitB];
  }
  if (mission.lightZones.darkRects.some((rect) => inRect(rect, x, y))) {
    return [C.shadeA, C.shadeB];
  }
  return [C.litA, C.litB];
}

function drawBox(
  g: Phaser.GameObjects.Graphics,
  base: Corners,
  height: number,
  palette: BoxPalette,
  ribs: boolean,
): void {
  const [n, e, s, w] = base;
  const nTop = { x: n.x, y: n.y - height };
  const eTop = { x: e.x, y: e.y - height };
  const sTop = { x: s.x, y: s.y - height };
  const wTop = { x: w.x, y: w.y - height };

  // وجه‌های جانبی: چپ (W→S) و راست (S→E)
  g.fillStyle(palette.left, 1);
  fillPoly(g, [wTop, sTop, s, w], true, true);
  g.fillStyle(palette.right, 1);
  fillPoly(g, [sTop, eTop, e, s], true, true);

  // سایهٔ تماس در پای دیواره‌ها
  g.lineStyle(3, 0x05080c, 0.35);
  g.lineBetween(w.x, w.y + 1, s.x, s.y + 1);
  g.lineBetween(s.x, s.y + 1, e.x, e.y + 1);

  // وجه بالا
  g.fillStyle(palette.top, 1);
  fillPoly(g, [nTop, eTop, sTop, wTop], true, true);

  if (ribs) {
    g.lineStyle(1, palette.seam, 0.55);
    for (const t of [0.25, 0.5, 0.75]) {
      const top = lerpPoint(wTop, sTop, t);
      const bottom = lerpPoint(w, s, t);
      g.lineBetween(top.x, top.y, bottom.x, bottom.y);
      const top2 = lerpPoint(sTop, eTop, t);
      const bottom2 = lerpPoint(s, e, t);
      g.lineBetween(top2.x, top2.y, bottom2.x, bottom2.y);
    }
    // نوار رنگی کنارهٔ کانتینر
    g.lineStyle(2, palette.accent, 0.5);
    const stripeA = lerpPoint(sTop, eTop, 0.12);
    const stripeB = lerpPoint(s, e, 0.12);
    g.lineBetween(stripeA.x, stripeA.y + 6, stripeB.x, stripeB.y - 6);
  }

  // لبه‌ها
  g.lineStyle(1, palette.seam, 0.85);
  strokePoly(g, [nTop, eTop, sTop, wTop], true, true);
  strokePoly(g, [wTop, sTop, s, w], true, true);
  strokePoly(g, [sTop, eTop, e, s], true, true);
  g.lineStyle(1.5, palette.accent, 0.42);
  g.lineBetween(wTop.x, wTop.y, nTop.x, nTop.y);
  g.lineBetween(nTop.x, nTop.y, eTop.x, eTop.y);
}

/**
 * رسم لایهٔ ثابت نقشه: آب، کف با روشنایی نواحی، محدودهٔ استخراج، دیوارها،
 * کانتینرها و درهای کارتی. با تغییر وضعیت چراغ اسکله یا بازشدن در بازکشیده می‌شود.
 */
export function drawStaticMap(
  g: Phaser.GameObjects.Graphics,
  grid: GridState,
  mission: MissionDefinition,
  dockDark: boolean,
): void {
  g.clear();

  // پس‌زمینهٔ آب‌های آزاد (فراتر از شبکه برای اطمینان از پوشش دوربین)
  g.fillStyle(C.deep, 1);
  g.fillRect(-1600, -1100, 5200, 3300);

  // کف و آب خانه‌ها
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      const tile = grid.tiles[row][col];
      const corners = tileCorners(col, row);
      const even = (col + row) % 2 === 0;

      if (tile === 'water') {
        g.fillStyle(even ? C.waterA : C.waterB, 0.94);
        fillPoly(g, corners, true, true);
        g.lineStyle(1, C.waterEdge, 0.28);
        strokePoly(g, corners, true, true);
        // موج‌های کوتاه پراکنده روی آب
        if ((col * 5 + row * 7) % 6 === 0) {
          const c = corners[2];
          const waveColor = (col + row) % 3 === 0 ? C.tealDeep : C.waterEdge;
          g.lineStyle(1.5, waveColor, 0.35);
          g.lineBetween(c.x - 16, c.y - 9, c.x + 2, c.y - 2);
          g.lineBetween(c.x + 4, c.y - 1, c.x + 12, c.y + 2);
        }
        continue;
      }

      const [a, b] = floorPair(mission, col, row, dockDark);
      g.fillStyle(even ? a : b, 1);
      fillPoly(g, corners, true, true);
      g.lineStyle(1, C.tileEdge, 0.42);
      strokePoly(g, corners, true, true);

      // درزهای کاشی کف (جزئیات کم‌رنگ)
      if ((col + row) % 4 === 0) {
        const c = corners[2];
        g.lineStyle(1, C.bone, 0.05);
        g.lineBetween(c.x - 22, c.y - 18, c.x - 8, c.y - 24);
      }
    }
  }

  // محدودهٔ استخراج (حصار ساحلی)
  const zone = mission.extractionZone;
  const zonePoly = [
    gridPointToWorld(zone.colMin, zone.rowMin),
    gridPointToWorld(zone.colMax + 1, zone.rowMin),
    gridPointToWorld(zone.colMax + 1, zone.rowMax + 1),
    gridPointToWorld(zone.colMin, zone.rowMax + 1),
  ];
  g.fillStyle(C.teal, 0.07);
  fillPoly(g, zonePoly, true, true);
  g.lineStyle(2, C.teal, 0.44);
  strokePoly(g, zonePoly, true, true);

  // پرتوهای نور اسکله (پیش/پس از فیوز)
  const dock = mission.lightZones.dockRect;
  for (let col = dock.colMin; col <= dock.colMax; col += 3) {
    for (let row = dock.rowMin; row <= dock.rowMax; row += 2) {
      if (grid.tiles[row]?.[col] === 'water') continue;
      const p = gridPointToWorld(col + 0.5, row + 0.5);
      g.fillStyle(dockDark ? 0x0a1118 : C.amber, dockDark ? 0.08 : 0.07);
      g.fillEllipse(p.x, p.y, 150, 76);
      g.fillStyle(dockDark ? 0x0a1118 : C.amber, dockDark ? 0.07 : 0.1);
      g.fillEllipse(p.x, p.y, 62, 32);
    }
  }

  // اجسام بلند به ترتیب عمق (دیوار، کانتینر، درِ بسته/باز)
  const openDoors = new Set(grid.openDoors);
  for (let depth = 0; depth <= grid.cols + grid.rows - 2; depth += 1) {
    const colMin = Math.max(0, depth - (grid.rows - 1));
    const colMax = Math.min(grid.cols - 1, depth);
    for (let col = colMin; col <= colMax; col += 1) {
      const row = depth - col;
      const tile = grid.tiles[row][col];
      if (tile === 'wall') {
        drawBox(g, tileCorners(col, row), WALL_HEIGHT, WALL_PALETTE, false);
      } else if (tile === 'container') {
        const palette = CONTAINER_PALETTES[(col * 7 + row * 13) % CONTAINER_PALETTES.length];
        drawBox(g, tileCorners(col, row), CONTAINER_HEIGHT, palette, true);
      } else if (tile === 'door') {
        if (openDoors.has(`${col},${row}`)) {
          const corners = tileCorners(col, row);
          g.fillStyle(C.teal, 0.14);
          fillPoly(g, corners, true, true);
          g.lineStyle(1.5, C.teal, 0.65);
          strokePoly(g, corners, true, true);
          g.fillStyle(C.teal, 0.55);
          const mid1 = lerpPoint(corners[3], corners[0], 0.5);
          const mid2 = lerpPoint(corners[2], corners[1], 0.5);
          g.fillCircle(mid1.x, mid1.y, 3);
          g.fillCircle(mid2.x, mid2.y, 3);
        } else {
          const corners = tileCorners(col, row);
          drawBox(g, corners, DOOR_HEIGHT, DOOR_PALETTE, false);
          // قفل/دستگیرهٔ کارتی روی وجه روبه‌رو
          const midLeft = lerpPoint(
            { x: corners[3].x, y: corners[3].y - DOOR_HEIGHT },
            { x: corners[2].x, y: corners[2].y - DOOR_HEIGHT },
            0.55,
          );
          g.fillStyle(C.amber, 0.95);
          g.fillCircle(midLeft.x, midLeft.y + 11, 3.2);
        }
      }
    }
  }

  // نشانگرهای گوشهٔ محدودهٔ استخراج برای خوانایی بیشتر
  g.lineStyle(3, C.teal, 0.8);
  const mark = 14;
  g.lineBetween(zonePoly[0].x, zonePoly[0].y, zonePoly[0].x + mark, zonePoly[0].y + mark / 2);
  g.lineBetween(zonePoly[0].x, zonePoly[0].y, zonePoly[0].x - mark, zonePoly[0].y + mark / 2);
  const last = zonePoly[2];
  g.lineBetween(last.x, last.y, last.x + mark, last.y - mark / 2);
  g.lineBetween(last.x, last.y, last.x - mark, last.y - mark / 2);
}
