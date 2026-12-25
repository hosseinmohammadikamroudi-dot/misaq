import { defineConfig, devices } from '@playwright/test';

const BASE_URL = 'http://127.0.0.1:5173';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // بارگذاری کامل بوم Phaser با WebGL نرم‌افزاری در فایرفاکس سنگین است (نخستین تست سرد تا ~۸۰ ثانیه)؛
  // مهلت ۱۲۰ ثانیه‌ای از کندی محیط تست جلوگیری می‌کند، نه از انتظار بی‌مورد.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  // یک کارگر: با چند بوم WebGL نرم‌افزاری هم‌زمان، نرخ فریم افت می‌کند و گام شبیه‌سازی
  // (سقف ۵۰ میلی‌ثانیه در هر فریم) از ساعت دیواری عقب می‌ماند و تست‌ها بی‌دلیل کند می‌شوند.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    locale: 'fa-IR',
    trace: 'on-first-retry',
  },
  projects: [
    {
      // مرورگر تست دود: فایرفاکس (Chromium در شبکهٔ فعلی قابل دانلود نبود؛ در CI افزوده می‌شود).
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        viewport: { width: 1366, height: 768 },
      },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
