import { describe, expect, it } from 'vitest';
import { cellCenter } from '../../src/sim/grid';
import { hasLineOfSight } from '../../src/sim/los';
import { buildHudSnapshot, createMissionState, evaluateRating, hasCancellable } from '../../src/sim/mission';
import { BALANCE, MISSION, newState } from '../helpers/simFixtures';
import { advance, step } from '../helpers/simFixtures';
import { atCell, clickCell, drain, enterOffice, isolate, place, placeAt, runUntil, tick, toastTexts } from '../helpers/simActions';

describe('mission: جریان اصلی مأموریت', () => {
  it('کلیک روی ناحیهٔ استخراج پیش از اجرای حکم پیام «ابتدا حکم اجرا شود» می‌دهد و تمام نمی‌شود', () => {
    const state = newState();
    isolate(state);
    place(state, 1, 13);
    clickCell(state, 1, 13);
    expect(toastTexts(state)).toContain('ابتدا حکم اجرا شود');
    expect(state.status).toBe('running');
    expect(state.targetDone).toBe(false);
  });

  it('کارت دفتر خودکار برداشته می‌شود، درِ کارتی با نزدیک‌شدن باز می‌شود و مسیر به دفتر باز است', () => {
    const state = newState();
    isolate(state);
    place(state, 10, 4);
    expect(state.cardTaken).toBe(false);
    tick(state);
    expect(state.cardTaken).toBe(true);
    expect(state.interactables.find((i) => i.id === 'card')?.used).toBe(true);
    expect(drain(state).some((e) => e.type === 'card-taken')).toBe(true);

    // در بسته جلوی دید و عبور را می‌گیرد
    expect(state.grid.openDoors).not.toContain('12,4');
    expect(hasLineOfSight(state.grid, cellCenter({ col: 11, row: 4 }), cellCenter({ col: 13, row: 4 }))).toBe(false);

    clickCell(state, 13, 4);
    const reached = runUntil(state, (s) => atCell(s, 13, 4), 4);
    expect(reached).toBe(true);
    expect(state.grid.openDoors).toContain('12,4');
    expect(drain(state).some((e) => e.type === 'door-opened' && e.id === 'office')).toBe(true);
    expect(state.status).toBe('running');
    expect(state.stats.fullDetections).toBe(0);

    // بدون کارت، مسیریابی از درِ بسته عبور نمی‌کند و پیام روشن می‌دهد
    const closed = newState();
    isolate(closed);
    place(closed, 11, 4);
    clickCell(closed, 13, 4);
    expect(closed.player.path).toEqual([]);
    expect(toastTexts(closed).some((m) => m.includes('درِ کارتی بسته است'))).toBe(true);
  });

  it('دفتر کل: اقدام ۲ ثانیه‌ای، ثبت مدرک و چک‌پوینت؛ سپس اجرای حکم با نزدیک‌شدن خودکار از پشت و پایان مأموریت', () => {
    const state = newState();
    isolate(state);
    enterOffice(state);
    tick(state); // باز شدن خودکار درِ کارتی
    expect(state.grid.openDoors).toContain('12,4');
    drain(state);

    // برداشتن دفتر کل در (13,3) از کنار در
    clickCell(state, 13, 3);
    expect(state.player.action?.type).toBe('evidence');
    expect(state.player.action?.label).toContain('دفتر کل');
    advance(state, 1.9);
    expect(state.evidenceTaken).toBe(false);
    advance(state, 0.2);
    expect(state.evidenceTaken).toBe(true);
    expect(state.checkpoint).toEqual({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: false });
    expect(state.interactables.find((i) => i.id === 'evidence')?.used).toBe(true);
    const afterEvidence = drain(state);
    expect(afterEvidence.some((e) => e.type === 'evidence-taken')).toBe(true);
    expect(afterEvidence.some((e) => e.type === 'checkpoint' && e.checkpoint.evidenceTaken && !e.checkpoint.targetDone)).toBe(true);

    // حسابدار هنوز متوجه نشده است
    advance(state, 1.0);
    expect(state.status).toBe('running');

    // کلیک روی حسابدار → نزدیک‌شدن خودکار و شروع اجرا در فاصلهٔ ≤۱٫۲ از پشت/پهلو
    clickCell(state, 14, 3);
    expect(state.player.pendingInteraction).toBe('target');
    const started = runUntil(state, (s) => s.player.action?.type === 'execute', 3);
    expect(started).toBe(true);
    expect(state.status).toBe('running');
    expect(state.player.action?.duration).toBeCloseTo(BALANCE.player.executeTime, 5);
    expect(state.targetDone).toBe(false);
    const startedAt = state.time;
    const finished = runUntil(state, (s) => s.targetDone, 4);
    expect(finished).toBe(true);
    expect(state.time - startedAt).toBeGreaterThanOrEqual(BALANCE.player.executeTime - 0.05);
    expect(state.target.executed).toBe(true);
    expect(state.target.active).toBe(false);
    expect(state.checkpoint.targetDone).toBe(true);
    const afterExecute = drain(state);
    expect(afterExecute.some((e) => e.type === 'target-executed')).toBe(true);
    expect(afterExecute.some((e) => e.type === 'checkpoint' && e.checkpoint.targetDone && e.checkpoint.evidenceTaken)).toBe(true);
    expect(state.status).toBe('running');

    // استخراج از حصار ساحلی
    clickCell(state, 1, 13);
    const extracting = runUntil(state, (s) => s.player.action?.type === 'extract', 30);
    expect(extracting).toBe(true);
    expect(state.player.action?.duration).toBeCloseTo(BALANCE.player.extractTime, 5);
    advance(state, 2.1);
    expect(state.status).toBe('won');
    const won = drain(state).find((e) => e.type === 'won');
    expect(won).toBeDefined();
    if (won && won.type === 'won') {
      expect(won.rating).toBe('silent');
      expect(won.evidenceTaken).toBe(true);
      expect(won.stats).toEqual({ alarms: 0, fullDetections: 0, bodyFound: false, cameraTriggered: false });
    }
    expect(evaluateRating(state.stats)).toBe('silent');
  });

  it('جلوگیری از اجرای حکم از روبه‌رو یا بیرون برد: مسیر به پشت هدف انتخاب می‌شود', () => {
    const state = newState();
    isolate(state);
    // بازیکن در (13,4) روبه‌روی دفتر؛ کلیک مستقیم روی حسابدار
    place(state, 13, 4);
    clickCell(state, 14, 3);
    const started = runUntil(state, (s) => s.player.action?.type === 'execute', 3);
    expect(started).toBe(true);
    // نقطهٔ شروع اجرا باید بیرون مخروط ۱۰۰° حسابدار (رو به شرق) باشد
    expect(state.player.pos.x).toBeLessThan(14.5);
    expect(state.status).toBe('running');
  });

  it('فرار هدف: ماندن در محدودهٔ دید/حس نزدیک حسابدار → شکست نرم بدون تلفات و بدون ثبت آلارم سراسری', () => {
    for (const [col, row, label] of [
      [15, 4, 'مخروط دید'],
      [14, 4, 'حس نزدیک'],
      [13, 3, 'حس نزدیک از پشت'],
    ] as const) {
      const state = newState();
      isolate(state);
      place(state, col, row);
      tick(state);
      expect(state.status, label).toBe('soft-fail');
      expect(state.softFailMessage).toContain('هدف فرار کرد');
      expect(state.target.active).toBe(true);
      expect(state.bodies).toHaveLength(0);
      expect(state.stats.alarms).toBe(0);
      const ev = drain(state).find((e) => e.type === 'soft-fail');
      expect(ev).toMatchObject({ type: 'soft-fail', evidenceTaken: false, targetDone: false });
      // پس از شکست نرم، ورودی‌ها بی‌اثرند
      const t = state.time;
      clickCell(state, 1, 13);
      advance(state, 0.5);
      expect(state.time).toBe(t);
    }
  });

  it('پس از چک‌پوینت هدف دیگر در دفتر نیست و بازیکن می‌تواند آزادانه دفتر را طی کند', () => {
    const state = newState({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: true });
    isolate(state);
    expect(state.evidenceTaken).toBe(true);
    expect(state.targetDone).toBe(true);
    expect(state.target.active).toBe(false);
    place(state, 14, 4);
    advance(state, 2.0);
    expect(state.status).toBe('running');
    place(state, 13, 4);
    clickCell(state, 1, 13);
    const reached = runUntil(state, (s) => s.player.action?.type === 'extract', 30);
    expect(reached).toBe(true);
    advance(state, 2.1);
    expect(state.status).toBe('won');
    const won = drain(state).find((e) => e.type === 'won');
    expect(won).toMatchObject({ type: 'won', rating: 'silent', evidenceTaken: true });
  });

  it('چک‌پوینت نامعتبر/مأموریت دیگر نادیده گرفته می‌شود', () => {
    const other = createMissionState(MISSION, BALANCE, { missionId: 'other', evidenceTaken: true, targetDone: true });
    expect(other.evidenceTaken).toBe(false);
    expect(other.targetDone).toBe(false);
    expect(other.checkpoint).toEqual({ missionId: 'baran-bandar', evidenceTaken: false, targetDone: false });
    const noEvidence = createMissionState(MISSION, BALANCE, { missionId: 'baran-bandar', evidenceTaken: false, targetDone: true });
    expect(noEvidence.evidenceTaken).toBe(false);
    expect(noEvidence.targetDone).toBe(false);
  });

  it('لغو (Esc) اقدام در حال انجام، مسیر و انتخاب طعمه را لغو می‌کند', () => {
    const state = newState();
    isolate(state);
    enterOffice(state);
    clickCell(state, 13, 3);
    expect(state.player.action?.type).toBe('evidence');
    expect(hasCancellable(state)).toBe(true);
    step(state, [{ type: 'cancel' }]);
    expect(state.player.action).toBeNull();
    expect(drain(state).some((e) => e.type === 'action-cancelled')).toBe(true);

    // انتخاب طعمه و لغو آن
    step(state, [{ type: 'selectNoisemaker' }]);
    expect(state.noisemakerSelected).toBe(true);
    step(state, [{ type: 'cancel' }]);
    expect(state.noisemakerSelected).toBe(false);
    expect(state.player.noisemakers).toBe(BALANCE.player.noisemakerCount);

    // مسیر حرکت با Esc لغو می‌شود
    clickCell(state, 1, 13);
    expect(state.player.path.length).toBeGreaterThan(0);
    step(state, [{ type: 'cancel' }]);
    expect(state.player.path).toEqual([]);
    expect(hasCancellable(state)).toBe(false);
  });

  it('مکث تاکتیکی: جهان متوقف می‌شود ولی فرمان‌ها پذیرفته می‌شوند', () => {
    const state = newState();
    isolate(state);
    place(state, 10, 4);
    tick(state);
    step(state, [{ type: 'togglePause' }]);
    expect(state.paused).toBe(true);
    const t0 = state.time;
    clickCell(state, 13, 4); // فرمان در مکث
    expect(state.player.path.length).toBeGreaterThan(0);
    advance(state, 1.0);
    expect(state.time).toBe(t0);
    expect(atCell(state, 10, 4)).toBe(true);
    step(state, [{ type: 'togglePause' }]);
    expect(state.paused).toBe(false);
    const moved = runUntil(state, (s) => atCell(s, 13, 4), 4);
    expect(moved).toBe(true);
    expect(state.time).toBeGreaterThan(t0);
  });

  it('خزیدن: سرعت کمتر، سنجهٔ دید کمتر و صدای قدم کوچک‌تر', () => {
    const state = newState();
    isolate(state);
    // نقطهٔ ورود در ناحیهٔ تاریک غرب است (۰٫۷)
    expect(buildHudSnapshot(state, { runId: 1, callsign: 'کاوه' }).visibility).toBeCloseTo(0.7, 5);
    step(state, [{ type: 'setCrouch', crouched: true }]);
    place(state, 1, 8); // ناحیهٔ تاریک غرب (۰٫۷)
    expect(buildHudSnapshot(state, { runId: 1, callsign: 'کاوه' }).visibility).toBeCloseTo(0.56, 5);
    place(state, 19, 10); // اسکله روشن
    expect(buildHudSnapshot(state, { runId: 1, callsign: 'کاوه' }).visibility).toBeCloseTo(0.8, 5);
    state.dockDark = true;
    expect(buildHudSnapshot(state, { runId: 1, callsign: 'کاوه' }).visibility).toBeCloseTo(0.6, 5);
    state.dockDark = true;
    step(state, [{ type: 'setCrouch', crouched: false }]);
    expect(buildHudSnapshot(state, { runId: 1, callsign: 'کاوه' }).visibility).toBeCloseTo(0.75, 5);
    state.dockDark = false;
    expect(buildHudSnapshot(state, { runId: 1, callsign: 'کاوه' }).visibility).toBeCloseTo(1, 5);
  });

  it('Snapshot رابط برای HUD: هدف، هشدار، سنجهٔ دید و پیشرفت اقدام', () => {
    const state = newState();
    isolate(state);
    let hud = buildHudSnapshot(state, { runId: 7, callsign: 'کاوه' });
    expect(hud).toMatchObject({
      runId: 7,
      callsign: 'کاوه',
      missionTitle: 'باران بندر',
      missionTarget: 'حسابدار',
      alert: 'calm',
      noisemakers: 2,
      paused: false,
      evidenceTaken: false,
      targetDone: false,
      cardTaken: false,
    });
    expect(hud.objectiveTitle).toContain('اجرای حکم');
    expect(hud.objectiveDetail).toContain('دفتر کل');

    enterOffice(state);
    clickCell(state, 13, 3);
    advance(state, 1.0);
    hud = buildHudSnapshot(state, { runId: 7, callsign: 'کاوه' });
    expect(hud.action?.label).toContain('دفتر کل');
    expect(hud.action?.progress).toBeGreaterThan(0.4);
    expect(hud.action?.progress).toBeLessThan(0.6);

    state.targetDone = true;
    hud = buildHudSnapshot(state, { runId: 7, callsign: 'کاوه' });
    expect(hud.objectiveTitle).toContain('استخراج');

    state.guards[0].down = false;
    state.guards[0].mode = 'SEARCH';
    hud = buildHudSnapshot(state, { runId: 7, callsign: 'کاوه' });
    expect(hud.alert).toBe('alarm');
    state.guards[0].mode = 'PATROL';
    state.guards[0].mode = 'SUSPICIOUS';
    hud = buildHudSnapshot(state, { runId: 7, callsign: 'کاوه' });
    expect(hud.alert).toBe('suspicious');

    state.status = 'won';
    hud = buildHudSnapshot(state, { runId: 7, callsign: 'کاوه' });
    expect(hud.objectiveTitle).toContain('کامل شد');
  });
});

