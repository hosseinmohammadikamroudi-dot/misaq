import { describe, expect, it } from 'vitest';
import { evaluateRating } from '../../src/sim/mission';
import type { GuardDef, MissionState } from '../../src/sim/types';
import { BALANCE } from '../helpers/simFixtures';
import { makeFlatState } from '../helpers/flatMission';
import { advance, step } from '../helpers/simFixtures';
import { drain, placeAt, runUntil, toastTexts } from '../helpers/simActions';

function guardState(guard: GuardDef, extra: GuardDef[] = []): MissionState {
  const all: GuardDef[] = [
    guard,
    ...(extra.length > 0
      ? extra
      : [
          { id: 'g2', name: 'گارد دو', waypoints: [{ col: 21, row: 14, wait: 0, facing: 90 }] },
          { id: 'g3', name: 'گارد سه', waypoints: [{ col: 1, row: 1, wait: 0, facing: 0 }] },
        ]),
  ];
  return makeFlatState({ guards: all });
}

const stationary = (col: number, row: number, facing: number, wait = 0): GuardDef => ({
  id: 'g1',
  name: 'گارد یک',
  waypoints: [{ col, row, facing, wait }],
});

describe('guard FSM: دید و توجه', () => {
  it('نرخ توجه از دید مستقیم (1.6−0.6·d/R)·دید÷۱٫۴ و کاهش ۰٫۵ در ثانیه', () => {
    const state = guardState(stationary(10, 8, 0));
    placeAt(state, 14.5, 8.5); // فاصلهٔ ۴ خانه در مخروط، روشن
    const expectedRate = (1.6 - (0.6 * 4) / 7) / BALANCE.vision.baseDetectTime;
    advance(state, 0.3);
    const g1 = state.guards[0];
    expect(g1.mode).toBe('PATROL');
    expect(g1.attention).toBeCloseTo(expectedRate * 0.3, 3);
    expect(g1.seesPlayer).toBe(true);

    // خزیده در نور: ضریب دید ۰٫۸ → نرخ ۰٫۸ برابر
    const crouched = guardState(stationary(10, 8, 0));
    step(crouched, [{ type: 'setCrouch', crouched: true }]);
    placeAt(crouched, 14.5, 8.5);
    advance(crouched, 0.3);
    expect(crouched.guards[0].attention).toBeCloseTo(expectedRate * 0.8 * 0.3, 3);

    // پشت گارد و دور از حس نزدیک: توجه با نرخ ۰٫۵ کاهش می‌یابد
    const before = g1.attention;
    placeAt(state, 5.5, 8.5);
    advance(state, 0.2);
    expect(g1.attention).toBeCloseTo(before - 0.5 * 0.2, 3);
    expect(g1.seesPlayer).toBe(false);
    expect(g1.mode).toBe('PATROL');
  });

  it('PATROL→SUSPICIOUS در توجه ۰٫۳۵ و SUSPICIOUS→PATROL پس از ۲ ثانیه بدون محرک', () => {
    const state = guardState(stationary(10, 8, 0));
    placeAt(state, 15.5, 8.5); // فاصلهٔ ۵ در مخروط
    // (1.6−0.6·5/7)/1.4 = 0.8367/s → ۰٫۳۵ در ≈۰٫۴۱۸ ثانیه
    const rate = (1.6 - (0.6 * 5) / 7) / BALANCE.vision.baseDetectTime;
    const ok = runUntil(state, (s) => s.guards[0].mode === 'SUSPICIOUS', 2);
    expect(ok).toBe(true);
    const g1 = state.guards[0];
    expect(state.time).toBeGreaterThanOrEqual(BALANCE.vision.suspiciousThreshold / rate - 0.02);
    expect(state.time).toBeLessThanOrEqual(BALANCE.vision.suspiciousThreshold / rate + 0.05);
    expect(g1.mode).toBe('SUSPICIOUS');

    // بازیکن پشت گارد و دور می‌شود؛ توجه افت می‌کند و پس از ۲ ثانیه گشت از سر گرفته می‌شود
    placeAt(state, 4.5, 8.5);
    const hiddenAt = state.time;
    const back = runUntil(state, (s) => s.guards[0].mode === 'PATROL', 4);
    expect(back).toBe(true);
    const suspiciousFor = state.time - hiddenAt;
    expect(suspiciousFor).toBeGreaterThanOrEqual(BALANCE.guard.suspiciousExitDelay);
    expect(suspiciousFor).toBeLessThan(BALANCE.guard.suspiciousExitDelay + 0.3);
    expect(state.stats.alarms).toBe(0);
    expect(state.status).toBe('running');
  });

  it('SUSPICIOUS→INVESTIGATE با یک ثانیه ماندگاری (حتی وقتی بازیکن ناپدید شده) و سپس بازگشت به گشت', () => {
    const state = guardState(stationary(10, 8, 0));
    placeAt(state, 12.5, 8.5); // فاصلهٔ ۲ در مخروط
    const rate = (1.6 - (0.6 * 2) / 7) / BALANCE.vision.baseDetectTime;
    expect(runUntil(state, (s) => s.guards[0].mode === 'SUSPICIOUS', 2)).toBe(true);
    // تا رسیدن توجه به ۰٫۹ صبر می‌کنیم (هنوز SUSPICIOUS، نه شناسایی کامل)
    expect(runUntil(state, (s) => s.guards[0].attention >= 0.9, 2)).toBe(true);
    const g1 = state.guards[0];
    expect(g1.mode).toBe('SUSPICIOUS');
    expect(g1.attention).toBeLessThan(BALANCE.vision.detectThreshold);
    const lastSeen = { ...state.player.pos };
    expect(g1.stimulusPos).toEqual(lastSeen);

    // بازیکن ناپدید می‌شود؛ یک ثانیه پس از ورود به SUSPICIOUS گارد به آخرین نقطهٔ دیده‌شده می‌رود
    placeAt(state, 3.5, 8.5);
    expect(runUntil(state, (s) => s.guards[0].mode === 'INVESTIGATE', 2)).toBe(true);
    expect(g1.mode).toBe('INVESTIGATE');
    expect(g1.lastKnown).toEqual(lastSeen);
    expect(g1.stimulusKind).toBe('player');

    const investigateAt = state.time;
    expect(runUntil(state, (s) => s.guards[0].mode === 'PATROL', 8)).toBe(true);
    const investigateFor = state.time - investigateAt;
    // ≈۰٫۸۲ ثانیه رفتن (۲ خانه تا فاصلهٔ ۰٫۲) + ۳ ثانیه نگاه
    expect(investigateFor).toBeGreaterThanOrEqual(1.8 / 2.2 + BALANCE.guard.investigateLookTime - 0.1);
    expect(investigateFor).toBeLessThan(1.8 / 2.2 + BALANCE.guard.investigateLookTime + 0.25);
    expect(g1.pos.x).toBeCloseTo(12.5, 1);
    expect(state.stats.alarms).toBe(0);
    expect(state.stats.fullDetections).toBe(0);
    expect(evaluateRating(state.stats)).toBe('silent');
    void rate;
  });

  it('حس نزدیک پشت گارد در فاصلهٔ ≤۱ خانه دو برابر است؛ خنثی‌سازی ۱٫۲ ثانیه‌ای ممکن ولی ماندن باعث شناسایی می‌شود', () => {
    const state = guardState(stationary(10, 8, 0));
    placeAt(state, 9.5, 8.5); // مستقیماً پشت گارد، فاصلهٔ ۱٫۰
    const g1 = state.guards[0];
    const doubledRate = 2 / (BALANCE.vision.baseDetectTime * 6); // ۰٫۲۳۸ در ثانیه
    advance(state, 0.5);
    expect(g1.mode).toBe('PATROL');
    expect(g1.seesPlayer).toBe(false);
    expect(g1.attention).toBeCloseTo(doubledRate * 0.5, 3);
    advance(state, 0.7); // مجموع ۱٫۲ ثانیه: هنوز مشکوک نشده (۰٫۲۸۶ < ۰٫۳۵)
    expect(g1.mode).toBe('PATROL');
    expect(g1.attention).toBeCloseTo(doubledRate * 1.2, 2);
    expect(g1.attention).toBeLessThan(BALANCE.vision.suspiciousThreshold);

    // در فاصلهٔ ۱٫۳ (بیرون ضریب ۲) نرخ پایه است
    const far = guardState(stationary(10, 8, 0));
    placeAt(far, 9.2, 8.5);
    advance(far, 1.0);
    expect(far.guards[0].attention).toBeCloseTo(1 / (BALANCE.vision.baseDetectTime * 6) * 1.0, 3);

    // خزیده: ۰٫۸ برابر
    const crouched = guardState(stationary(10, 8, 0));
    step(crouched, [{ type: 'setCrouch', crouched: true }]);
    placeAt(crouched, 9.5, 8.5);
    advance(crouched, 1.0);
    expect(crouched.guards[0].attention).toBeCloseTo(doubledRate * 0.8 * 1.0, 3);

    // ماندن پشت گارد: در ≈۱٫۴۷ ثانیه مشکوک، سپس گارد می‌چرخد، می‌بیند و شناسایی/دستگیری رخ می‌دهد
    expect(runUntil(state, (s) => s.guards[0].mode === 'SUSPICIOUS', 3)).toBe(true);
    expect(g1.facing).toBeCloseTo(180, 1);
    expect(runUntil(state, (s) => s.guards[0].mode === 'CHASE', 3)).toBe(true);
    expect(g1.facing).toBeCloseTo(180, 1);
    expect(state.stats.alarms).toBe(1);
    expect(state.stats.fullDetections).toBe(1);
    expect(runUntil(state, (s) => s.status === 'captured', 2)).toBe(true);
    expect(state.player.action).toBeNull();
    expect(drain(state).some((e) => e.type === 'captured')).toBe(true);
  });
});

