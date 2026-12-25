import { expect, test } from '@playwright/test';
import { collectRuntimeErrors } from './helpers';

test.describe('اسکلت فاز ۰/۱', () => {
  test('E2E-00 — صفحهٔ فارسی راست‌به‌چپ، منو، بوت Phaser، فونت، ذخیرهٔ نسخهٔ ۲، راهنما و resize', async ({
    page,
  }) => {
    const runtimeErrors = collectRuntimeErrors(page);

    await page.goto('/');

    // هویت صفحه و RTL
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page).toHaveTitle(/میثاق/);

    // منوی اصلی
    await expect(page.getByRole('heading', { level: 1, name: 'میثاق' })).toBeVisible();
    await expect(page.getByText('فهرست صدر تا ذیل').first()).toBeVisible();
    await expect(page.getByTestId('menu-start')).toBeVisible();
    await expect(page.getByTestId('menu-guide')).toBeVisible();
    await expect(page.getByTestId('menu-settings')).toBeVisible();

    // بوم Phaser باید راه‌اندازی شود و صحنهٔ Boot آماده باشد
    const host = page.getByTestId('game-host');
    await expect(host).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
    const canvas = host.locator('canvas');
    await expect(canvas).toHaveCount(1);
    const box = await canvas.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(300);
    expect(box?.height ?? 0).toBeGreaterThan(300);

    // فونت وزیرمتن باید بارگذاری شده باشد
    const fontLoaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('16px Vazirmatn') && document.fonts.check('900 32px Vazirmatn');
    });
    expect(fontLoaded).toBe(true);

    // ذخیرهٔ محلی در نخستین اجرا با نسخهٔ ۲ و چک‌پوینت خالی ساخته می‌شود
    const rawSave = await page.evaluate(() => window.localStorage.getItem('misaq.save'));
    expect(rawSave).toBeTruthy();
    const save = JSON.parse(rawSave ?? '{}') as {
      version?: number;
      profile?: {
        unlockedDossiers?: number[];
        checkpoint?: unknown;
        callsign?: string;
      };
    };
    expect(save.version).toBe(2);
    expect(save.profile?.unlockedDossiers).toEqual([9]);
    expect(save.profile?.checkpoint).toBeNull();
    expect(save.profile?.callsign).toBe('کاوه');

    // راهنما به‌صورت مودال دسترسی‌پذیر باز و بسته می‌شود
    await page.getByTestId('menu-guide').click();
    const guide = page.getByTestId('guide-modal');
    await expect(guide).toBeVisible();
    await expect(guide).toHaveAttribute('role', 'dialog');
    await expect(guide).toContainText('راهنمای عملیات');
    await page.getByTestId('modal-close').click();
    await expect(guide).toBeHidden();

    // تغییر اندازهٔ پنجره نباید خطا بدهد و بوم باید هم‌اندازه بماند
    await page.setViewportSize({ width: 1024, height: 700 });
    await expect
      .poll(async () => {
        const resized = await canvas.boundingBox();
        return resized ? Math.round(resized.width) : 0;
      })
      .toBe(1024);

    expect(runtimeErrors).toEqual([]);
  });
});
