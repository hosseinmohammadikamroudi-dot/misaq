import { expect, test } from '@playwright/test';
import {
  clickCell,
  collectRuntimeErrors,
  enterMission,
  placePlayer,
  readMission,
  readStoredSave,
  waitForAppReady,
  waitForMission,
} from './helpers';

test.describe('فاز ۱ — جریان‌های انتها‌به‌انتهای «باران بندر»', () => {
  test('E2E-01 — منو → هاب → پروندهٔ باران بندر → بریفینگ → شروع', async ({ page }) => {
    const errors = collectRuntimeErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    await page.getByTestId('menu-start').click();
    await expect(page.getByTestId('hub')).toBeVisible();

    // فقط ردهٔ ۹ فعال است و هشت ردهٔ دیگر قفل‌اند
    const active = page.getByTestId('dossier-9');
    await expect(active).toHaveAttribute('data-active', 'true');
    await expect(active).toContainText('حسابدار');
    await expect(active).toContainText('فعال');
    await expect(page.locator('.dossier-row--locked')).toHaveCount(8);
    for (let rank = 1; rank <= 8; rank += 1) {
      const locked = page.getByTestId(`dossier-${rank}`);
      await expect(locked).toHaveAttribute('data-locked', 'true');
      await expect(locked).toBeDisabled();
      await expect(locked).toContainText('در دسترس نیست');
    }

    // کارت پروندهٔ فعال و دکمهٔ شروع
    await expect(page.getByTestId('dossier-card')).toContainText('باران بندر');
    await expect(page.getByTestId('mission-cta')).toHaveText('شروع');
    await page.getByTestId('mission-cta').click();

    await expect(page.getByTestId('briefing')).toBeVisible();
    await expect(page.getByTestId('briefing-title')).toHaveText('باران بندر');
    await expect(page.getByTestId('briefing-start')).toHaveText('شروع عملیات');
    await page.getByTestId('briefing-start').click();

    await expect(page.getByTestId('mission')).toBeVisible();
    await waitForMission(page, (state) => state.status === 'running');
    const state = await readMission(page);
    expect(state.mission.id).toBe('baran-bandar');
    expect(state.player.pos).toEqual({ x: 1.5, y: 14.5 });
    expect(state.player.noisemakers).toBe(2);
    await expect(page.getByTestId('hud-callsign')).toHaveText('کاوه');
    await expect(page.getByTestId('hud-objective-title')).toHaveText('اجرای حکم حسابدار');
    await expect(page.getByTestId('hud-noisemakers')).toHaveText('۲');
    await expect(page.getByTestId('hud-alert')).toHaveAttribute('data-alert', 'calm');

    expect(errors).toEqual([]);
  });

  test('E2E-02 — مسیر موفق بی‌صدا: دفتر کل، اجرای حکم، استخراج، نتیجه و بازگشت به هاب', async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    await enterMission(page);

    // چیدمان تست: بازیکن پشت حسابدار در دفتر سرپرست (بدون ورود به مخروط دید هدف)
    await placePlayer(page, 13, 4);

    // برداشتن دفتر کل با کلیک واقعی روی خانهٔ آن (اقدام ۲ ثانیه‌ای + چک‌پوینت)
    await clickCell(page, 13, 3);
    await waitForMission(page, (state) => state.player.action?.type === 'evidence');
    await expect(page.getByTestId('hud-action')).toBeVisible();
    await expect(page.getByTestId('hud-action-label')).toContainText('برداشتن دفتر کل');
    await waitForMission(page, (state) => state.evidenceTaken, 8_000);
    expect((await readStoredSave(page)).profile.checkpoint).toEqual({
      missionId: 'baran-bandar',
      evidenceTaken: true,
      targetDone: false,
    });

    // اجرای حکم: در مکث تاکتیکی پشت هدف قرار می‌گیریم، کلیک می‌کنیم و سپس جهان را ادامه می‌دهیم
    await page.keyboard.press('Space');
    await waitForMission(page, (state) => state.paused);
    await placePlayer(page, 13, 3);
    await clickCell(page, 14, 3);
    await waitForMission(page, (state) => state.player.action?.type === 'execute');
    await page.keyboard.press('Space');
    await waitForMission(page, (state) => state.targetDone, 8_000);
    await expect(page.getByTestId('hud-objective-title')).toHaveText('استخراج از حصار ساحلی');
    expect((await readStoredSave(page)).profile.checkpoint).toEqual({
      missionId: 'baran-bandar',
      evidenceTaken: true,
      targetDone: true,
    });

    // استخراج از حصار ساحلی با کلیک روی خانهٔ استخراج
    await placePlayer(page, 1, 13);
    await clickCell(page, 1, 13);
    await expect(page.getByTestId('result')).toBeVisible({ timeout: 8_000 });

    // ارزیابی و تفکیک پاداش: بی‌صدا × ۱٫۵ + ۱۰۰ مدرک = ۴۷۵ اعتبار، ۱ اطلاعات، ۰ حرارت
    await expect(page.getByTestId('result-rating')).toHaveAttribute('data-rating', 'silent');
    await expect(page.getByTestId('result-rating-label')).toHaveText('بی‌صدا');
    await expect(page.getByTestId('result-stats')).toContainText('آلارم‌ها');
    await expect(page.getByTestId('result-evaluation')).toContainText('۳۷۵ اعتبار');
    await expect(page.getByTestId('result-evidence')).toContainText('۱۰۰');
    await expect(page.getByTestId('result-reward')).toContainText('۴۷۵');
    await expect(page.getByTestId('result-total-credits')).toHaveText('۴۷۵');
    await expect(page.getByTestId('result-total-intel')).toHaveText('۱');
    await expect(page.getByTestId('result-total-heat')).toHaveText('۰');
    await expect(page.getByTestId('result-total-fallen')).toHaveText('۰ نفر');

    const saved = await readStoredSave(page);
    expect(saved.version).toBe(2);
    expect(saved.profile.credits).toBe(475);
    expect(saved.profile.intel).toBe(1);
    expect(saved.profile.heat).toBe(0);
    expect(saved.profile.completedMissions).toEqual({ 'baran-bandar': 'silent' });
    expect(saved.profile.checkpoint).toBeNull();

    // بازگشت به هاب: نشان تکمیل، ارزیابی، دارایی‌ها و دکمهٔ تکرار
    await page.getByTestId('result-hub').click();
    await expect(page.getByTestId('hub')).toBeVisible();
    await expect(page.getByTestId('dossier-completed')).toContainText('تکمیل‌شده · بی‌صدا');
    await expect(page.getByTestId('mission-cta')).toHaveText('تکرار مأموریت');
    await expect(page.getByTestId('hub-credits')).toHaveText('۴۷۵');
    await expect(page.getByTestId('hub-intel')).toHaveText('۱');
    await expect(page.getByTestId('hub-heat')).toContainText('۰');
    await expect(page.getByTestId('hub-fallen')).toHaveText('۰ نفر');

    expect(errors).toEqual([]);
  });

  test('E2E-03 — دستگیری → جانشینی مأمور → ادامه از چک‌پوینت → reload', async ({ page }) => {
    const errors = collectRuntimeErrors(page);
    await enterMission(page);

    // ثبت چک‌پوینت با برداشتن دفتر کل
    await placePlayer(page, 13, 4);
    await clickCell(page, 13, 3);
    await waitForMission(page, (state) => state.evidenceTaken, 8_000);

    // قرار دادن بازیکن جلوی گارد دروازه تا دستگیری رخ دهد
    await placePlayer(page, 18, 3);
    const overlay = page.getByTestId('substitution-overlay');
    await expect(overlay).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('substitution-title')).toHaveText('مأمور کاوه از دست رفت.');
    await expect(page.getByTestId('substitution-replacement')).toHaveText('پرستو');
    await expect(page.getByTestId('substitution-fallen-count')).toHaveText('۱ نام');
    await expect(overlay.locator('[role="alertdialog"]')).toBeVisible();
    await expect(page.getByTestId('substitution-continue')).toBeFocused();

    const afterCapture = await readStoredSave(page);
    expect(afterCapture.profile.callsign).toBe('پرستو');
    expect(afterCapture.profile.fallenOperatives).toEqual(['کاوه']);
    expect(afterCapture.profile.checkpoint).toEqual({
      missionId: 'baran-bandar',
      evidenceTaken: true,
      targetDone: false,
    });

    // ادامه با مأمور تازه از چک‌پوینت (دفتر و کارت مصرف‌شده، گاردها ریست)
    await page.waitForTimeout(350);
    await page.getByTestId('substitution-continue').click();
    await waitForMission(
      page,
      (state) => state.status === 'running' && state.evidenceTaken && !state.targetDone,
    );
    await expect(page.getByTestId('hud-callsign')).toHaveText('پرستو');
    await expect(page.getByTestId('hud-objective-detail')).toContainText('دفتر کل برداشته شد');
    const resumed = await readMission(page);
    expect(resumed.target.active).toBe(true);
    expect(resumed.cardTaken).toBe(true);
    expect(resumed.player.pos).toEqual({ x: 1.5, y: 14.5 });
    expect(resumed.player.noisemakers).toBe(2);
    expect(resumed.interactables.find((item) => item.id === 'evidence')?.used).toBe(true);
    expect(resumed.interactables.find((item) => item.id === 'card')?.used).toBe(true);
    expect(resumed.guards.every((guard) => !guard.down)).toBe(true);
    expect(resumed.stats).toEqual({
      alarms: 0,
      fullDetections: 0,
      bodyFound: false,
      cameraTriggered: false,
    });

    // reload: ذخیره و یادبود و چک‌پوینت حفظ شده‌اند و دکمهٔ ادامه از هاب/بریفینگ کار می‌کند
    await page.reload();
    await waitForAppReady(page);
    await page.getByTestId('menu-start').click();
    await expect(page.getByTestId('hub')).toBeVisible();
    await expect(page.getByTestId('hub-callsign')).toHaveText('پرستو');
    await expect(page.getByTestId('hub-fallen')).toHaveText('۱ نفر');
    await expect(page.getByTestId('hub-checkpoint')).toBeVisible();
    await expect(page.getByTestId('mission-cta')).toHaveText('ادامه');

    await page.getByTestId('mission-cta').click();
    await expect(page.getByTestId('briefing-checkpoint')).toBeVisible();
    await expect(page.getByTestId('briefing-start')).toHaveText('ادامه از چک‌پوینت');
    await page.getByTestId('briefing-start').click();
    await expect(page.getByTestId('mission')).toBeVisible();
    await waitForMission(
      page,
      (state) => state.status === 'running' && state.evidenceTaken && !state.targetDone,
    );
    await expect(page.getByTestId('hud-callsign')).toHaveText('پرستو');
    const reloaded = await readMission(page);
    expect(reloaded.cardTaken).toBe(true);
    expect(reloaded.player.pos).toEqual({ x: 1.5, y: 14.5 });

    expect(errors).toEqual([]);
  });

  test('E2E-04 — چک‌پوینت مدرک در localStorage و ادامه پس از reload', async ({ page }) => {
    const errors = collectRuntimeErrors(page);
    await enterMission(page);

    await placePlayer(page, 13, 4);
    await clickCell(page, 13, 3);
    await waitForMission(page, (state) => state.evidenceTaken, 8_000);
    expect((await readStoredSave(page)).profile.checkpoint).toEqual({
      missionId: 'baran-bandar',
      evidenceTaken: true,
      targetDone: false,
    });

    await page.reload();
    await waitForAppReady(page);
    await page.getByTestId('menu-start').click();
    await expect(page.getByTestId('hub-checkpoint')).toContainText('دفتر کل برداشته شده');
    await expect(page.getByTestId('mission-cta')).toHaveText('ادامه');

    await page.getByTestId('mission-cta').click();
    await expect(page.getByTestId('briefing-checkpoint')).toContainText(
      'دفتر کل برداشته شده است',
    );
    await page.getByTestId('briefing-start').click();
    await expect(page.getByTestId('mission')).toBeVisible();
    await waitForMission(
      page,
      (state) => state.status === 'running' && state.evidenceTaken && !state.targetDone,
    );

    const resumed = await readMission(page);
    expect(resumed.player.pos).toEqual({ x: 1.5, y: 14.5 });
    expect(resumed.cardTaken).toBe(true);
    expect(resumed.interactables.filter((item) => item.used).map((item) => item.id).sort()).toEqual(
      ['card', 'evidence'],
    );
    await expect(page.getByTestId('hud-objective-detail')).toContainText('دفتر کل برداشته شد');
    await expect(page.getByTestId('hud-noisemakers')).toHaveText('۲');

    expect(errors).toEqual([]);
  });

  test('E2E-05 — مکث تاکتیکی: توقف جهان، پذیرش فرمان در مکث، ادامه و منوی توقف', async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    await enterMission(page);

    // Space → مکث تاکتیکی
    await page.keyboard.press('Space');
    await waitForMission(page, (state) => state.paused);
    await expect(page.getByTestId('hud-paused')).toBeVisible();
    await expect(page.getByTestId('hud-pause')).toHaveAttribute('aria-pressed', 'true');

    const frozen = await readMission(page);
    await page.waitForTimeout(350);
    const later = await readMission(page);
    expect(later.paused).toBe(true);
    expect(Math.abs(later.time - frozen.time)).toBeLessThan(0.001);

    // فرمان حرکت در مکث پذیرفته می‌شود ولی جهان جلو نمی‌رود
    await clickCell(page, 3, 14);
    await waitForMission(page, (state) => state.player.path.length > 0);
    const queued = await readMission(page);
    expect(queued.paused).toBe(true);
    expect(queued.player.path.length).toBeGreaterThan(0);
    expect(Math.abs(queued.time - frozen.time)).toBeLessThan(0.05);

    // Space → ادامه؛ فرمان حرکت اجرا می‌شود
    await page.keyboard.press('Space');
    await waitForMission(page, (state) => !state.paused);
    await expect(page.getByTestId('hud-paused')).toBeHidden();
    await waitForMission(
      page,
      (state) =>
        state.player.path.length === 0 &&
        Math.hypot(state.player.pos.x - 3.5, state.player.pos.y - 14.5) < 0.15,
      6_000,
    );
    await expect(page.getByTestId('hud-pause')).toHaveAttribute('aria-pressed', 'false');

    // Esc در نبود کار قابل لغو، منوی توقف را باز می‌کند و جهان را متوقف نگه می‌دارد
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-modal')).toBeVisible();
    await waitForMission(page, (state) => state.paused);
    await expect(page.getByTestId('pause-resume')).toBeVisible();
    await page.getByTestId('pause-resume').click();
    await expect(page.getByTestId('pause-modal')).toBeHidden();
    await waitForMission(page, (state) => !state.paused);
    await expect(page.getByTestId('hud-paused')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('E2E-06 — طعمهٔ صوتی: انتخاب، رد مقصد دور، کلیک ≤۵ خانه، فیوز ۰٫۶ ثانیه و واکنش گارد', async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    await enterMission(page);

    // بازیکن پشت گارد اسکله در محدودهٔ پرتاب (بدون دیده‌شدن)
    await placePlayer(page, 14, 11);
    await expect(page.getByTestId('hud-noisemakers')).toHaveText('۲');

    // ۱ → انتخاب طعمه
    await page.keyboard.press('1');
    await waitForMission(page, (state) => state.noisemakerSelected);
    await expect(page.getByTestId('hud-noisemaker')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('hud-prompt')).toContainText('طعمهٔ صوتی');

    // کلیک روی خانهٔ دورتر از ۵ خانه (۸،۱۱): رد می‌شود و شمارنده/انتخاب تغییر نمی‌کند
    await clickCell(page, 8, 11);
    await expect(page.getByTestId('toast')).toContainText('مقصد دورتر از برد طعمه است');
    const rejected = await readMission(page);
    expect(rejected.noisemakerSelected).toBe(true);
    expect(rejected.player.noisemakers).toBe(2);
    expect(rejected.pendingNoises).toHaveLength(0);

    // کلیک روی مقصد مجاز (۱۷،۱۱) در فاصلهٔ ۳ خانه از بازیکن
    await clickCell(page, 17, 11);
    await waitForMission(page, (state) => state.pendingNoises.length === 1);
    const observedAt = Date.now();
    const armed = await readMission(page);
    const remaining = armed.pendingNoises[0].triggerAt - armed.time;
    expect(remaining).toBeGreaterThan(0.25);
    expect(remaining).toBeLessThanOrEqual(0.6);
    expect(armed.player.noisemakers).toBe(1);
    expect(armed.noisemakerSelected).toBe(false);
    expect(armed.player.pos).toEqual({ x: 14.5, y: 11.5 });
    await expect(page.getByTestId('hud-noisemakers')).toHaveText('۱', { timeout: 2_000 });

    // پس از فیوز ۰٫۶ ثانیه: انفجار صوتی و واکنش گارد اسکله (INVESTIGATE با محرک صدا)
    await waitForMission(
      page,
      (state) =>
        state.pendingNoises.length === 0 &&
        state.noiseBursts.some((burst) => burst.kind === 'noisemaker') &&
        state.guards.some(
          (guard) => guard.id === 'guard-dock' && guard.mode === 'INVESTIGATE' && guard.stimulusKind === 'noise',
        ),
      5_000,
    );
    // زمان دیوارساعتی شامل تأخیر poll و ارزیابی صفحه است؛ خود فیوز در وضعیت شبیه‌سازی ۰٫۶ ثانیه است.
    const elapsed = Date.now() - observedAt;
    expect(elapsed).toBeGreaterThan(250);
    expect(elapsed).toBeLessThan(3_500);

    const reacted = await readMission(page);
    const guard = reacted.guards.find((entry) => entry.id === 'guard-dock');
    expect(guard?.mode).toBe('INVESTIGATE');
    expect(guard?.stimulusKind).toBe('noise');
    expect(reacted.player.noisemakers).toBe(1);
    expect(reacted.alarmCount).toBe(0);
    expect(reacted.status).toBe('running');
    await expect(page.getByTestId('hud-noisemakers')).toHaveText('۱');
    await expect(page.getByTestId('hud-noisemaker')).toHaveAttribute('aria-pressed', 'false');

    expect(errors).toEqual([]);
  });

  test('E2E-07 — ذخیرهٔ خراب: بارگذاری بدون کرش، جایگزینی با ذخیرهٔ تازه و هاب سالم', async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    await page.addInitScript(() => {
      try {
        if (!window.sessionStorage.getItem('misaq-corrupt-injected')) {
          window.sessionStorage.setItem('misaq-corrupt-injected', '1');
          window.localStorage.setItem('misaq.save', '{broken-json');
        }
      } catch {
        // اگر حافظهٔ مرورگر در دسترس نبود، خود تست بارگذاری عادی را می‌سنجد
      }
    });

    await page.goto('/');
    await waitForAppReady(page);

    const save = await readStoredSave(page);
    expect(save.version).toBe(2);
    expect(save.profile.credits).toBe(0);
    expect(save.profile.intel).toBe(0);
    expect(save.profile.heat).toBe(0);
    expect(save.profile.checkpoint).toBeNull();
    expect(save.profile.unlockedDossiers).toEqual([9]);

    await page.getByTestId('menu-start').click();
    await expect(page.getByTestId('hub')).toBeVisible();
    await expect(page.getByTestId('hub-credits')).toHaveText('۰');
    await expect(page.getByTestId('mission-cta')).toHaveText('شروع');
    await expect(page.getByTestId('dossier-9')).toHaveAttribute('data-active', 'true');

    expect(errors).toEqual([]);
  });

  test('E2E-08 — قفل پرونده‌ها، مودال‌های راهنما/تنظیمات و بدون خطای کنسول', async ({ page }) => {
    const errors = collectRuntimeErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    // مودال راهنما: نقش dialog، فوکوس داخل، بستن با Esc
    await page.getByTestId('menu-guide').click();
    const guide = page.getByTestId('guide-modal');
    await expect(guide).toBeVisible();
    await expect(guide).toHaveAttribute('role', 'dialog');
    await expect(guide).toHaveAttribute('aria-modal', 'true');
    await expect(guide).toContainText('راهنمای عملیات');
    await expect(guide).toContainText('مکث تاکتیکی');
    const focusInsideGuide = await guide.evaluate((node) => node.contains(document.activeElement));
    expect(focusInsideGuide).toBe(true);
    await page.keyboard.press('Escape');
    await expect(guide).toBeHidden();

    // مودال تنظیمات: کلید صدا نقش switch دارد و وضعیتش عوض می‌شود
    await page.getByTestId('menu-settings').click();
    const settings = page.getByTestId('settings-modal');
    await expect(settings).toBeVisible();
    await expect(settings).toContainText('تنظیمات بازی');
    const soundToggle = page.getByTestId('sound-toggle');
    await expect(soundToggle).toHaveAttribute('role', 'switch');
    await expect(soundToggle).toHaveAttribute('aria-checked', 'true');
    await soundToggle.click();
    await expect(soundToggle).toHaveAttribute('aria-checked', 'false');
    await soundToggle.click();
    await expect(soundToggle).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('modal-close').click();
    await expect(settings).toBeHidden();

    // هاب: هشت پروندهٔ قفل غیرفعال‌اند و فقط ردهٔ ۹ قابل ورود است
    await page.getByTestId('menu-start').click();
    await expect(page.getByTestId('hub')).toBeVisible();
    for (let rank = 1; rank <= 8; rank += 1) {
      const locked = page.getByTestId(`dossier-${rank}`);
      await expect(locked).toBeDisabled();
      await expect(locked).toContainText('در دسترس نیست');
    }
    await expect(page.getByTestId('dossier-9')).toHaveAttribute('data-active', 'true');
    await expect(page.locator('.dossier-row--locked')).toHaveCount(8);

    // باز کردن راهنما از هاب نیز کار می‌کند و بستن آن به هاب برمی‌گردد
    await page.getByTestId('hub-guide').click();
    const hubGuide = page.getByTestId('guide-modal');
    await expect(hubGuide).toBeVisible();
    await page.getByTestId('modal-close').click();
    await expect(hubGuide).toBeHidden();
    await expect(page.getByTestId('hub')).toBeVisible();

    expect(errors).toEqual([]);
  });
});