describe('guard FSM: شناسایی کامل، تعقیب، جست‌وجو و دستگیری', () => {
  it('شناسایی کامل → INVESTIGATE → CHASE؛ آلارم اول همهٔ گاردها را ۱۵ ثانیه SEARCH می‌فرستد', () => {
    const state = guardState(stationary(10, 8, 0));
    placeAt(state, 16.5, 8.5); // فاصلهٔ ۶ در مخروط
    const rate = (1.6 - (0.6 * 6) / 7) / BALANCE.vision.baseDetectTime;
    const chased = runUntil(state, (s) => s.guards[0].mode === 'CHASE', 4);
    expect(chased).toBe(true);
    const g2 = state.guards[1];
    const g3 = state.guards[2];
    const fullTime = 1 / rate; // ≈۱٫۲۹ ثانیه
    expect(state.time).toBeGreaterThanOrEqual(fullTime - 0.02);
    expect(state.time).toBeLessThanOrEqual(fullTime + 0.12);
    expect(state.stats.fullDetections).toBe(1);
    expect(state.stats.alarms).toBe(1);
    expect(state.stats.cameraTriggered).toBe(false);
    expect(state.alarmCount).toBe(1);
    expect(state.alarmUntil).toBeCloseTo(state.time + BALANCE.guard.alarmDuration, 3);
    const alarm = drain(state).find((e) => e.type === 'alarm');
    expect(alarm).toMatchObject({ type: 'alarm', source: 'guard', count: 1, pos: { x: 16.5, y: 8.5 } });
    for (const other of [g2, g3]) {
      expect(other.mode).toBe('SEARCH');
      expect(other.searchBound).toBe(true);
      expect(other.searchOrigin).toEqual({ x: 16.5, y: 8.5 });
      expect(other.searchUntil).toBeCloseTo(Math.min(state.time + BALANCE.guard.searchDuration, state.alarmUntil), 3);
    }
    expect(evaluateRating(state.stats)).toBe('bloody');
  });

  it('CHASE→SEARCH پس از ۳ ثانیه گم‌کردن؛ SEARCH وابسته به آلارم تا پایان ۱۵ ثانیه تمدید می‌شود و سپس PATROL', () => {
    const state = guardState(stationary(10, 8, 0));
    placeAt(state, 16.5, 8.5);
    expect(runUntil(state, (s) => s.guards[0].mode === 'CHASE', 4)).toBe(true);
    const g1 = state.guards[0];
    const chaseAt = state.time;
    const alarmUntil = state.alarmUntil;
    expect(alarmUntil).toBeCloseTo(chaseAt + BALANCE.guard.alarmDuration, 3);

    // بازیکن از دید خارج می‌شود (گوشهٔ دور نقشه، خارج از شعاع جست‌وجوی گاردها)
    placeAt(state, 1.5, 14.5);
    expect(runUntil(state, (s) => s.guards[0].mode === 'SEARCH', 6)).toBe(true);
    const searchAt = state.time;
    expect(searchAt - chaseAt).toBeGreaterThanOrEqual(BALANCE.guard.loseTime - 0.05);
    expect(searchAt - chaseAt).toBeLessThan(BALANCE.guard.loseTime + 0.2);
    expect(g1.searchBound).toBe(true);
    expect(g1.searchOrigin).toEqual({ x: 16.5, y: 8.5 });
    // پنجرهٔ اولیهٔ جست‌وجو: ۸ ثانیه یا تا پایان آلارم (هرکدام کوتاه‌تر)
    expect(g1.searchUntil).toBeCloseTo(Math.min(searchAt + BALANCE.guard.searchDuration, alarmUntil), 3);
    expect(g1.searchUntil).toBeLessThan(alarmUntil);

    // ۸ ثانیهٔ اول جست‌وجو: در پایان بازه، چون آلارم سراسری هنوز فعال است، تمدید می‌شود
    advance(state, BALANCE.guard.searchDuration + 0.1);
    expect(g1.mode).toBe('SEARCH');
    expect(state.time).toBeLessThan(alarmUntil);
    expect(g1.searchUntil).toBeCloseTo(alarmUntil, 2);

    // پس از پایان آلارم، گارد به گشت بازمی‌گردد
    expect(runUntil(state, (s) => s.guards[0].mode === 'PATROL', 5)).toBe(true);
    expect(state.time).toBeGreaterThanOrEqual(alarmUntil - 0.05);
    expect(state.time).toBeLessThan(alarmUntil + 0.2);
    expect(state.status).toBe('running');
  });

  it('CHASE دستگیری در فاصلهٔ ≤۱ خانه با خط دید', () => {
    const state = guardState(stationary(10, 8, 0));
    placeAt(state, 16.5, 8.5);
    expect(runUntil(state, (s) => s.guards[0].mode === 'CHASE', 4)).toBe(true);
    const chaseAt = state.time;
    drain(state);
    expect(runUntil(state, (s) => s.status === 'captured', 4)).toBe(true);
    const g1 = state.guards[0];
    expect(Math.hypot(g1.pos.x - state.player.pos.x, g1.pos.y - state.player.pos.y)).toBeLessThanOrEqual(1.0 + 1e-6);
    // گارد از ۶ خانه با سرعت ۳ باید ≈۱٫۶۷ ثانیه بعد برسد
    expect(state.time - chaseAt).toBeGreaterThan(1.5);
    expect(state.time - chaseAt).toBeLessThan(1.85);
    const captured = drain(state).find((e) => e.type === 'captured');
    expect(captured).toMatchObject({ type: 'captured', evidenceTaken: false, targetDone: false });
    expect(state.player.action).toBeNull();
    expect(state.player.path).toEqual([]);
    // پس از دستگیری جهان جلو نمی‌رود
    const t = state.time;
    advance(state, 0.5);
    expect(state.time).toBe(t);
  });

  it('گشت: حرکت با سرعت ۱٫۸، توقف با wait و چرخش با facing نقطهٔ راه', () => {
    const state = guardState({
      id: 'g1',
      name: 'گشت',
      waypoints: [
        { col: 12, row: 8, wait: 0.5, facing: 90 },
        { col: 14, row: 8, wait: 0.25, facing: 0 },
      ],
    });
    const g1 = state.guards[0];
    expect(g1.facing).toBe(90);
    advance(state, 0.45);
    expect(g1.pos.x).toBeCloseTo(12.5, 3);
    advance(state, 0.15); // ۰٫۶ ثانیه: در حال حرکت به شرق
    expect(g1.pos.x).toBeGreaterThan(12.5 + 0.1);
    expect(g1.facing).toBeCloseTo(0, 1);
    const arrived = runUntil(state, (s) => Math.hypot(s.guards[0].pos.x - 14.5, s.guards[0].pos.y - 8.5) <= 0.06, 3);
    expect(arrived).toBe(true);
    expect(state.time).toBeGreaterThan(1.45);
    expect(state.time).toBeLessThan(1.8);
    expect(g1.facing).toBe(0);
    // توقف کوتاه ۰٫۲۵ ثانیه‌ای
    advance(state, 0.2);
    expect(g1.pos.x).toBeCloseTo(14.5, 2);
    advance(state, 0.15); // حالا راهی غرب شده
    expect(g1.pos.x).toBeLessThan(14.5);
    expect(g1.facing).toBeCloseTo(180, 1);
  });
});