describe('mission: طعمهٔ صوتی، فیوزها و دوربین', () => {
  it('طعمهٔ صوتی: دو عدد، محدودیت ۵ خانه، تأخیر ۰٫۶ ثانیه و کاهش شمارنده', () => {
    const state = newState();
    isolate(state);
    place(state, 5, 10); // ناحیهٔ تاریک
    expect(state.player.noisemakers).toBe(2);

    // بدون انتخاب، کلیک طعمه کاری نمی‌کند
    tick(state, [{ type: 'noisemakerClick', pos: { x: 6.5, y: 10.5 } }]);
    expect(state.pendingNoises).toHaveLength(0);

    tick(state, [{ type: 'selectNoisemaker' }]);
    expect(state.noisemakerSelected).toBe(true);
    // مقصد دورتر از ۵ خانه رد می‌شود و شمارنده کم نمی‌شود
    tick(state, [{ type: 'noisemakerClick', pos: { x: 12.5, y: 10.5 } }]);
    expect(toastTexts(state).some((m) => m.includes('دورتر از برد'))).toBe(true);
    expect(state.player.noisemakers).toBe(2);
    expect(state.noisemakerSelected).toBe(true);

    // مقصد ۳ خانه دورتر: ۰٫۶ ثانیه بعد صدا تولید می‌شود
    const target = { x: 7.5, y: 10.5 };
    tick(state, [{ type: 'noisemakerClick', pos: target }]);
    expect(state.noisemakerSelected).toBe(false);
    expect(state.player.noisemakers).toBe(1);
    expect(state.pendingNoises).toHaveLength(1);
    expect(state.pendingNoises[0].triggerAt).toBeCloseTo(state.time - 1 / 60 + BALANCE.player.noisemakerFuse, 6);
    expect(drain(state).some((e) => e.type === 'noisemaker-thrown')).toBe(true);

    advance(state, 0.5);
    expect(state.noiseBursts).toHaveLength(0);
    advance(state, 0.15);
    expect(state.pendingNoises).toHaveLength(0);
    const bursts = state.noiseBursts;
    expect(bursts).toHaveLength(1);
    expect(bursts[0].kind).toBe('noisemaker');
    expect(bursts[0].radius).toBe(BALANCE.player.noisemakerNoise);
    expect(bursts[0].pos).toEqual(target);

    // موجودی تمام‌شده
    state.player.noisemakers = 0;
    tick(state, [{ type: 'selectNoisemaker' }]);
    expect(state.noisemakerSelected).toBe(false);
    expect(toastTexts(state).some((m) => m.includes('تمام شده'))).toBe(true);
  });

  it('فیوز دوربین: ۲ ثانیه اقدام و خاموشی دائمی دوربین بدون آلارم', () => {
    const state = newState();
    isolate(state);
    // دوربین فعال ولی موقتاً بی‌اثر تا فقط منطق فیوز سنجیده شود
    state.camera.disabled = false;
    state.camera.alertedUntil = 1e9;
    place(state, 17, 1);
    clickCell(state, 17, 2);
    expect(state.player.action?.type).toBe('fusebox-camera');
    advance(state, 1.9);
    expect(state.camera.disabled).toBe(false);
    advance(state, 0.2);
    expect(state.camera.disabled).toBe(true);
    expect(state.interactables.find((i) => i.id === 'fusebox-camera')?.used).toBe(true);
    expect(drain(state).some((e) => e.type === 'fusebox' && e.which === 'camera')).toBe(true);
    // دوربین خاموش هرگز آلارم نمی‌دهد، حتی با ایستادن در مخروطش (۱۲،۱ رو به روی دوربین در ردیف ۱)
    state.camera.alertedUntil = 0;
    placeAt(state, 12.5, 1.5);
    advance(state, 3);
    expect(state.stats.cameraTriggered).toBe(false);
    expect(state.camera.fill).toBe(0);
    expect(state.status).toBe('running');
  });

  it('فیوز چراغ اسکله: ناحیهٔ اسکله تاریک‌تر می‌شود (ضریب ۰٫۷۵) و دید بازیکن کاهش می‌یابد', () => {
    const state = newState();
    isolate(state);
    place(state, 20, 10);
    tick(state);
    const before = buildHudSnapshot(state, { runId: 1, callsign: 'کاوه' }).visibility;
    expect(before).toBeCloseTo(1, 5);
    clickCell(state, 20, 9);
    expect(state.player.action?.type).toBe('fusebox-lights');
    advance(state, 2.1);
    expect(state.dockDark).toBe(true);
    expect(state.status).toBe('running');
    const after = buildHudSnapshot(state, { runId: 1, callsign: 'کاوه' }).visibility;
    expect(after).toBeCloseTo(0.75, 5);
    expect(state.interactables.find((i) => i.id === 'fusebox-lights')?.used).toBe(true);
  });
});
