import { describe, expect, it } from 'vitest';
import { SAVE_KEY, SAVE_VERSION, createSave, loadSave, writeSave } from '../../src/save/saveManager';
import type { StorageLike } from '../../src/save/saveManager';
import { ensureCallsign, substituteOperative } from '../../src/core/roster';
import { computeReward, applyReward } from '../../src/sim/economy';
import { cellCenter } from '../../src/sim/grid';
import { currentVisibility, evaluateRating, stepMission } from '../../src/sim/mission';
import type { GuardRuntime, MissionCheckpoint, MissionState } from '../../src/sim/types';
import { BALANCE, MISSION, newState } from '../helpers/simFixtures';
import {
  atCell,
  clickCell,
  drain,
  enterOffice,
  isolate,
  place,
  runUntil,
  tick,
} from '../helpers/simActions';

class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function guardOf(state: MissionState, id: string): GuardRuntime {
  const guard = state.guards.find((g) => g.id === id);
  if (!guard) throw new Error(`گارد ${id} پیدا نشد`);
  return guard;
}

/** راه رفتن تا مرکز یک خانه (کلیک واقعی + انتظار تا رسیدن). */
function walkTo(state: MissionState, col: number, row: number, maxSeconds = 15): boolean {
  clickCell(state, col, row);
  return runUntil(state, (s) => atCell(s, col, row), maxSeconds);
}

/** انتظار برای پنجرهٔ امن ورود به انبار: گارد انبار در حال دور شدن شرق روی ردیف ۶ است. */
function waitForWarehouseAway(state: MissionState, maxSeconds = 20): boolean {
  return runUntil(
    state,
    (s) => {
      const g = guardOf(s, 'guard-warehouse');
      return g.pos.x > 12.3 && g.pos.y > 6.3 && g.pos.y < 6.7;
    },
    maxSeconds,
  );
}