describe('guard FSM: صدا، جسد و خنثی‌سازی', () => {
  it('طعمهٔ صوتی: گارد صدا را می‌شنود، به مبدأ صدا می‌رود، ۳ ثانیه نگاه می‌کند و به گشت بازمی‌گردد', () => {
    const state = guardState(stationary(12, 8, 0));
    step(state, [{ type: 'setCrouch', crouched: true }]);
    placeAt(state, 10.5, 4.5); // ۴ خانه شمال مبدأ صدا (10.5,8.5)، دور از دید گارد
    step(state, [{ type: 'selectNoisemaker' }]);
    step(state, [{ type: 'noisemakerClick', pos: { x: 10.5, y: 8.5 } }]);
    expect(state.player.noisemakers).toBe(1);
    const g1 = state.guards[0];
    expect(g1.mode).toBe('PATROL');
    // تا پیش از انفجار ۰٫۶ ثانیه‌ای، گارد خبر ندارد
    advance(state, 0.5);
    expect(g1.mode).toBe('PATROL');
    const heard = runUntil(state, (s) => s.guards[0].mode === 'INVESTIGATE', 1);
    expect(heard).toBe(true);
    expect(state.time).toBeCloseTo(0.6, 1);
    expect(g1.stimulusKind).toBe('noise');
    expect(g1.lastKnown).toEqual({ x: 10.5, y: 8.5 });
    expect(state.stats.alarms).toBe(0);
    const patrolAgain = runUntil(state, (s) => s.guards[0].mode === 'PATROL', 6);
    expect(patrolAgain).toBe(true);
    // ≈۰٫۸۲ ثانیه رفتن (۲ خانه تا فاصلهٔ ۰٫۲) + ۳ ثانیه نگاه
    const elapsed = state.time - 0.6;
    expect(elapsed).toBeGreaterThan(1.8 / 2.2 + BALANCE.guard.investigateLookTime - 0.1);
    expect(elapsed).toBeLessThan(1.8 / 2.2 + BALANCE.guard.investigateLookTime + 0.25);
    expect(g1.pos.x).toBeCloseTo(10.5, 1);
    expect(state.status).toBe('running');
    expect(state.stats.fullDetections).toBe(0);
  });

  it('کشف جسد: ۱ ثانیه خیره‌شدن → INVESTIGATE → ۳ ثانیه نگاه → آلارم محلی برای ۲ گارد نزدیک (۱۵ ثانیه SEARCH)', () => {
    const state = guardState(
      { id: 'g1', name: 'گارد یک', waypoints: [{ col: 11, row: 8, facing: 0, wait: 0 }] },
      [
        { id: 'g2', name: 'گارد دو', waypoints: [{ col: 15, row: 8, facing: 0, wait: 0 }] },
        { id: 'g3', name: 'گارد سه', waypoints: [{ col: 20, row: 12, facing: 0, wait: 0 }] },
      ],
    );
    placeAt(state, 2.5, 14.5); // بازیکن دور در ناحیهٔ تاریک
    state.bodies.push({ id: 'fallen', kind: 'guard', pos: { x: 12.5, y: 8.5 }, hidden: false, discovered: false });
    const [g1, g2, g3] = state.guards;

    advance(state, 0.9);
    expect(g1.mode).toBe('PATROL');
    expect(g1.bodySpotProgress).toBeGreaterThan(0.85);
    expect(state.stats.bodyFound).toBe(false);

    expect(runUntil(state, (s) => s.guards[0].mode === 'INVESTIGATE', 0.5)).toBe(true);
    expect(state.time).toBeGreaterThanOrEqual(1.0 - 0.02);
    expect(state.time).toBeLessThan(1.1);
    expect(state.bodies[0].discovered).toBe(true);
    expect(state.stats.bodyFound).toBe(true);
    expect(g1.stimulusKind).toBe('body');
    expect(drain(state).some((e) => e.type === 'body-found')).toBe(true);
    expect(evaluateRating(state.stats)).toBe('clean'); // بدون آلارم سراسری، ولی جسد کشف شده → پاک نه بی‌صدا
    expect(state.stats.alarms).toBe(0);
    expect(state.stats.fullDetections).toBe(0);

    // گارد ۱ خانه تا جسد فاصله دارد: ≈۰٫۴۵ ثانیه می‌رود و ۳ ثانیه نگاه می‌کند
    const investigateAt = state.time;
    expect(runUntil(state, (s) => s.events.some((e) => e.type === 'alarm-local'), 5)).toBe(true);
    const took = state.time - investigateAt;
    expect(took).toBeGreaterThan(1.0 / 2.2 + BALANCE.guard.investigateLookTime - 0.1);
    expect(took).toBeLessThan(1.0 / 2.2 + BALANCE.guard.investigateLookTime + 0.3);
    const localAt = state.time;
    // آلارم سراسری ثبت نمی‌شود
    expect(state.stats.alarms).toBe(0);
    expect(state.alarmCount).toBe(0);
    expect(state.alarmUntil).toBe(0);
    // دو گارد نزدیک (g1 و g2) با مدت ثابت ۱۵ ثانیه جست‌وجو می‌کنند؛ g3 در گشت می‌ماند
    expect(g1.mode).toBe('SEARCH');
    expect(g2.mode).toBe('SEARCH');
    expect(g3.mode).toBe('PATROL');
    expect(g1.searchBound).toBe(false);
    expect(g1.searchUntil).toBeCloseTo(localAt + BALANCE.guard.alarmDuration, 2);
    expect(g2.searchUntil).toBeCloseTo(localAt + BALANCE.guard.alarmDuration, 2);
    expect(evaluateRating(state.stats)).toBe('clean');
  });

  it('خنثی‌سازی از پشت: ۱٫۲ ثانیه، توقف گارد در حال گشت، ساخت جسد؛ از روبه‌رو یا گارد هوشیار رد می‌شود', () => {
    // گارد در حال راه‌رفتن به شرق؛ بازیکن چسبیده به پشت او
    const state = guardState({
      id: 'g1',
      name: 'گشت',
      waypoints: [
        { col: 12, row: 8, wait: 0, facing: 0 },
        { col: 18, row: 8, wait: 0 },
      ],
    });
    placeAt(state, 11.5, 8.5);
    const g1 = state.guards[0];
    step(state, [{ type: 'click', cell: { col: 12, row: 8 } }]);
    expect(g1.mode).toBe('PATROL');
    expect(state.player.action?.type).toBe('takedown');
    expect(state.player.action?.duration).toBeCloseTo(BALANCE.player.takedownTime, 5);
    const startAt = state.time;
    advance(state, 1.0);
    expect(g1.down).toBe(false);
    expect(state.player.action).not.toBeNull();
    expect(g1.pos.x).toBeCloseTo(12.5, 2); // گارد در حین خنثی‌سازی متوقف شده است
    advance(state, 0.3);
    expect(state.time - startAt).toBeGreaterThanOrEqual(BALANCE.player.takedownTime - 0.02);
    expect(g1.down).toBe(true);
    expect(g1.downAt).toBeDefined();
    expect(state.bodies).toHaveLength(1);
    expect(state.bodies[0].kind).toBe('guard');
    expect(state.bodies[0].hidden).toBe(false);
    expect(state.player.action).toBeNull();
    expect(toastTexts(state).some((m) => m.includes('از کار افتاد'))).toBe(true);
    const events = drain(state);
    expect(events.some((e) => e.type === 'guard-down' && e.guardId === 'g1')).toBe(true);
    expect(state.stats.alarms).toBe(0);
    expect(state.status).toBe('running');

    // از روبه‌رو: رد می‌شود
    const front = guardState(stationary(12, 8, 0));
    placeAt(front, 13.5, 8.5);
    step(front, [{ type: 'click', cell: { col: 12, row: 8 } }]);
    expect(front.player.action).toBeNull();
    expect(toastTexts(front).some((m) => m.includes('فقط از پشت یا پهلو'))).toBe(true);
    expect(front.guards[0].down).toBe(false);

    // گارد مشکوک: رد می‌شود
    const aware = guardState(stationary(12, 8, 0));
    placeAt(aware, 11.5, 8.5);
    aware.guards[0].attention = 0.4;
    step(aware, [{ type: 'click', cell: { col: 12, row: 8 } }]);
    expect(aware.player.action).toBeNull();
    expect(toastTexts(aware).some((m) => m.includes('گارد متوجه توست'))).toBe(true);
    expect(aware.guards[0].down).toBe(false);
  });

  it('پنهان‌کردن جسد در مخفیگاه: ۱٫۵ ثانیه، پاک‌شدن جسد از دید گاردها؛ بدون جسد نزدیک پیام می‌دهد', () => {
    const state = guardState(stationary(10, 2, 0));
    placeAt(state, 12.5, 13.5);
    state.bodies.push({ id: 'b', kind: 'guard', pos: { x: 11.5, y: 13.5 }, hidden: false, discovered: false });
    step(state, [{ type: 'click', cell: { col: 12, row: 13 } }]);
    expect(state.player.action?.type).toBe('hide-body');
    expect(state.player.action?.duration).toBeCloseTo(BALANCE.player.hideBodyTime, 5);
    advance(state, 1.4);
    expect(state.bodies[0].hidden).toBe(false);
    advance(state, 0.2);
    expect(state.bodies[0].hidden).toBe(true);
    expect(state.hideSpots.find((h) => h.id === 'hide')?.occupiedBodies).toBe(1);
    expect(drain(state).some((e) => e.type === 'body-hidden' && e.spotId === 'hide')).toBe(true);
    advance(state, 4);
    expect(state.stats.bodyFound).toBe(false);
    expect(state.status).toBe('running');

    // بدون جسد
    const empty = guardState(stationary(10, 2, 0));
    placeAt(empty, 12.5, 13.5);
    step(empty, [{ type: 'click', cell: { col: 12, row: 13 } }]);
    expect(empty.player.action).toBeNull();
    expect(toastTexts(empty).some((m) => m.includes('جنازه‌ای نزدیک'))).toBe(true);
  });

  it('گارد در حال INVESTIGATE با دیدن بازیکن به CHASE می‌رود و آلارم می‌دهد', () => {
    const state = guardState(stationary(12, 8, 0));
    placeAt(state, 10.5, 4.5);
    step(state, [{ type: 'setCrouch', crouched: true }]);
    step(state, [{ type: 'selectNoisemaker' }]);
    step(state, [{ type: 'noisemakerClick', pos: { x: 10.5, y: 8.5 } }]);
    expect(runUntil(state, (s) => s.guards[0].mode === 'INVESTIGATE', 1.5)).toBe(true);
    // بازیکن ناگهان در دید گارد روی مبدأ صدا ظاهر می‌شود
    placeAt(state, 10.5, 8.5 + 4.0);
    // گارد هنگام راه‌رفتن به سمت مبدأ صدا رو به غرب است؛ بازیکن در (11,6)؟ برای اطمینان او را روبه‌رو قرار می‌دهیم
    const g1 = state.guards[0];
    placeAt(state, g1.pos.x - 3, g1.pos.y);
    expect(runUntil(state, (s) => s.guards[0].mode === 'CHASE', 0.5)).toBe(true);
    expect(state.stats.alarms).toBe(1);
    expect(state.stats.fullDetections).toBe(1);
  });
});
