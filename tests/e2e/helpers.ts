import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { MissionState } from '../../src/sim/types';

/** جمع‌آوری خطاهای اجرایی صفحه/کنسول (هشدارهای WebGL نادیده گرفته می‌شوند؛ فقط error). */
export function collectRuntimeErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

/** انتظار برای بالا آمدن بوم Phaser و منوی اصلی. */
export async function waitForAppReady(page: Page): Promise<void> {
  await expect(page.getByTestId('game-host')).toHaveAttribute('data-ready', 'true', {
    timeout: 20_000,
  });
  await expect(page.getByTestId('main-menu')).toBeVisible();
}

/** منوی اصلی → هاب → بریفینگ → شروع عملیات و انتظار برای وضعیت آمادهٔ صحنه. */
export async function enterMission(page: Page): Promise<void> {
  await page.goto('/');
  await waitForAppReady(page);
  await page.getByTestId('menu-start').click();
  await expect(page.getByTestId('hub')).toBeVisible();
  await page.getByTestId('mission-cta').click();
  await expect(page.getByTestId('briefing')).toBeVisible();
  await page.getByTestId('briefing-start').click();
  await expect(page.getByTestId('mission')).toBeVisible();
  await waitForMission(page, (state) => state.status === 'running');
}

/** انتظار برای رسیدن وضعیت شبیه‌سازی (از قلاب فقط-توسعه) به شرط دلخواه. */
export async function waitForMission(
  page: Page,
  predicate: (state: MissionState) => boolean,
  timeout = 12_000,
): Promise<void> {
  await expect
    .poll(
      async () => {
        const state = await page.evaluate(() => window.__misaq?.getState() ?? null);
        return state ? predicate(state as MissionState) : false;
      },
      { timeout, intervals: [40, 60, 80, 100, 150, 200] },
    )
    .toBe(true);
}

/** خواندن کپی وضعیت شبیه‌سازی از قلاب تست. */
export async function readMission(page: Page): Promise<MissionState> {
  return page.evaluate(() => {
    const state = window.__misaq?.getState();
    if (!state) throw new Error('وضعیت مأموریت هنوز آماده نیست');
    return state;
  });
}

/** کلیک واقعی ماوس روی مرکز خانهٔ شبکه در بوم. */
export async function clickCell(page: Page, col: number, row: number): Promise<void> {
  const point = await page.evaluate(
    ([c, r]) => {
      const api = window.__misaq;
      if (!api) throw new Error('قلاب تست آماده نیست');
      return api.cellToClient(c, r);
    },
    [col, row] as const,
  );
  await page.mouse.move(point.x, point.y);
  await page.mouse.click(point.x, point.y);
}

/** جابه‌جایی مستقیم بازیکن برای چیدمان سناریوی تست (فقط از طریق قلاب دیباگ). */
export async function placePlayer(page: Page, col: number, row: number): Promise<void> {
  const placed = await page.evaluate(
    ([c, r]) => window.__misaq?.placePlayer(c, r) ?? false,
    [col, row] as const,
  );
  expect(placed).toBe(true);
}

export interface StoredSave {
  version: number;
  profile: {
    callsign: string | null;
    credits: number;
    intel: number;
    heat: number;
    fallenOperatives: string[];
    unlockedDossiers: number[];
    completedMissions: Record<string, string>;
    checkpoint: { missionId: string; evidenceTaken: boolean; targetDone: boolean } | null;
  };
}

/** خواندن مستقیم ذخیرهٔ محلی از مرورگر. */
export async function readStoredSave(page: Page): Promise<StoredSave> {
  return page.evaluate(() => {
    const raw = window.localStorage.getItem('misaq.save');
    if (!raw) throw new Error('ذخیرهٔ محلی وجود ندارد');
    return JSON.parse(raw) as StoredSave;
  });
}
