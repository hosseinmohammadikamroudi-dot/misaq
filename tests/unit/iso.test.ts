import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TILE_HEIGHT,
  DEFAULT_TILE_WIDTH,
  gridToIso,
  isoDiamond,
  isoDiamondAt,
  isoDepth,
  isoToGrid,
  pickIsoTile,
  tileCenter,
} from '../../src/sim/iso';

describe('iso: تبدیل شبکه و صفحه', () => {
  it('مبدأ (۰،۰) در مرکز صفحه است', () => {
    expect(gridToIso(0, 0)).toEqual({ x: 0, y: 0 });
  });

  it('جهت‌های اصلی را با نسبت ۲:۱ تبدیل می‌کند', () => {
    expect(gridToIso(1, 0)).toEqual({ x: 32, y: 16 });
    expect(gridToIso(0, 1)).toEqual({ x: -32, y: 16 });
    expect(gridToIso(1, 1)).toEqual({ x: 0, y: 32 });
    expect(gridToIso(2, 5)).toEqual({ x: -96, y: 112 });
  });

  it('اندازهٔ کاشی سفارشی را رعایت می‌کند', () => {
    expect(gridToIso(1, 0, 96, 48)).toEqual({ x: 48, y: 24 });
    expect(isoToGrid(48, 24, 96, 48)).toEqual({ col: 1, row: 0 });
  });

  it('isoToGrid معکوس دقیق gridToIso است (اعشاری و منفی)', () => {
    const samples: Array<[number, number]> = [
      [0, 0],
      [1, 0],
      [0, 1],
      [3, 7],
      [-2, 4],
      [1.5, 2.25],
      [-3.75, -0.5],
    ];
    for (const [col, row] of samples) {
      const screen = gridToIso(col, row);
      const back = isoToGrid(screen.x, screen.y);
      expect(back.col).toBeCloseTo(col, 10);
      expect(back.row).toBeCloseTo(row, 10);
    }
  });
});

describe('iso: خانه‌ها و انتخاب خانه', () => {
  it('tileCenter مرکز خانه را با نیم‌خانه جابه‌جایی می‌دهد', () => {
    expect(tileCenter(0, 0)).toEqual({ x: 0, y: 16 });
    expect(tileCenter(1, 0)).toEqual({ x: 32, y: 32 });
    expect(tileCenter(0, 1)).toEqual({ x: -32, y: 32 });
    expect(tileCenter(1, 1)).toEqual({ x: 0, y: 48 });
  });

  it('isoDiamondAt چهار گوشهٔ لوزی خانه را به ترتیب بالا/راست/پایین/چپ می‌دهد', () => {
    expect(isoDiamondAt(0, 0)).toEqual([
      { x: 0, y: 0 },
      { x: 32, y: 16 },
      { x: 0, y: 32 },
      { x: -32, y: 16 },
    ]);
    expect(isoDiamondAt(1, 0)).toEqual([
      { x: 32, y: 16 },
      { x: 64, y: 32 },
      { x: 32, y: 48 },
      { x: 0, y: 32 },
    ]);
  });

  it('pickIsoTile مرکز خانه‌ها را به همان خانه نگاشت می‌کند', () => {
    const samples: Array<[number, number]> = [
      [0, 0],
      [1, 0],
      [0, 1],
      [4, 2],
      [-1, 0],
      [3, -2],
    ];
    for (const [col, row] of samples) {
      const center = tileCenter(col, row);
      expect(pickIsoTile(center.x, center.y)).toEqual({ col, row });
    }
  });

  it('نقاط داخل لوزی را به خانهٔ درست می‌دهد', () => {
    expect(pickIsoTile(0, 1)).toEqual({ col: 0, row: 0 });
    expect(pickIsoTile(31, 31)).toEqual({ col: 1, row: 0 });
    expect(pickIsoTile(-1, 15)).toEqual({ col: 0, row: 0 });
    expect(pickIsoTile(1, 15)).toEqual({ col: 0, row: 0 });
  });

  it('انتخاب با اندازهٔ کاشی سفارشی هم کار می‌کند', () => {
    const center = tileCenter(2, 1, 96, 48);
    expect(pickIsoTile(center.x, center.y, 96, 48)).toEqual({ col: 2, row: 1 });
  });
});

describe('iso: عمق و لوزی آزاد', () => {
  it('عمق را بر اساس جمع ستون و ردیف می‌سازد', () => {
    expect(isoDepth(0, 0)).toBe(0);
    expect(isoDepth(2, 3)).toBe(5);
    expect(isoDepth(1, 0)).toBeLessThan(isoDepth(0, 2));
    expect(isoDepth(4, 4)).toBeGreaterThan(isoDepth(4, 3));
  });

  it('isoDiamond لوزی با مرکز دلخواه می‌سازد', () => {
    expect(isoDiamond(100, 50, DEFAULT_TILE_WIDTH, DEFAULT_TILE_HEIGHT)).toEqual([
      { x: 100, y: 50 - DEFAULT_TILE_HEIGHT / 2 },
      { x: 100 + DEFAULT_TILE_WIDTH / 2, y: 50 },
      { x: 100, y: 50 + DEFAULT_TILE_HEIGHT / 2 },
      { x: 100 - DEFAULT_TILE_WIDTH / 2, y: 50 },
    ]);
  });
});
