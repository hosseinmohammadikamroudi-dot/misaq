import { cellCenter } from '../../src/sim/grid';
import { stepMission } from '../../src/sim/mission';
import type { Cell, MissionCommand, MissionState } from '../../src/sim/types';

/** گذاشتن بازیکن روی مرکز یک خانه (فقط برای چیدمان تست). */
export function place(state: MissionState, col: number, row: number): void {
  state.player.pos = cellCenter({ col, row });
  state.player.path = [];
  state.player.pendingInteraction = null;
}

/** قرار دادن بازیکن روی مختصات پیوسته (برای تست مرزهای دید). */
export function placeAt(state: MissionState, x: number, y: number): void {
  state.player.pos = { x, y };
  state.player.path = [];
  state.player.pendingInteraction = null;
}

/** یک گام با فرمان‌های داده‌شده. */
export function tick(state: MissionState, commands: readonly MissionCommand[] = [], dt = 1 / 60): MissionState {
  return stepMission(state, commands, dt);
}

/** کلیک روی یک خانه (فرمان رسمی شبیه‌سازی). */
export function clickCell(state: MissionState, col: number, row: number, dt = 1 / 60): MissionState {
  return stepMission(state, [{ type: 'click', cell: { col, row } }], dt);
}

/** اجرای گام‌ها تا برقراری شرط؛ حداکثر maxSeconds. برمی‌گرداند آیا شرط برقرار شد. */
export function runUntil(
  state: MissionState,
  done: (state: MissionState) => boolean,
  maxSeconds = 30,
  dt = 1 / 60,
  onStep?: () => readonly MissionCommand[] | void,
): boolean {
  const steps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < steps; i += 1) {
    if (done(state)) return true;
    const cmds = onStep?.() ?? [];
    stepMission(state, cmds, dt);
  }
  return done(state);
}

/** متوقف کردن همهٔ گاردها در جای فعلی (با تایمر انتظار طولانی) برای تست‌های قطعی. */
export function freezeGuards(state: MissionState): void {
  for (const guard of state.guards) {
    guard.waitTimer = 99999;
    guard.path = [];
    guard.pathTarget = null;
  }
}

/** متن توست‌های ایجادشده در رویدادهای انباشته (بدون پاک‌کردن). */
export function toastTexts(state: MissionState): string[] {
  return state.events.filter((e) => e.type === 'toast').map((e) => e.message);
}

/** برداشتن رویدادهای انباشته. */
export function drain(state: MissionState) {
  return state.events.splice(0, state.events.length);
}

export function cellOf(state: MissionState): Cell {
  return { col: Math.floor(state.player.pos.x), row: Math.floor(state.player.pos.y) };
}

export function atCell(state: MissionState, col: number, row: number, eps = 0.05): boolean {
  const c = cellCenter({ col, row });
  return Math.hypot(state.player.pos.x - c.x, state.player.pos.y - c.y) <= eps;
}

/** سکوت کامل دشمنان برای تست‌های منطق مأموریت (گاردها از کار افتاده + دوربین خاموش). */
export function isolate(state: MissionState): void {
  for (const guard of state.guards) guard.down = true;
  state.camera.disabled = true;
}

/** چیدمان «وارد دفتر شده»: بازیکن در (13,4) با کارت برداشته‌شده (در تیک بعد باز می‌شود). */
export function enterOffice(state: MissionState): void {
  place(state, 13, 4);
  state.cardTaken = true;
  const card = state.interactables.find((item) => item.type === 'card');
  if (card) card.used = true;
}
