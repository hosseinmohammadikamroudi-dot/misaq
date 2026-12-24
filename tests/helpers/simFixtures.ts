import balanceRaw from '../../src/data/balance.json';
import missionRaw from '../../src/data/missions/baran-bandar.json';
import { parseBalance, parseMission } from '../../src/sim/missionParser';
import { createMissionState, stepMission } from '../../src/sim/mission';
import type { MissionCheckpoint, MissionCommand, MissionState } from '../../src/sim/types';

export const BALANCE = parseBalance(balanceRaw);
export const MISSION = parseMission(missionRaw);

export function newState(checkpoint?: MissionCheckpoint | null): MissionState {
  return createMissionState(MISSION, BALANCE, checkpoint ?? null);
}

export function step(state: MissionState, commands: readonly MissionCommand[], dt = 1 / 60): void {
  stepMission(state, commands, dt);
}

/** اجرای چند ثانیه شبیه‌سازی بدون فرمان (یا با فرمان‌های ثابت). */
export function advance(state: MissionState, seconds: number, dt = 1 / 60): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i += 1) step(state, [], dt);
}

/** پیشبرد تا رسیدن بازیکن به مقصد/پایان مسیر یا وقوع رویداد دلخواه. */
export function advanceUntil(
  state: MissionState,
  done: (state: MissionState) => boolean,
  maxSeconds = 30,
  dt = 1 / 60,
): boolean {
  const steps = Math.round(maxSeconds / dt);
  for (let i = 0; i < steps; i += 1) {
    if (done(state)) return true;
    step(state, [], dt);
  }
  return done(state);
}

/** برداشتن رویدادهای انباشته (برای بررسی در تست‌ها). */
export function drainEvents(state: MissionState) {
  return state.events.splice(0, state.events.length);
}