describe('یکپارچگی مأموریت «باران بندر» روی JSON واقعی', () => {
  it('مسیر غربی/شمالی (بی‌صدا): کارت، دفتر کل (چک‌پوینت)، اجرای حکم، خروج به‌موقع و استخراج', () => {
    const state = newState();

    expect(walkTo(state, 5, 5, 10)).toBe(true);
    expect(state.status).toBe('running');
    expect(waitForWarehouseAway(state)).toBe(true);

    // ورود از درِ غربی (۷،۵) به انبار؛ کارت دفتر خودکار برداشته می‌شود.
    clickCell(state, 10, 4);
    expect(runUntil(state, (s) => atCell(s, 10, 4), 6)).toBe(true);
    expect(state.cardTaken).toBe(true);
    expect(state.interactables.find((i) => i.id === 'card')?.used).toBe(true);

    // ادامه به دفتر سرپرست؛ درِ کارتی خودکار باز می‌شود.
    clickCell(state, 13, 4);
    expect(runUntil(state, (s) => atCell(s, 13, 4), 6)).toBe(true);
    expect(state.grid.openDoors).toContain('12,4');
    expect(state.status).toBe('running');

    // برداشتن دفتر کل: اقدام ۲ ثانیه‌ای و ثبت چک‌پوینت بدون اجرای حکم.
    clickCell(state, 13, 3);
    expect(state.player.action?.type).toBe('evidence');
    expect(runUntil(state, (s) => s.evidenceTaken, 4)).toBe(true);
    expect(state.checkpoint).toEqual({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: false });
    expect(state.targetDone).toBe(false);

    // اجرای حکم: نزدیک‌شدن خودکار به پشت هدف و ۲٫۵ ثانیه اجرا.
    clickCell(state, 14, 3);
    expect(state.player.pendingInteraction).toBe('target');
    expect(runUntil(state, (s) => s.player.action?.type === 'execute', 3)).toBe(true);
    expect(state.targetDone).toBe(false);
    expect(runUntil(state, (s) => s.targetDone, 5)).toBe(true);
    expect(state.target.active).toBe(false);
    expect(state.target.executed).toBe(true);
    expect(state.checkpoint).toEqual({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: true });
    expect(state.status).toBe('running');

    // خروج از انبار در پنجرهٔ بعدی دور شدن گارد و بازگشت به حصار ساحلی.
    expect(waitForWarehouseAway(state)).toBe(true);
    expect(walkTo(state, 5, 5, 12)).toBe(true);
    expect(state.status).toBe('running');

    clickCell(state, 1, 13);
    expect(runUntil(state, (s) => s.player.action?.type === 'extract', 8)).toBe(true);
    expect(state.player.action?.duration).toBeCloseTo(BALANCE.player.extractTime, 5);
    expect(runUntil(state, (s) => s.status !== 'running', 4)).toBe(true);
    expect(state.status).toBe('won');

    const events = drain(state);
    const won = events.find((e) => e.type === 'won');
    expect(won).toBeDefined();
    if (won && won.type === 'won') {
      expect(won.rating).toBe('silent');
      expect(won.evidenceTaken).toBe(true);
      expect(won.stats).toEqual({ alarms: 0, fullDetections: 0, bodyFound: false, cameraTriggered: false });
    }
    expect(state.stats).toEqual({ alarms: 0, fullDetections: 0, bodyFound: false, cameraTriggered: false });
    expect(evaluateRating(state.stats)).toBe('silent');

    const checkpoints = events.filter((e) => e.type === 'checkpoint').map((e) => e.checkpoint);
    expect(checkpoints).toEqual([
      { missionId: 'baran-bandar', evidenceTaken: true, targetDone: false },
      { missionId: 'baran-bandar', evidenceTaken: true, targetDone: true },
    ]);
    expect(events.some((e) => e.type === 'alarm')).toBe(false);
  });

  it('مسیر حصار ساحلی (تاریک): خاموش‌کردن چراغ‌های اسکله، چک‌پوینت مدرک، حکم و استخراج', () => {
    const state = newState();

    // رفتن به لبهٔ تاریک اسکله (۱۴،۹).
    expect(walkTo(state, 14, 9, 14)).toBe(true);
    expect(state.time).toBeLessThan(10);
    expect(currentVisibility(state)).toBeCloseTo(BALANCE.light.shade, 5);
    tick(state, [{ type: 'setCrouch', crouched: true }]);
    expect(currentVisibility(state)).toBeCloseTo(BALANCE.light.shade * BALANCE.player.crouchVisibility, 5);
    tick(state, [{ type: 'setCrouch', crouched: false }]);

    // صبر تا رسیدن گارد اسکله به (۲۱،۱۱) و شروع توقف ۲ ثانیه‌ای‌اش.
    expect(
      runUntil(
        state,
        (s) => {
          const g = guardOf(s, 'guard-dock');
          return Math.hypot(g.pos.x - 21.5, g.pos.y - 11.5) < 0.06 && g.waitTimer > 1.6;
        },
        16,
      ),
    ).toBe(true);

    // خزیده تا فیوز چراغ‌های اسکله (۲۰،۹) و کشیدن اهرم.
    tick(state, [{ type: 'setCrouch', crouched: true }]);
    clickCell(state, 20, 9);
    expect(state.player.pendingInteraction).toBe('interactable:fusebox-lights');
    expect(runUntil(state, (s) => s.dockDark, 10)).toBe(true);
    expect(state.player.action).toBeNull();
    const fuseEvents = drain(state);
    expect(fuseEvents.some((e) => e.type === 'fusebox' && e.which === 'lights')).toBe(true);
    expect(fuseEvents.some((e) => e.type === 'action-complete' && e.actionType === 'fusebox-lights')).toBe(true);
    expect(fuseEvents.some((e) => e.type === 'alarm')).toBe(false);
    expect(state.status).toBe('running');
    // اکنون در ناحیهٔ اسکلهٔ تاریک‌شده هستیم: ۰٫۷۵ (و خزیده ۰٫۶).
    expect(currentVisibility(state)).toBeCloseTo(BALANCE.light.dockDark * BALANCE.player.crouchVisibility, 5);

    // عقب‌نشینی به لبهٔ تاریک و ایستادن.
    tick(state, [{ type: 'setCrouch', crouched: false }]);
    expect(walkTo(state, 14, 9, 10)).toBe(true);
    expect(currentVisibility(state)).toBeCloseTo(BALANCE.light.shade, 5);
    runUntil(state, () => false, 3);
    expect(state.status).toBe('running');
    expect(state.guards.every((g) => g.mode !== 'CHASE')).toBe(true);

    // بازگشت از مسیر غربی به حصار و صبر تا پنجرهٔ انبار.
    expect(walkTo(state, 5, 5, 14)).toBe(true);
    expect(waitForWarehouseAway(state)).toBe(true);

    // ورود از در غربی → کارت → دفتر → دفتر کل.
    clickCell(state, 10, 4);
    expect(runUntil(state, (s) => atCell(s, 10, 4), 6)).toBe(true);
    expect(state.cardTaken).toBe(true);
    clickCell(state, 13, 4);
    expect(runUntil(state, (s) => atCell(s, 13, 4), 6)).toBe(true);
    expect(state.grid.openDoors).toContain('12,4');
    clickCell(state, 13, 3);
    expect(runUntil(state, (s) => s.evidenceTaken, 4)).toBe(true);
    expect(state.checkpoint).toEqual({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: false });

    // اجرای حکم.
    clickCell(state, 14, 3);
    expect(runUntil(state, (s) => s.player.action?.type === 'execute', 3)).toBe(true);
    expect(runUntil(state, (s) => s.targetDone, 5)).toBe(true);
    expect(state.checkpoint).toEqual({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: true });

    // خروج در پنجرهٔ بعدی گارد، بازگشت به غرب و استخراج.
    expect(waitForWarehouseAway(state)).toBe(true);
    expect(walkTo(state, 5, 5, 12)).toBe(true);
    clickCell(state, 1, 13);
    expect(runUntil(state, (s) => s.player.action?.type === 'extract', 8)).toBe(true);
    expect(runUntil(state, (s) => s.status !== 'running', 4)).toBe(true);
    expect(state.status).toBe('won');
    expect(state.dockDark).toBe(true);

    const events = drain(state);
    const won = events.find((e) => e.type === 'won');
    expect(won).toBeDefined();
    if (won && won.type === 'won') {
      expect(won.rating).toBe('silent');
      expect(won.evidenceTaken).toBe(true);
      expect(won.stats).toEqual({ alarms: 0, fullDetections: 0, bodyFound: false, cameraTriggered: false });
    }
    expect(evaluateRating(state.stats)).toBe('silent');
    const checkpoints = events.filter((e) => e.type === 'checkpoint').map((e) => e.checkpoint);
    expect(checkpoints).toEqual([
      { missionId: 'baran-bandar', evidenceTaken: true, targetDone: false },
      { missionId: 'baran-bandar', evidenceTaken: true, targetDone: true },
    ]);
    expect(events.some((e) => e.type === 'alarm')).toBe(false);
  });

  it('آلارم سراسری: شناسایی کامل → SEARCH همهٔ گاردها تا ۱۵ ثانیه → PATROL؛ ارزیابی bloody', () => {
    const state = newState();
    place(state, 18, 3); // جلوی گارد گیت (۲۰٫۵،۳٫۵) با دید مستقیم

    expect(runUntil(state, (s) => s.stats.fullDetections === 1, 3)).toBe(true);
    expect(state.status).toBe('running');
    expect(state.stats).toMatchObject({ alarms: 1, fullDetections: 1, cameraTriggered: false, bodyFound: false });
    expect(state.alarmCount).toBe(1);
    const alarmTime = state.time;
    expect(state.alarmUntil).toBeCloseTo(alarmTime + BALANCE.guard.alarmDuration, 5);

    const gate = guardOf(state, 'guard-gate');
    const warehouse = guardOf(state, 'guard-warehouse');
    const dock = guardOf(state, 'guard-dock');
    expect(gate.mode).toBe('CHASE');
    expect(warehouse.mode).toBe('SEARCH');
    expect(dock.mode).toBe('SEARCH');
    expect(warehouse.searchBound).toBe(true);
    expect(dock.searchBound).toBe(true);
    expect(warehouse.searchUntil).toBeLessThanOrEqual(state.alarmUntil + 1e-6);
    expect(dock.searchUntil).toBeLessThanOrEqual(state.alarmUntil + 1e-6);
    expect(drain(state).some((e) => e.type === 'alarm' && e.source === 'guard' && e.count === 1)).toBe(true);

    // فرار به راهروی تاریک غربی (پشت دیوارها): گارد تعقیب‌کننده پس از ۳ ثانیه گم‌کردن به SEARCH می‌رود.
    place(state, 5, 5);
    expect(runUntil(state, (s) => guardOf(s, 'guard-gate').mode === 'SEARCH', 4)).toBe(true);
    expect(guardOf(state, 'guard-gate').searchBound).toBe(true);
    expect(state.status).toBe('running');
    expect(state.time).toBeGreaterThanOrEqual(alarmTime + BALANCE.guard.loseTime - 0.05);

    // تا پیش از پایان آلارم، گاردها همچنان در جست‌وجو می‌مانند (تمدید پنجرهٔ SEARCH تا alarmUntil).
    expect(runUntil(state, (s) => s.time >= alarmTime + BALANCE.guard.alarmDuration - 0.4, 14)).toBe(true);
    expect(state.status).toBe('running');
    expect(state.guards.every((g) => g.mode === 'SEARCH')).toBe(true);

    // در پایان آلارم (۱۵ ثانیه پس از شناسایی) همه به گشت بازمی‌گردند.
    expect(runUntil(state, (s) => s.guards.every((g) => g.mode === 'PATROL'), 2)).toBe(true);
    expect(state.time).toBeGreaterThanOrEqual(alarmTime + BALANCE.guard.alarmDuration - 0.05);
    expect(state.time).toBeLessThan(alarmTime + BALANCE.guard.alarmDuration + 0.2);
    expect(state.status).toBe('running');

    // آلارم اضافه‌ای ثبت نشده و ارزیابی bloody است.
    expect(state.stats.alarms).toBe(1);
    expect(state.stats.fullDetections).toBe(1);
    expect(state.stats.cameraTriggered).toBe(false);
    expect(state.alarmCount).toBe(1);
    expect(evaluateRating(state.stats)).toBe('bloody');
  });

  it('مرگ و جانشینی: دستگیری در CHASE → ثبت در یادبود، نام جدید، ریست تجهیزات، ادامه از چک‌پوینت و پاداش درست', () => {
    // بخش الف: دستگیری ساده پیش از هر چک‌پوینتی.
    const first = newState();
    place(first, 19, 3); // فاصلهٔ ۱ خانه از گارد گیت روبه‌روی بازیکن
    expect(runUntil(first, (s) => s.status === 'captured', 3)).toBe(true);
    expect(first.stats.fullDetections).toBe(1);
    expect(first.stats.alarms).toBe(1);
    const firstCapture = drain(first).find((e) => e.type === 'captured');
    expect(firstCapture).toEqual({ type: 'captured', evidenceTaken: false, targetDone: false });

    // پس از مرگ، ورودی‌ها نادیده گرفته می‌شوند و وضعیت تغییر نمی‌کند.
    const frozenAt = first.time;
    const frozenPos = { ...first.player.pos };
    stepMission(first, [{ type: 'click', cell: { col: 1, row: 13 } }], 1 / 60);
    stepMission(first, [{ type: 'togglePause' }], 1 / 60);
    expect(first.status).toBe('captured');
    expect(first.time).toBe(frozenAt);
    expect(first.player.pos).toEqual(frozenPos);
    expect(first.player.path).toEqual([]);

    // بخش ب: پروفایل و جانشینی.
    const save = createSave(new Date('2026-12-25T08:00:00.000Z'));
    const profile = save.profile;
    expect(ensureCallsign(profile)).toBe('کاوه');
    expect(profile.callsign).toBe('کاوه');

    // سشن اول از چک‌پوینت کامل (مدرک + حکم) شروع می‌شود، یک طعمه مصرف می‌کند و سپس دستگیر می‌شود.
    const checkpoint: MissionCheckpoint = { missionId: 'baran-bandar', evidenceTaken: true, targetDone: true };
    const doomed = newState(checkpoint);
    expect(doomed.evidenceTaken).toBe(true);
    expect(doomed.targetDone).toBe(true);
    expect(doomed.target.active).toBe(false);
    expect(doomed.cardTaken).toBe(true);

    tick(doomed, [{ type: 'selectNoisemaker' }]);
    expect(doomed.noisemakerSelected).toBe(true);
    stepMission(doomed, [{ type: 'noisemakerClick', pos: { x: 2.5, y: 14.5 } }], 1 / 60);
    expect(doomed.player.noisemakers).toBe(BALANCE.player.noisemakerCount - 1);

    place(doomed, 19, 3);
    expect(runUntil(doomed, (s) => s.status === 'captured', 3)).toBe(true);
    const secondCapture = drain(doomed).find((e) => e.type === 'captured');
    expect(secondCapture).toEqual({ type: 'captured', evidenceTaken: true, targetDone: true });
    expect(doomed.checkpoint).toEqual(checkpoint);

    // جانشینی: نام از دست رفته به یادبود می‌رود و مأمور تازه «پرستو» می‌شود.
    const substitution = substituteOperative(profile);
    expect(substitution).toEqual({ fallen: 'کاوه', replacement: 'پرستو', fallenCount: 1 });
    expect(profile.callsign).toBe('پرستو');
    expect(profile.fallenOperatives).toEqual(['کاوه']);
    // چک‌پوینت و دارایی‌ها دست‌نخورده‌اند.
    expect(profile.credits).toBe(0);
    expect(profile.intel).toBe(0);

    profile.checkpoint = { missionId: 'baran-bandar', evidenceTaken: true, targetDone: true };
    const fresh = newState(profile.checkpoint);
    expect(fresh.evidenceTaken).toBe(true);
    expect(fresh.targetDone).toBe(true);
    expect(fresh.cardTaken).toBe(true);
    expect(fresh.target.active).toBe(false);
    expect(fresh.target.executed).toBe(true);
    expect(fresh.interactables.find((i) => i.id === 'evidence')?.used).toBe(true);
    expect(fresh.interactables.find((i) => i.id === 'card')?.used).toBe(true);
    expect(fresh.time).toBe(0);
    expect(fresh.player.pos).toEqual(cellCenter(MISSION.entry));
    expect(fresh.player.noisemakers).toBe(BALANCE.player.noisemakerCount);
    expect(fresh.player.action).toBeNull();
    expect(fresh.noisemakerSelected).toBe(false);
    expect(fresh.stats).toEqual({ alarms: 0, fullDetections: 0, bodyFound: false, cameraTriggered: false });
    expect(fresh.guards.every((g) => g.mode === 'PATROL' && !g.down && g.attention === 0 && g.path.length === 0)).toBe(true);
    expect(guardOf(fresh, 'guard-warehouse').pos).toEqual(cellCenter({ col: 9, row: 3 }));
    expect(fresh.camera.disabled).toBe(false);
    expect(fresh.camera.fill).toBe(0);

    // استخراج مستقیم (حکم قبلاً اجرا شده) و برد پاداش.
    clickCell(fresh, 1, 13);
    expect(fresh.player.action?.type).toBe('extract');
    expect(runUntil(fresh, (s) => s.status !== 'running', 4)).toBe(true);
    expect(fresh.status).toBe('won');
    const won = drain(fresh).find((e) => e.type === 'won');
    expect(won).toBeDefined();
    if (won && won.type === 'won') {
      expect(won.rating).toBe('silent');
      expect(won.evidenceTaken).toBe(true);
      expect(won.stats).toEqual({ alarms: 0, fullDetections: 0, bodyFound: false, cameraTriggered: false });
    }

    const reward = computeReward(BALANCE, { rating: 'silent', evidenceTaken: true, isRepeat: false });
    expect(reward).toEqual({
      rating: 'silent',
      base: 250,
      multiplier: 1.5,
      evaluationCredits: 375,
      evidenceCredits: 100,
      evidenceIntel: 1,
      repeatFactor: 1,
      credits: 475,
      intel: 1,
      heatGain: 0,
    });
    applyReward(profile, 'baran-bandar', reward, BALANCE.heat.max);
    expect(profile.credits).toBe(475);
    expect(profile.intel).toBe(1);
    expect(profile.heat).toBe(0);
    expect(profile.completedMissions['baran-bandar']).toBe('silent');
    expect(profile.fallenOperatives).toEqual(['کاوه']);
    expect(profile.callsign).toBe('پرستو');
    expect(profile.checkpoint).toEqual(checkpoint);

    // تکرار مأموریت: نصف اعتبار؛ حرارت در ارزیابی خونین.
    const repeat = computeReward(BALANCE, { rating: 'silent', evidenceTaken: true, isRepeat: true });
    expect(repeat.credits).toBe(238);
    expect(repeat.evidenceCredits).toBe(100);
    expect(repeat.repeatFactor).toBe(0.5);
    expect(repeat.intel).toBe(1);
    const bloody = computeReward(BALANCE, { rating: 'bloody', evidenceTaken: false, isRepeat: false });
    expect(bloody.credits).toBe(175);
    expect(bloody.heatGain).toBe(12);
    expect(bloody.intel).toBe(0);
  });

  it('فرار هدف: ورود به دید/حس نزدیک حسابدار → شکست نرم بدون ثبت آلارم سراسری و بدون تغییر چک‌پوینت', () => {
    const state = newState();
    enterOffice(state);
    tick(state); // باز شدن خودکار درِ کارتی
    expect(state.grid.openDoors).toContain('12,4');
    drain(state);

    // رفتن به (۱۴،۴) پشت حسابدار در محدودهٔ حس نزدیک ۱٫۲ خانه.
    clickCell(state, 14, 4);
    expect(runUntil(state, (s) => s.status === 'soft-fail', 3)).toBe(true);
    expect(state.softFailMessage).toContain('هدف فرار کرد');
    expect(state.target.active).toBe(true);
    expect(state.target.executed).toBe(false);
    expect(state.targetDone).toBe(false);
    expect(state.stats).toMatchObject({ alarms: 0, fullDetections: 0, bodyFound: false, cameraTriggered: false });
    expect(state.alarmCount).toBe(1);
    expect(state.alarmUntil).toBeGreaterThan(state.time);
    expect(state.checkpoint).toEqual({ missionId: 'baran-bandar', evidenceTaken: false, targetDone: false });

    const events = drain(state);
    expect(events.some((e) => e.type === 'alarm' && e.source === 'target' && e.count === 1)).toBe(true);
    const softFail = events.find((e) => e.type === 'soft-fail');
    expect(softFail).toMatchObject({ type: 'soft-fail', message: 'عملیات لو رفت — هدف فرار کرد', evidenceTaken: false, targetDone: false });
    expect(state.player.action).toBeNull();
    expect(state.player.path).toEqual([]);
    // آلارم هدف در آمار سراسری ثبت نمی‌شود؛ ارزیابی بدون تلفات «silent» می‌ماند.
    expect(evaluateRating(state.stats)).toBe('silent');

    // پس از شکست نرم، ورودی‌ها نادیده گرفته می‌شوند.
    const at = state.time;
    const pos = { ...state.player.pos };
    stepMission(state, [{ type: 'click', cell: { col: 1, row: 13 } }], 1 / 60);
    expect(state.time).toBe(at);
    expect(state.player.pos).toEqual(pos);
    expect(state.status).toBe('soft-fail');

    // بازگشت از چک‌پوینتِ مدرک: دفتر کل برداشته شده، هدف هنوز فعال است و اجرای حکم ممکن می‌شود.
    const saved: MissionCheckpoint = { missionId: 'baran-bandar', evidenceTaken: true, targetDone: false };
    const resumed = newState(saved);
    isolate(resumed);
    expect(resumed.evidenceTaken).toBe(true);
    expect(resumed.target.active).toBe(true);
    expect(resumed.targetDone).toBe(false);
    expect(resumed.cardTaken).toBe(true);
    place(resumed, 13, 4);
    tick(resumed);
    expect(resumed.grid.openDoors).toContain('12,4');
    drain(resumed);

    clickCell(resumed, 14, 3);
    expect(resumed.player.pendingInteraction).toBe('target');
    expect(runUntil(resumed, (s) => s.player.action?.type === 'execute', 3)).toBe(true);
    expect(resumed.status).toBe('running');
    expect(runUntil(resumed, (s) => s.targetDone, 5)).toBe(true);
    expect(resumed.status).toBe('running');
    expect(resumed.target.active).toBe(false);
    expect(resumed.checkpoint).toEqual({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: true });
  });

  it('کشف جسد: جسد پنهان‌نشده → ۱ ثانیه خیره‌شدن → INVESTIGATE/۳ ثانیه نگاه → آلارم محلی برای ۲ گارد نزدیک (۱۵ ثانیه SEARCH)', () => {
    const state = newState();

    // خنثی‌سازی گارد انبار از پشت در ابتدای گشت (۹٫۵،۳٫۵) با ۱٫۲ ثانیه اقدام.
    place(state, 8, 3);
    clickCell(state, 9, 3);
    expect(state.player.action?.type).toBe('takedown');
    expect(state.player.action?.duration).toBeCloseTo(BALANCE.player.takedownTime, 5);
    expect(runUntil(state, (s) => guardOf(s, 'guard-warehouse').down, 3)).toBe(true);
    const downedAt = state.time;
    const warehouse = guardOf(state, 'guard-warehouse');
    expect(downedAt).toBeGreaterThanOrEqual(BALANCE.player.takedownTime - 0.05);
    expect(downedAt).toBeLessThan(BALANCE.player.takedownTime + 0.2);
    expect(warehouse.downAt).toEqual(cellCenter({ col: 9, row: 3 }));
    expect(state.bodies).toHaveLength(1);
    expect(state.bodies[0]).toMatchObject({ id: 'guard-warehouse', hidden: false, discovered: false });
    // گارد در حین خنثی‌سازی متوقف مانده است.
    expect(warehouse.pos).toEqual(cellCenter({ col: 9, row: 3 }));
    expect(state.status).toBe('running');
    expect(drain(state).some((e) => e.type === 'guard-down' && e.guardId === 'guard-warehouse')).toBe(true);

    // چیدمان صحنه: جسد در محل گشت گارد گیت رها شده است (بازیکن در انبار پشت دیوارها امن است).
    state.bodies[0].pos = { x: 19.4, y: 3.5 };
    warehouse.downAt = { x: 19.4, y: 3.5 };

    // ۱ ثانیه خیره‌شدن گارد گیت (در فاصلهٔ ۱٫۱ خانه با خط دید) → INVESTIGATE.
    expect(runUntil(state, (s) => guardOf(s, 'guard-gate').mode === 'INVESTIGATE', 3)).toBe(true);
    const gate = guardOf(state, 'guard-gate');
    expect(gate.stimulusKind).toBe('body');
    expect(state.bodies[0].discovered).toBe(true);
    expect(state.stats.bodyFound).toBe(true);
    expect(state.stats.alarms).toBe(0);
    expect(state.time - downedAt).toBeGreaterThanOrEqual(BALANCE.guard.bodySpotDelay - 0.05);
    const foundEvents = drain(state);
    expect(foundEvents.some((e) => e.type === 'body-found')).toBe(true);

    // رفتن تا جسد، ۳ ثانیه نگاه‌کردن، بازگشت به گشت و آلارم محلی.
    expect(
      runUntil(
        state,
        (s) => {
          const g = guardOf(s, 'guard-gate');
          return g.mode === 'SEARCH' && g.stimulusKind === null;
        },
        6,
      ),
    ).toBe(true);
    const localAlarmAt = state.time;
    expect(localAlarmAt - downedAt).toBeGreaterThanOrEqual(
      BALANCE.guard.bodySpotDelay + BALANCE.guard.investigateLookTime - 0.1,
    );
    const localEvents = drain(state);
    expect(localEvents.some((e) => e.type === 'alarm-local')).toBe(true);
    expect(localEvents.filter((e) => e.type === 'alarm')).toHaveLength(0);

    // دو گارد نزدیک غیر از جسد (گیت و اسکله) ۱۵ ثانیه SEARCH با duration ثابت (بدون گره به آلارم سراسری).
    const gateAfter = guardOf(state, 'guard-gate');
    const dock = guardOf(state, 'guard-dock');
    expect(dock.mode).toBe('SEARCH');
    expect(gateAfter.searchBound).toBe(false);
    expect(dock.searchBound).toBe(false);
    expect(gateAfter.searchUntil).toBeCloseTo(localAlarmAt + BALANCE.guard.alarmDuration, 3);
    expect(dock.searchUntil).toBeCloseTo(localAlarmAt + BALANCE.guard.alarmDuration, 3);
    expect(warehouse.down).toBe(true);
    expect(warehouse.mode).toBe('PATROL');

    // آمار: جسد کشف شد ولی آلارم سراسری ثبت نشد → ارزیابی clean و نه bloody.
    expect(state.stats).toEqual({ alarms: 0, fullDetections: 0, bodyFound: true, cameraTriggered: false });
    expect(evaluateRating(state.stats)).toBe('clean');
    expect(state.alarmCount).toBe(0);

    // پس از ۱۵ ثانیه جست‌وجو، هر دو گارد به گشت بازمی‌گردند؛ بازیکن امن مانده است.
    expect(
      runUntil(
        state,
        (s) => guardOf(s, 'guard-gate').mode === 'PATROL' && guardOf(s, 'guard-dock').mode === 'PATROL',
        17,
      ),
    ).toBe(true);
    expect(state.time).toBeGreaterThanOrEqual(localAlarmAt + BALANCE.guard.alarmDuration - 0.05);
    expect(state.time).toBeLessThan(localAlarmAt + BALANCE.guard.alarmDuration + 0.25);
    expect(state.status).toBe('running');
    expect(state.stats).toEqual({ alarms: 0, fullDetections: 0, bodyFound: true, cameraTriggered: false });
    expect(evaluateRating(state.stats)).toBe('clean');
  });

  it('ذخیره/بازخوانی: نیمهٔ اول تا چک‌پوینت دفتر کل، writeSave/loadSave، ساخت وضعیت از چک‌پوینت و پایان با پاداش', () => {
    const T0 = new Date('2026-12-25T08:00:00.000Z');
    const T1 = new Date('2026-12-25T08:10:00.000Z');
    const T2 = new Date('2026-12-25T08:20:00.000Z');
    const storage = new MemoryStorage();
    const save = createSave(T0);
    expect(ensureCallsign(save.profile)).toBe('کاوه');
    expect(save.profile.checkpoint).toBeNull();
    expect(storage.getItem(SAVE_KEY)).toBeNull();

    // نیمهٔ اول: پیمایش مسیر غربی تا برداشتن دفتر کل.
    const first = newState(save.profile.checkpoint);
    expect(walkTo(first, 5, 5, 10)).toBe(true);
    expect(waitForWarehouseAway(first)).toBe(true);
    clickCell(first, 10, 4);
    expect(runUntil(first, (s) => atCell(s, 10, 4), 6)).toBe(true);
    expect(first.cardTaken).toBe(true);
    clickCell(first, 13, 4);
    expect(runUntil(first, (s) => atCell(s, 13, 4), 6)).toBe(true);
    expect(first.grid.openDoors).toContain('12,4');
    clickCell(first, 13, 3);
    expect(runUntil(first, (s) => s.evidenceTaken, 4)).toBe(true);
    expect(first.targetDone).toBe(false);
    const checkpointAfterEvidence: MissionCheckpoint = { ...first.checkpoint };
    expect(checkpointAfterEvidence).toEqual({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: false });
    expect(first.status).toBe('running');

    // نوشتن ذخیره و بارخوانی (شبیه‌سازی رفرش مرورگر).
    save.profile.checkpoint = {
      missionId: checkpointAfterEvidence.missionId,
      evidenceTaken: true,
      targetDone: checkpointAfterEvidence.targetDone,
    };
    const written = writeSave(save, storage, SAVE_KEY, T1);
    expect(written.updatedAt).toBe(T1.toISOString());
    expect(written.createdAt).toBe(T0.toISOString());
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();

    const loaded = loadSave(storage, SAVE_KEY);
    expect(loaded).not.toBeNull();
    expect(loaded?.version).toBe(SAVE_VERSION);
    expect(loaded?.profile.callsign).toBe('کاوه');
    expect(loaded?.profile.credits).toBe(0);
    expect(loaded?.profile.intel).toBe(0);
    expect(loaded?.profile.heat).toBe(0);
    expect(loaded?.profile.fallenOperatives).toEqual([]);
    expect(loaded?.profile.unlockedDossiers).toEqual([9]);
    expect(loaded?.profile.completedMissions).toEqual({});
    expect(loaded?.profile.checkpoint).toEqual(checkpointAfterEvidence);

    // ساخت وضعیت تازه از چک‌پوینت بارگذاری‌شده: مدرک برداشته‌شده، هدف فعال، گاردها و زمان ریست.
    const resumed = newState(loaded?.profile.checkpoint ?? null);
    expect(resumed.time).toBe(0);
    expect(resumed.evidenceTaken).toBe(true);
    expect(resumed.targetDone).toBe(false);
    expect(resumed.cardTaken).toBe(true);
    expect(resumed.target.active).toBe(true);
    expect(resumed.target.executed).toBe(false);
    expect(resumed.interactables.find((i) => i.id === 'evidence')?.used).toBe(true);
    expect(resumed.interactables.find((i) => i.id === 'card')?.used).toBe(true);
    expect(resumed.interactables.find((i) => i.id === 'fusebox-lights')?.used).toBe(false);
    expect(resumed.player.pos).toEqual(cellCenter(MISSION.entry));
    expect(resumed.guards.every((g) => g.mode === 'PATROL' && !g.down && g.attention === 0)).toBe(true);
    expect(guardOf(resumed, 'guard-warehouse').pos).toEqual(cellCenter({ col: 9, row: 3 }));

    // نیمهٔ دوم: بازگشت به انبار (کارت از قبل داریم)، اجرای حکم، خروج، استخراج.
    expect(walkTo(resumed, 5, 5, 10)).toBe(true);
    expect(waitForWarehouseAway(resumed)).toBe(true);
    clickCell(resumed, 13, 4);
    expect(runUntil(resumed, (s) => atCell(s, 13, 4), 8)).toBe(true);
    expect(resumed.cardTaken).toBe(true);
    expect(resumed.grid.openDoors).toContain('12,4');
    expect(resumed.evidenceTaken).toBe(true);
    expect(resumed.target.active).toBe(true);
    expect(resumed.status).toBe('running');

    clickCell(resumed, 14, 3);
    expect(resumed.player.pendingInteraction).toBe('target');
    expect(runUntil(resumed, (s) => s.player.action?.type === 'execute', 3)).toBe(true);
    expect(runUntil(resumed, (s) => s.targetDone, 5)).toBe(true);
    expect(resumed.checkpoint).toEqual({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: true });
    expect(resumed.status).toBe('running');

    expect(waitForWarehouseAway(resumed)).toBe(true);
    expect(walkTo(resumed, 5, 5, 12)).toBe(true);
    clickCell(resumed, 1, 13);
    expect(runUntil(resumed, (s) => s.player.action?.type === 'extract', 10)).toBe(true);
    expect(runUntil(resumed, (s) => s.status !== 'running', 4)).toBe(true);
    expect(resumed.status).toBe('won');
    const won = drain(resumed).find((e) => e.type === 'won');
    expect(won).toBeDefined();
    if (won && won.type === 'won') {
      expect(won.rating).toBe('silent');
      expect(won.evidenceTaken).toBe(true);
      expect(won.stats).toEqual({ alarms: 0, fullDetections: 0, bodyFound: false, cameraTriggered: false });
    }
    expect(evaluateRating(resumed.stats)).toBe('silent');

    // اعمال پاداش روی پروفایل بارگذاری‌شده، پاک‌کردن چک‌پوینت و ذخیرهٔ نهایی.
    const reward = computeReward(BALANCE, { rating: 'silent', evidenceTaken: true, isRepeat: false });
    const profile = loaded!.profile;
    applyReward(profile, 'baran-bandar', reward, BALANCE.heat.max);
    profile.checkpoint = null;
    const finalSave = writeSave(loaded!, storage, SAVE_KEY, T2);
    expect(finalSave.updatedAt).toBe(T2.toISOString());
    expect(finalSave.profile.credits).toBe(475);
    expect(finalSave.profile.intel).toBe(1);
    expect(finalSave.profile.heat).toBe(0);
    expect(finalSave.profile.completedMissions).toEqual({ 'baran-bandar': 'silent' });
    expect(finalSave.profile.checkpoint).toBeNull();

    // بازخوانی نهایی از حافظه: همان وضعیت، نسخهٔ ۲.
    const persisted = loadSave(storage, SAVE_KEY);
    expect(persisted).toEqual(finalSave);
    expect(persisted?.profile.completedMissions['baran-bandar']).toBe('silent');
    expect(persisted?.profile.callsign).toBe('کاوه');
    expect(JSON.parse(storage.getItem(SAVE_KEY) ?? '{}').version).toBe(SAVE_VERSION);
  });
});
