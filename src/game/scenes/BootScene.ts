import Phaser from 'phaser';
import { PALETTE } from '../../core/constants';
import type { MissionStartPayload } from '../../sim/types';
import { appEvents } from '../../core/eventBus';
import { gridToIso, isoDiamond, isoDiamondAt } from '../../sim/iso';
import type { Point } from '../../sim/iso';

const GRID_EXTENT = 10;
const RENDER_TILE_WIDTH = 96;
const RENDER_TILE_HEIGHT = 48;
const LIST_NODE_COUNT = 9;

interface Center {
  x: number;
  y: number;
}

/** صحنهٔ پس‌زمینهٔ فاز ۰: شبکهٔ ایزومتریک و نشان «میثاق» (بدون گیم‌پلی). */
export class BootScene extends Phaser.Scene {
  private backdrop?: Phaser.GameObjects.Graphics;
  private emblem?: Phaser.GameObjects.Graphics;
  private reduceMotion = false;

  constructor() {
    super('Boot');
  }

  create(): void {
    this.scale.refresh();
    this.reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.backdrop = this.add.graphics();
    this.emblem = this.add.graphics();

    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    appEvents.on('mission:start', this.handleMissionStart);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup);

    this.redraw();

    appEvents.emit('game:boot-ready', {
      width: this.scale.width,
      height: this.scale.height,
    });
  }

  update(time: number): void {
    if (!this.emblem || this.reduceMotion) return;
    this.emblem.setAlpha(0.66 + 0.34 * Math.sin(time / 1400));
  }

  private readonly cleanup = (): void => {
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.cleanup);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.cleanup);
    this.scale?.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    appEvents.off('mission:start', this.handleMissionStart);
  };

  private readonly handleMissionStart = (payload: MissionStartPayload): void => {
    if (!this.sys?.game) return;
    if (this.scene.isActive()) this.scene.start('Mission', payload);
  };

  private handleResize(): void {
    this.redraw();
  }

  private redraw(): void {
    const width = Math.max(this.scale.width, 1);
    const height = Math.max(this.scale.height, 1);
    const compact = width < 860;
    const center: Center = {
      x: width * (compact ? 0.5 : 0.3),
      y: height * (compact ? 0.24 : 0.5),
    };
    const radius = Phaser.Math.Clamp(Math.min(width, height) * 0.2, 96, 176);

    if (this.backdrop) this.drawBackdrop(this.backdrop, width, height, center, radius);
    if (this.emblem) this.drawEmblem(this.emblem, center, radius);
  }

  private drawBackdrop(
    graphics: Phaser.GameObjects.Graphics,
    width: number,
    height: number,
    center: Center,
    radius: number,
  ): void {
    graphics.clear();

    graphics.fillStyle(PALETTE.charcoal, 1);
    graphics.fillRect(0, 0, width, height);

    // هالهٔ فیروزه‌ای پشت نشان
    graphics.fillRadialGradient(center.x, center.y, 0, radius * 3.4, [
      { color: PALETTE.teal, alpha: 0.2 },
      { color: PALETTE.charcoal, alpha: 0 },
    ]);
    graphics.fillCircle(center.x, center.y, radius * 3.4);

    // هالهٔ سرخ نزدیک‌تر
    graphics.fillRadialGradient(center.x, center.y, 0, radius * 1.7, [
      { color: PALETTE.blood, alpha: 0.24 },
      { color: PALETTE.blood, alpha: 0 },
    ]);
    graphics.fillCircle(center.x, center.y, radius * 1.7);

    // خانهٔ (۰،۰) دقیقاً پشت نشان قرار می‌گیرد؛ رأس شبکه نیم‌کاشی بالاتر است.
    const origin: Point = { x: center.x, y: center.y - RENDER_TILE_HEIGHT / 2 };
    const toScreen = (col: number, row: number): Point => {
      const p = gridToIso(col, row, RENDER_TILE_WIDTH, RENDER_TILE_HEIGHT);
      return { x: origin.x + p.x, y: origin.y + p.y };
    };

    // شبکهٔ ایزومتریک
    graphics.lineStyle(1, PALETTE.teal, 0.1);
    for (let i = -GRID_EXTENT; i <= GRID_EXTENT; i += 1) {
      const first = toScreen(i, -GRID_EXTENT);
      const second = toScreen(i, GRID_EXTENT);
      graphics.lineBetween(first.x, first.y, second.x, second.y);

      const third = toScreen(-GRID_EXTENT, i);
      const fourth = toScreen(GRID_EXTENT, i);
      graphics.lineBetween(third.x, third.y, fourth.x, fourth.y);
    }

    // محورهای مرکزی
    graphics.lineStyle(1, PALETTE.amber, 0.16);
    const colA = toScreen(-GRID_EXTENT, 0);
    const colB = toScreen(GRID_EXTENT, 0);
    graphics.lineBetween(colA.x, colA.y, colB.x, colB.y);
    const rowA = toScreen(0, -GRID_EXTENT);
    const rowB = toScreen(0, GRID_EXTENT);
    graphics.lineBetween(rowA.x, rowA.y, rowB.x, rowB.y);

    const tracePolygon = (points: readonly Point[]): void => {
      graphics.beginPath();
      points.forEach((point, index) => {
        if (index === 0) graphics.moveTo(point.x, point.y);
        else graphics.lineTo(point.x, point.y);
      });
      graphics.closePath();
    };

    // خانه‌های برجسته: حلقهٔ سرخ دور نشان + خانه‌های پراکندهٔ فیروزه‌ای/کهربایی
    const tileHalfCol = 6;
    for (let col = -tileHalfCol; col <= tileHalfCol; col += 1) {
      for (let row = -tileHalfCol; row <= tileHalfCol; row += 1) {
        const ring = Math.abs(col) + Math.abs(row);
        const hash = (Math.imul(col, 73856093) ^ Math.imul(row, 19349663)) >>> 0;
        const isRing = ring === 3;
        const isTeal = !isRing && ring > 0 && hash % 13 === 0;
        const isAmber = !isRing && !isTeal && ring > 0 && hash % 31 === 0;
        if (!isRing && !isTeal && !isAmber) continue;

        const corners = isoDiamondAt(col, row, RENDER_TILE_WIDTH, RENDER_TILE_HEIGHT).map((corner) => ({
          x: corner.x + origin.x,
          y: corner.y + origin.y,
        }));

        if (isRing) {
          tracePolygon(corners);
          graphics.fillStyle(PALETTE.blood, 0.08);
          graphics.fillPath();
          tracePolygon(corners);
          graphics.lineStyle(1, PALETTE.blood, 0.34);
          graphics.strokePath();
        } else {
          tracePolygon(corners);
          graphics.fillStyle(isTeal ? PALETTE.teal : PALETTE.amber, isTeal ? 0.1 : 0.07);
          graphics.fillPath();
        }
      }
    }
  }

  private drawEmblem(graphics: Phaser.GameObjects.Graphics, center: Center, radius: number): void {
    graphics.clear();

    const halfH = radius * 0.78;
    const halfW = halfH * 2;

    const tracePolygon = (points: readonly Point[]): void => {
      graphics.beginPath();
      points.forEach((point, index) => {
        if (index === 0) graphics.moveTo(point.x, point.y);
        else graphics.lineTo(point.x, point.y);
      });
      graphics.closePath();
    };

    const strokeDiamond = (
      width: number,
      height: number,
      lineWidth: number,
      color: number,
      alpha: number,
    ): void => {
      tracePolygon(isoDiamond(center.x, center.y, width, height));
      graphics.lineStyle(lineWidth, color, alpha);
      graphics.strokePath();
    };

    // مدار ۹ گره‌ای؛ گرهٔ بالای حلقه «صدر» با رنگ سرخ و گرهٔ آخر «ذیل» با فیروزه‌ای روشن
    const ringRx = halfW * 1.5;
    const ringRy = halfH * 1.62;
    const nodes: Point[] = [];
    for (let index = 0; index < LIST_NODE_COUNT; index += 1) {
      const angle = -Math.PI / 2 + (index * Math.PI * 2) / LIST_NODE_COUNT;
      nodes.push({
        x: center.x + Math.cos(angle) * ringRx,
        y: center.y + Math.sin(angle) * ringRy,
      });
    }

    graphics.lineStyle(1, PALETTE.teal, 0.3);
    for (let index = 0; index < nodes.length; index += 1) {
      const from = nodes[index];
      const to = nodes[(index + 1) % nodes.length];
      graphics.lineBetween(from.x, from.y, to.x, to.y);
    }

    nodes.forEach((node, index) => {
      const isHead = index === 0;
      const isTail = index === nodes.length - 1;

      if (isHead) {
        graphics.fillStyle(PALETTE.blood, 0.22);
        graphics.fillCircle(node.x, node.y, 26);
      }

      tracePolygon(isoDiamond(node.x, node.y, isHead ? 30 : 18, isHead ? 15 : 9));
      graphics.fillStyle(
        isHead ? PALETTE.bloodBright : isTail ? PALETTE.tealBright : PALETTE.bone,
        isHead ? 1 : 0.58,
      );
      graphics.fillPath();
    });

    // بدنهٔ نشان
    tracePolygon(isoDiamond(center.x, center.y, halfW * 2, halfH * 2));
    graphics.fillStyle(PALETTE.charcoalSoft, 0.74);
    graphics.fillPath();

    strokeDiamond(halfW * 1.16, halfH * 1.16, 1, PALETTE.teal, 0.28);
    strokeDiamond(halfW, halfH, 2, PALETTE.tealBright, 0.9);
    strokeDiamond(halfW * 0.64, halfH * 0.64, 2, PALETTE.blood, 0.95);
    strokeDiamond(halfW * 0.24, halfH * 0.24, 1.5, PALETTE.bone, 0.9);

    // هستهٔ سرخ نشان
    tracePolygon(isoDiamond(center.x, center.y, 22, 11));
    graphics.fillStyle(PALETTE.bloodBright, 1);
    graphics.fillPath();
  }
}
