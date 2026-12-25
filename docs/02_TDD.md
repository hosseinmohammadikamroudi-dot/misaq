# میثاق — سند فنی (TDD)

| | |
|---|---|
| **نسخه** | 1.1 |
| **تاریخ** | 2026-12-25 |
| **وضعیت** | فاز ۰ و ۱ پیاده‌سازی و تست شدند؛ بخش‌های ۴ و ۵ مرجع تاریخی طرح‌اند و ساختار نهایی در ۵.۵ ثبت شده است |
| **مراجع** | [GDD](00_GDD.md) · [طرح پروتوتایپ](01_Prototype_Plan.md) · [طرح تست](03_Test_Plan.md) |

---

## ۱. هدف و قیود

سند فنی مشخص می‌کند «میثاق» چگونه ساخته می‌شود: پشتهٔ فناوری، معماری لایه‌ها، قراردادهای داده، الگوهای یکپارچگی Phaser/React و تصمیم‌های ثبت‌شده. قیود ثابت پروژه:

- **وب‌نیتیو و خروجی استاتیک:** بدون سرور، بدون بک‌اند؛ خروجی `dist/` باید روی میزبانی زیرمسیر (مثلاً itch.io یا GitHub Pages) با مسیرهای نسبی کار کند.
- **توسعهٔ انفرادی:** حداقل اجزای متحرک؛ هر لایه‌ای که به مرورگر وابسته نیست باید در Node تست‌پذیر باشد.
- **فارسی و RTL:** زبان پیش‌فرض و تنها زبان رابط نسخهٔ ۰/۱ فارسی است.
- **منطق بازی مستقل از موتور:** قواعد مخفی‌کاری، هوش مصنوعی گاردها، صدا، دید و اقتصاد در `src/sim/*` و `src/core/*` می‌مانند و هیچ وابستگی به Phaser یا React ندارند. Phaser فقط نمایش و ورودی است؛ React فقط DOM/HUD.

---

## ۲. پشتهٔ فناوری

نسخه‌های نصب‌شده در فاز ۰ (قفل‌شده در `package-lock.json`):

| لایه | فناوری | نسخه | نقش |
|---|---|---|---|
| زبان | TypeScript | 7.1.2 | `strict`، `verbatimModuleSyntax`، بدون `any` ضمنی |
| بیلد و سرور توسعه | Vite + `@vitejs/plugin-react` | 8.4.6 / 6.4.0 | بیلد استاتیک، HMR، `base: './'` |
| موتور بازی | Phaser | 4.3.0 | رندر ایزومتریک روی Canvas/WebGL، صحنه‌ها، دوربین |
| رابط DOM | React + React DOM | 19.3.1 | منو، هاب، HUD، نتیجه، ذخیره‌محور |
| وضعیت رابط | Zustand | 5.1.1 | استور کوچک اعلان‌ها و وضعیت UI |
| فونت | `@fontsource/vazirmatn` | 5.3.1 | وزیرمتن ۴۰۰/۵۰۰/۷۰۰/۹۰۰ (زیرمجموعهٔ عربی/فارسی + لاتین) |
| تست واحد | Vitest | 5.1.2 | محیط Node، بدون jsdom برای منطق خالص |
| تست انتها‌به‌انتها | Playwright | 1.66.1 | مرورگر واقعی، `webServer` روی پورت ۵۱۷۳ |
| زمان اجرا | Node.js / npm | 22.24.0 / 10.9.9 | `engines.node >= 22` |

**تصمیم‌های ثبت‌شده (ADR خلاصه):**

1. **وب‌نیتیو به‌جای موتور دسکتاپ (Godot):** الزام «بازی وب» و توسعهٔ انفرادی؛ نبود Godot در محیط و وجود Node. مزیت: استقرار فوری با لینک. هزینه: حجم Phaser در بستهٔ JS و نیاز به مراقبت در ناوبری کیبورد/فوکوس.
2. **Phaser + React به‌جای همه‌چیز در Phaser یا همه‌چیز در DOM:** صحنه و جهان روی بوم Phaser؛ منو/هاب/HUD/دیالوگ با React و CSS (RTL، دسترسی‌پذیری، فونت). ارتباط فقط از طریق `EventBus` تایپ‌شده و APIهای خالص.
3. **Zustand به‌جای Context/Redux:** استور تکی و سبک برای توست و بعدها وضعیت هاب/HUD؛ بدون Provider boilerplate.
4. **Vitest با محیط Node:** منطق `sim` و `save` نباید به DOM وابسته باشد؛ سرعت اجرا و سادگی. رفتار مرورگر با Playwright پوشش داده می‌شود.
5. **پالت و هویت در `constants.ts`:** اعداد رنگ برای Phaser (`0x...`) و معادل CSS در `tokens.css`؛ تک‌منبع‌بودن معنایی و ارجاع متقابل در هر دو فایل.

---

## ۳. معماری

### ۳.۱ لایه‌ها و قاعدهٔ وابستگی

```
┌───────────────────────────────────────────────────────────────┐
│  لایهٔ ارائه (مرورگر)                                          │
│  React DOM: App / MainMenu / Toast / (فاز ۱: Hub, HUD, ...)    │
│  Phaser: PhaserHost → createGame → BootScene (فاز ۱: Mission) │
└───────────────┬───────────────────────────────┬───────────────┘
                │ appEvents (رویداد تایپ‌شده)     │ فرمان/وضعیت
┌───────────────▼───────────────┐ ┌─────────────▼───────────────┐
│  core/                        │ │  game/                      │
│  constants · eventBus · store │ │  createGame · PhaserHost     │
│  save/saveManager             │ │  scenes/*                    │
└───────────────┬───────────────┘ └─────────────┬───────────────┘
                │                               │ فقط خواندن وضعیت/ورودی
┌───────────────▼───────────────────────────────▼───────────────┐
│  sim/ — منطق خالص و مستقل (بدون Phaser/React/DOM)               │
│  فاز ۰: iso.ts  ·  فاز ۱: grid, pathfinding, los, noise, ...   │
└───────────────────────────────────────────────────────────────┘
```

**قواعد سخت:**

- `src/sim/**` نباید از `phaser`، `react`، `zustand` یا API مرورگر (به‌جز چیزهای خالص) import کند. همهٔ تصادفی‌بودن‌ها در آینده با seed یا تابع تزریقی کنترل می‌شوند.
- `src/game/**` وضعیت معتبر `sim` را می‌خواند و رسم می‌کند؛ قواعد را دوباره پیاده نمی‌کند.
- `src/app/**` هرگز مستقیم با نمونهٔ `Phaser.Game` حرف نمی‌زند؛ فقط `appEvents` یا قراردادهای آیندهٔ `core`.
- `saveManager` تنها ماژولی است که `localStorage` را می‌بیند؛ بقیه از طریق API آن یا تزریق `StorageLike`.

### ۳.۲ ساختار پوشه‌ها (فاز ۰ + مقصد فاز ۱)

```
├── index.html                  # lang=fa dir=rtl، عنوان، favicon
├── public/favicon.svg          # نشان لوزی میثاق
├── src/
│   ├── main.tsx                # ورود React + فونت‌ها + CSS
│   ├── core/
│   │   ├── constants.ts        # نام‌ها، نسخه، برچسب فاز، پالت عددی
│   │   ├── eventBus.ts         # TypedEventBus + appEvents
│   │   └── appStore.ts         # Zustand: toast
│   ├── app/
│   │   ├── App.tsx             # ensureSave، پل رویداد، چیدمان
│   │   ├── components/Toast.tsx
│   │   ├── screens/MainMenu.tsx # (فاز ۱: HubScreen, ResultScreen, ...)
│   │   └── styles/{tokens,global}.css
│   ├── game/
│   │   ├── PhaserHost.tsx      # میزبان بوم و چرخهٔ عمر
│   │   ├── createGame.ts       # پیکربندی Phaser
│   │   └── scenes/BootScene.ts # (فاز ۱: MissionScene.ts)
│   ├── save/saveManager.ts     # ذخیرهٔ JSON نسخه‌دار
│   └── sim/
│       ├── iso.ts              # ریاضیات ایزومتریک ۲:۱
│       └── (فاز ۱) grid.ts, pathfinding.ts, los.ts, noise.ts,
│                   guard.ts, mission.ts, operative.ts, economy.ts
├── src/data/                   # (فاز ۱) missions/baran-bandar.json, balance.json
├── tests/
│   ├── unit/                   # Vitest: iso, saveManager, eventBus, ...
│   └── e2e/smoke.spec.ts       # Playwright
├── docs/                       # همین اسناد
├── vite.config.ts, tsconfig.json, playwright.config.ts, package.json
```

### ۳.۳ پیکربندی TypeScript و Vite

- `tsconfig.json`: `target ES2022`، `module ESNext`، `moduleResolution bundler`، `jsx react-jsx`، `strict`، `noUnusedLocals`، `noUnusedParameters`، `noFallthroughCasesInSwitch`، `verbatimModuleSyntax` (الزام `import type` برای نوع‌ها)، `types: ["vite/client", "node"]`، `include: ["src", "tests", vite.config.ts, playwright.config.ts]`. `skipLibCheck: true` به‌دلیل حجم تایپ‌های Phaser.
- `vite.config.ts`: `base: './'` برای زیرمسیر؛ سرور توسعه `127.0.0.1:5173` با `strictPort`؛ پیش‌نمایش `127.0.0.1:4173`؛ بیلد `target es2022`، بدون sourcemap، `chunkSizeWarningLimit: 2000` (حجم Phaser)؛ بلوک `test` برای Vitest (`environment: 'node'`, `include: tests/unit/**/*.test.ts`).
- اسکریپت‌ها: `dev`, `build` (`tsc --noEmit && vite build`), `preview`, `typecheck`, `test`, `test:watch`, `test:e2e`.

---

## ۴. ماژول‌های فاز ۰ (پیاده‌شده)

### ۴.۱ `core/constants.ts`

نام فارسی «میثاق»، زیرعنوان «فهرست صدر تا ذیل»، شعار «ما باشیم یا نباشیم، میثاق می‌ماند.»، `APP_VERSION = '0.0.1'`، `PHASE_LABEL_FA` و `PALETTE` (اعداد ۲۴بیتی برای Phaser). معادل CSS در `tokens.css`.

### ۴.۲ `core/eventBus.ts`

```ts
export class TypedEventBus<Events> {
  on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void;
  off<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): void;
  emit<K extends keyof Events>(event: K, payload: Events[K]): void;
  clear(): void;
}
export type AppEvents = {
  'app:notice': { message: string };                 // منو → توست
  'game:boot-ready': { width: number; height: number }; // Phaser → React
};
export const appEvents: TypedEventBus<AppEvents>;
```

- `emit` روی کپیِ مجموعهٔ شنونده‌ها پیمایش می‌کند تا حذف/افزودن در میانهٔ ارسال، شنونده‌های دیگر همان ارسال را قطع نکند.
- `on` تابع لغو برمی‌گرداند؛ لغو دوباره بی‌اثر است.
- رویدادهای فاز ۱ پیشنهادی: `hub:open`, `mission:start`, `mission:complete`, `operative:fallen`, `toast` (یا همان `app:notice`).

### ۴.۳ `core/appStore.ts`

استور Zustand: `toast: string | null`، `toastSeq: number`، `showToast(message)` (افزایش seq برای restart انیمیشن)، `clearToast()`.

### ۴.۴ `sim/iso.ts` — ریاضیات ایزومتریک ۲:۱

قرارداد: `gridToIso(col, row, w=64, h=32)` با `x=(col−row)·w/2` و `y=(col+row)·h/2`؛ `isoToGrid` معکوس دقیق؛ `pickIsoTile` کف‌گیری شبکه؛ `tileCenter` مرکز بصری خانه؛ `isoDiamondAt` چهار گوشهٔ لوزی خانه (بالا، راست، پایین، چپ)؛ `isoDiamond(cx, cy, w, h)` لوزی با مرکز دلخواه؛ `isoDepth(col,row)=col+row` کلید مرتب‌سازی عمق (بزرگ‌تر = جلوتر).

- کاشی منطقی ۶۴×۳۲ (پیش‌فرض)؛ در صحنهٔ بازی فاز ۱ با ضریب ۱٫۵ یعنی ۹۶×۴۸ رندر می‌شود.
- تست‌ها: جهت‌های اصلی، اندازهٔ سفارشی، رفت‌وبرگشت دقیق (اعشاری/منفی)، مراکز و انتخاب خانه، عمق و لوزی آزاد.

### ۴.۵ `save/saveManager.ts` — ذخیرهٔ نسخه‌دار

```ts
export const SAVE_KEY = 'misaq.save';
export const SAVE_VERSION = 2;
export const MISSION_RATINGS = ['silent', 'clean', 'bloody'] as const;

export interface MissionCheckpoint {
  missionId: string;
  evidenceTaken: true;
  targetDone: boolean;
}
export interface PlayerProfile {
  callsign: string | null;                 // نام رمزی مأمور فعال
  credits: number; intel: number; heat: number;  // ≥ 0
  fallenOperatives: string[];              // یادبود سلول
  unlockedDossiers: number[];              // رده‌های ۱..۹ بازشده (شروع: [9])
  completedMissions: Record<string, MissionRating>;
  checkpoint: MissionCheckpoint | null;    // فاز ۱: چک‌پوینت میانی
}
export interface SaveData {
  version: number; createdAt: string; updatedAt: string; profile: PlayerProfile;
}
```

- API: `createSave(now)`، `loadSave(storage?, key?)`، `writeSave(save, storage?, key?, now?)`، `removeSave`، `ensureSave`، `migrateSave(raw)`، `isValidSaveData(value)`.
- `StorageLike` تزریق‌پذیر است؛ `defaultStorage()` در صورت نبود `localStorage` یا دسترسی ممنوع `null` می‌دهد و هرگز throw نمی‌کند.
- **اعتبارسنجی:** null نبودن رکورد، نسخهٔ پشتیبانی‌شده (۲ یا مهاجرت‌پذیر ۱)، رشته‌بودن `createdAt/updatedAt`، `callsign` رشته یا null، `credits/intel/heat` عدد متناهی ≥ ۰، آرایهٔ رشته‌ای `fallenOperatives`، آرایهٔ اعداد صحیح ۱..۹ برای `unlockedDossiers`، مقادیر `completedMissions` فقط از سه رتبهٔ مجاز، و `checkpoint` یا `null` یا شیء معتبر با `missionId` رشته‌ای، `evidenceTaken === true` و `targetDone` بولی.
- **نوشتن:** `writeSave` کپی عمیقِ سطح‌دوم (آرایه‌ها و مپ مأموریت‌ها) می‌سازد، `version` جاری و `updatedAt` را می‌نشاند، سپس `JSON.stringify` می‌کند؛ خطای حافظه (سهمیه/غیرفعال) بلعیده می‌شود و نسخهٔ نرمال‌شده برگردانده می‌شود.
- **مهاجرت (پیاده‌شده):** `migrateSave` ذخیرهٔ نسخهٔ ۱ را با حفظ همهٔ فیلدها به نسخهٔ ۲ می‌برد و `checkpoint: null` می‌افزاید؛ ذخیرهٔ نسخهٔ ۲ معتبر بدون تغییر عبور می‌کند؛ نسخهٔ ناشناخته یا نسخهٔ ۱ خراب `null` می‌شود. `loadSave` بدون تغییر باقی مانده است.
- **`ensureSave`:** اگر خواندن معتبر بود همان را برمی‌گرداند؛ در غیر این صورت (نبود، JSON خراب، ساختار نامعتبر) ذخیرهٔ تازه می‌سازد و می‌نویسد؛ ذخیرهٔ نسخهٔ ۱ موجود را مهاجرت می‌دهد.
- **تست‌ها (۲۱ مورد):** ساخت پیش‌فرض و قفل ردهٔ ۹، نوشتن/خواندن و به‌روزرسانی `updatedAt`، حفظ تغییرات پروفایل، کپی‌بودن داده، حافظهٔ null، JSON نامعتبر، ساختار ناقص، مقادیر منفی/غیرعددی، نسخهٔ ناشناخته/جدیدتر، رتبهٔ نامعتبر، عبور نسخهٔ درست، چک‌پوینت معتبر/نامعتبر، مهاجرت ۱→۲ (سالم، بارگذاری از حافظه، نسخهٔ ۱ خراب)، `ensureSave` (ساخت/بازخوانی/جایگزینی خراب) و `removeSave`.

### ۴.۶ `game/createGame.ts` و `PhaserHost.tsx`

- پیکربندی: `type: Phaser.AUTO`، `parent: HTMLElement`، ابعاد اولیه از `clientWidth/Height` والد، `backgroundColor: '#0b0d12'`، `banner: false`، `audio: { noAudio: true }`، `input: false` (فاز ۰ ورودی بازی ندارد)، `scale: { mode: RESIZE, autoCenter: NO_CENTER, width, height, expandParent: false }`، `render: { antialias: true, pixelArt: false }`، `scene: [BootScene]`.
- `PhaserHost` یک `<div class="game-host" data-testid="game-host">` تمام‌صفحه است با `aria-hidden="true"`.
- چرخهٔ عمر: در `useEffect`، **پیش از** `createGame` شنوندهٔ `game:boot-ready` ثبت می‌شود (تا رویداد همگام از دست نرود)؛ با رسیدن رویداد `data-ready="true"` می‌شود. پاک‌سازی: لغو اشتراک، `game.destroy(true)`، `setReady(false)`.
- سازگاری با `StrictMode` (فقط توسعه): افکت دو بار اجرا می‌شود؛ نمونهٔ اول کامل تخریب و نمونهٔ دوم سالم ساخته می‌شود. تست دود روی Vite dev همین حالت را پوشش می‌دهد. ساخت `new Phaser.Game` در این نسخهٔ Phaser به‌صورت داخلی بوت را در ریزتسک/فریم بعدی انجام می‌دهد؛ اگر در آینده بوت همگام شد، باید حذف/ساخت به فریم بعد موکول شود.

### ۴.۷ `game/scenes/BootScene.ts` — پس‌زمینهٔ فاز ۰

- پس‌زمینهٔ نفیس بدون گیم‌پلی: پرکردن ذغالی، دو هالهٔ شعاعی (فیروزه‌ای دور، سرخ نزدیک)، شبکهٔ ایزومتریک ۹×۹ خانه با `isoDiamondAt` حول خانهٔ مرکزی، حلقهٔ لوزی‌های سرخ در شعاع ۳ و خانه‌های پراکندهٔ فیروزه‌ای/کهربایی با هش تابعی (بدون تصادفی‌بودن اجرا).
- نشان میثاق روی مرکز شبکه (خانهٔ (۰،۰) دقیقاً پشت نشان است): لوزی‌های تودرتوی فیروزه‌ای/سرخ/استخوانی + هستهٔ سرخ + مدار ۹ گره‌ای بیضوی؛ گرهٔ نخست (بالا) = صدر با رنگ سرخ و هاله، گرهٔ آخر = ذیل با فیروزه‌ای روشن.
- چیدمان پاسخ‌گو: در عرض ≥ ۸۶۰ پیکسل نشان در ۳۰٪ عرض و ۵۰٪ ارتفاع (سمت چپ، مقابل منوی راست)؛ در عرض کمتر، مرکز افقی و ۲۴٪ ارتفاع (بالای منوی پایین‌صفحه). شعاع مؤثر با `clamp(min(w,h)·0.2, 96, 176)`.
- انیمیشن: تپش آلفای نشان با `sin(time/1400)` در `update`؛ اگر `prefers-reduced-motion: reduce` باشد، ثابت می‌ماند.
- رویدادها: `create` پس از اولین رسم `game:boot-ready` را با ابعاد `scale` منتشر می‌کند. `scale.on(RESIZE)` برای رسم مجدد؛ در `SHUTDOWN` شنوندهٔ `scale` حذف می‌شود (جلوگیری از نشتی بین mountها).
- نکات Phaser 4.3: برای مسیرهای بسته از `beginPath/moveTo/lineTo/closePath` و `fillPath/strokePath` استفاده شده است (نه `strokePoints` با آرایهٔ `{x,y}`؛ در v4 نوع `Vector2[]` انتظار می‌رود). گرادیان شعاعی با `fillRadialGradient(x, y, r0, r1, stops)` سپس `fillCircle`. مرجع: `node_modules/phaser/skills/*/SKILL.md` و `types/phaser.d.ts`.

### ۴.۸ لایهٔ React

- `main.tsx`: بارگذاری CSS فونت‌های ۴۰۰/۵۰۰/۷۰۰/۹۰۰ وزیرمتن، `tokens.css`، `global.css`؛ `createRoot(...).render(<StrictMode><App /></StrictMode>)`.
- `App.tsx`: `ensureSave()` در mount؛ اشتراک `app:notice` → `showToast`؛ ساختار: `<PhaserHost />` + `.app__shade` (سایهٔ گرادیانی از راست برای خوانایی منو و آزادگذاشتن سمت چپ/نشان) + `.app__ui` با `MainMenu` + `<Toast />`.
- `MainMenu.tsx`: `h1` «میثاق»، زیرعنوان، شعار، سه دکمهٔ `menu-start` (اصلی/سرخ)، `menu-guide`، `menu-settings` با شماره‌های فارسی ۰۱–۰۳ و راهنمای کوتاه؛ کلیک هر دکمه `appEvents.emit('app:notice', …)` با پیام «در فاز ۱ فعال می‌شود» (برای شروع: اشاره به پروتوتایپ «باران بندر»). پابرگ: «فاز ۰ — بنیان‌گذاری · نسخهٔ 0.0.1».
- `Toast.tsx`: `role="status"`، `aria-live="polite"`، `data-testid="toast"`؛ بستن خودکار پس از ۳٫۵ ثانیه؛ `key={toastSeq}` برای تکرار انیمیشن ورود.
- **CSS:** توکن‌ها (`--c-*`, `--fs-*`, `--space-*`, `--ease-out`, `--z-*`)؛ چیدمان RTL با `inline-size`/`inset-inline`؛ منو سمت راست در دسکتاپ (چون `dir=rtl` و `justify-content: flex-start` = راست)؛ در `max-width: 860px` منو پایین‌صفحه و تمام‌عرض با سایهٔ عمودی. فاصلهٔ حروف (letter-spacing) روی متن فارسی اعمال نمی‌شود. `prefers-reduced-motion` انیمیشن/ترنزیشن‌ها را خنثی می‌کند. رنگ‌ها همه از پالت مصوب.

---

## ۵. طرح فاز ۱ (پروتوتایپ «باران بندر»)

طرح کامل در `01_Prototype_Plan.md`؛ این بخش نگاشت فنی آن است.

### ۵.۱ ماژول‌های `sim` و قراردادها

| ماژول | مسئولیت | API پیشنهادی (نمونه) |
|---|---|---|
| `grid.ts` | نقشهٔ ۲۴×۱۶، انواع خانه، همسایه‌ها، هزینهٔ عبور، دیوار/در | `Grid`, `TileKind`, `isWalkable`, `neighbors8`, `setDoorOpen` |
| `pathfinding.ts` | A* هشت‌جهته با ممنوعیت برش گوشه؛ مسیر برای بازیکن و گاردها | `findPath(grid, from, to, opts): Cell[]` |
| `los.ts` | خط دید شبکه‌ای (Bresenham)، آزمون داخل مخروط (۷۰° گارد، ۴۶° دوربین، ۱۰۰° هدف)، پالیگان دید برای رندر | `hasLineOfSight`, `isInCone`, `computeVisionPolygon` |
| `noise.ts` | رویداد صدا، تضعیف ۴۰٪ به‌ازای هر دیوار/کانتینر (حداکثر دو برش)، شعاع قدم/طعمه | `emitNoise`, `hearingRadius`, `canHear` |
| `guard.ts` | FSM پنج‌حالته `PATROL/SUSPICIOUS/INVESTIGATE/SEARCH/CHASE`، انباشت توجه، گذارها، کشف جسد، آلارم ۱۵ ثانیه | `GuardState`, `updateGuard(state, world, dt)`, `raiseAlarm` |
| `operative.ts` | وضعیت مأمور، حرکت/خزیدن، اقدام‌های زمان‌دار، طعمهٔ صوتی، دیدپذیری (نور × وضعیت) | `OperativeState`, `startAction`, `tickOperative` |
| `mission.ts` | وضعیت مأموریت، اهداف، مدرک، چک‌پوینت، آلارم‌ها، ارزیابی (`silent/clean/bloody`) | `createMissionState`, `evaluateMission`, `takeCheckpoint` |
| `economy.ts` | پاداش پایه × ضریب ارزیابی + پاداش مدرک؛ پاداش تکراری نصف؛ به‌روزرسانی پروفایل | `computeReward`, `applyMissionResult(save, result)` |

**الگوی به‌روزرسانی:** هر تیک `MissionScene.update(time, delta)` یک `dt` ثانیه‌ای (سقف‌گذاری‌شده، مثلاً ≤ ۵۰ms) به تابع `stepMission(state, input, dt)` می‌دهد؛ در مکث تاکتیکی `dt` جهان صفر است ولی ورودی فرمان می‌پذیرد. همهٔ توابع خالص یا با وضعیت صریح‌اند تا تست واحد بدون مرورگر ممکن باشد.

### ۵.۲ داده‌های مأموریت و تعادل

- `src/data/balance.json`: همهٔ اعداد بخش ۳٫۵ طرح پروتوتایپ (سرعت‌ها، شعاع‌ها، آستانه‌ها، ضرایب نور، پاداش‌ها، زمان‌ها).
- `src/data/missions/baran-bandar.json`: ابعاد، چیدمان خانه‌ها/نور، گشت‌ها، توقف‌ها، دوربین، اهداف، نقاط تعامل، چک‌پوینت. اعتبارسنجی با تابع `parseMission` (تست واحد).
- تصمیم دربارهٔ `SAVE_VERSION`: فیلد `checkpoint` به `PlayerProfile` اضافه می‌شود → نسخهٔ ۲ + مهاجرت ۱→۲ (افزودن `checkpoint: null`). ذخیره‌های فاز ۰ باید بدون از دست رفتن داده ارتقا یابند؛ تست مهاجرت در `tests/unit/saveManager.test.ts` اضافه می‌شود.

### ۵.۳ رندر و تعامل `MissionScene`

- تبدیل شبکه به صفحه با `iso.ts` و ضریب ۹۶×۴۸؛ مرتب‌سازی عمق با `isoDepth` (کاشی‌ها + موجودیت‌ها در یک لایهٔ Y-sorted یا محاسبهٔ دستی `depth`).
- گرافیک جانشین: کاشی‌های لوزی با سل‌شید ساده (سطح + دو دیوارهٔ کناری برای ارتفاع)، سیلوئت کاراکترها، مخروط دید به‌صورت پالیگان نیمه‌شفاف (فیروزه‌ای/کهربایی/سرخ بر اساس حالت)، حلقهٔ صدا هنگام رویداد، خط مسیر.
- دوربین `Phaser.Cameras.Scene2D` با `startFollow` یا به‌روزرسانی دستی، محدود به `bounds`، زوم ۰٫۷۵–۱٫۵ (چرخ ماوس)؛ `WASD`/درگ کلید میانی.
- نشانگرهای HUD (React) از طریق snapshot تایپ‌شده یا رویدادهای `appEvents` به‌روز می‌شوند (حداقل ۱۰Hz یا فقط هنگام تغییر برای جلوگیری از رندر اضافه).
- برای تست e2e: قلاب‌های تست فقط در حالت توسعه/پرچم (`?e2e=1` یا `import.meta.env.DEV`) مانند `window.__misaq` برای خواندن/تغییر وضعیت؛ در بیلد تولید حذف یا غیرفعال.

### ۵.۴ چرخهٔ عمر صحنه‌ها در فاز ۱

`BootScene` (پیش‌بارگذاری دارایی‌ها + منو) → `MissionScene` (اجرا) → بازگشت به هاب React. برای فاز ۰ فقط `BootScene` پس‌زمینه. هنگام افزودن صحنهٔ جدید، الگوی پاک‌سازی (حذف شنونده‌های `scale`/`input`/`events` و تایمرها در `SHUTDOWN` یا `DESTROY`) رعایت شود.

### ۵.۵ ساختار نهایی پیاده‌شده (فاز ۱)

**لایه‌ها و فایل‌ها**

- **`src/sim/*` (خالص، بدون Phaser/React/DOM):** `grid.ts`, `pathfinding.ts`, `los.ts`, `noise.ts`, `guard.ts`, `operative.ts`, `mission.ts`, `economy.ts`, `missionParser.ts`, `iso.ts`, `types.ts`. نقطهٔ ورود شبیه‌سازی `createMissionState(mission, balance, checkpoint)`، `stepMission(state, commands, dt)` و `buildHudSnapshot(state, meta)`؛ `applyClick` در `mission.ts` کلیک شبکه را به فرمان/تعامل تبدیل می‌کند.
- **`src/core/*`:** `gameData.ts` (بارگذاری JSON با `parseMission` و اعتبارسنجی تعادل)، `roster.ts` (نام‌های رمزی، جانشینی، ارقام فارسی)، `dossiers.ts` (رده‌های ۹گانه و متادیتای ارزیابی)، `constants.ts` (`APP_VERSION='0.1.0'`)، `eventBus.ts` (رویدادهای نهایی زیر)، `appStore.ts`.
- **`src/app/*`:** `App.tsx` پل رویدادها و چیدمان؛ `screens/` شامل `MainMenu`، `HubScreen`، `BriefingScreen`، `MissionScreen` (HUD)، `ResultScreen`؛ `components/` شامل `Modal`، `ModalHost` (راهنما/تنظیمات/منوی توقف)، `Overlays` (جانشینی/شکست نرم)، `Toast`؛ `format.ts` (اعداد فارسی/ممیز `٫`).
- **`src/game/*`:** `PhaserHost.tsx`، `createGame.ts` (`scene: [BootScene, MissionScene]`، `input: { keyboard: true, mouse: true }`، `audio: { noAudio: true }` چون صدا با WebAudio مستقل است)، `view.ts` (کاشی ۹۶×۴۸، ارتفاع‌ها، دوربین، تبدیل‌ها)، `mapArt.ts` (رندر ثابت نقشه با گرافیک‌های Phaser)، `audio.ts`، `debug.ts`، `scenes/BootScene.ts`، `scenes/MissionScene.ts`.

**گذرگاه رویداد نهایی (`AppEvents`)**

| رویداد | فرستنده → گیرنده | کاربرد |
|---|---|---|
| `app:notice` | هر لایه → توست | پیام گذرا |
| `game:boot-ready` | Boot → React | آماده‌شدن بوم (`data-ready`) |
| `mission:start` | استور → Boot/Mission | شروع/ری‌استارت مأموریت با `runId`، `callsign`، `checkpoint` |
| `mission:stop` | استور → Mission | توقف صحنه و بازگشت به Boot |
| `mission:command` | React → Mission | فرمان‌های کنترلی (حرکت، طعمه، مکث، خزیدن، دید، لغو) |
| `mission:hud` | Mission → React | نمونهٔ HUD با سقف ~۱۰ هرتز |
| `mission:event` | Mission → React | رویدادهای شبیه‌سازی برای ذخیره/جانشینی/نتیجه |
| `mission:menu-request` | Mission → React | `Esc`/کلیک راست برای منوی توقف |
| `settings:sound` | React → `audio.ts` | روشن/خاموش‌کردن صدا |

**جریان استور (`appStore.ts`)**

- `boot()`: `ensureSave()` → `ensureCallsign(profile)` → نوشتن در صورت تغییر نام رمزی.
- `startMission({resume})`: شروع تازه چک‌پوینت را پاک می‌کند؛ `resume` فقط چک‌پوینت معتبر همان مأموریت را می‌پذیرد؛ `runId` افزایش و `mission:start` منتشر می‌شود.
- `handleMissionEvent`: `checkpoint` → ذخیره در `profile.checkpoint` و نوشتن؛ `captured` → حفظ چک‌پوینت فقط با `evidenceTaken`، `substituteOperative` (ثبت یادبود + نام جدید)، نوشتن، نمایش پوشش جانشینی؛ `soft-fail` → پوشش شکست نرم؛ `won` → `computeReward` با `isRepeat`، `applyReward`، پاک‌کردن چک‌پوینت، ذخیره و صفحهٔ نتیجه. فقط رویدادهای رسیده وقتی `screen === 'mission'` پردازش می‌شوند.
- `openPauseMenu(pausedAtOpen)`: اگر جهان در مکث نبود، خودش مکث تاکتیکی را روشن می‌کند (`pauseMenuDidPause`)؛ `closePauseMenu` در صورت لزوم مکث را برمی‌دارد.
- `runId` از نمایش HUD قدیمی پس از ری‌استارت جلوگیری می‌کند.

**`MissionScene`**

- `create`: `scale.refresh()` پیش از هر محاسبهٔ ورودی، ساخت وضعیت با `createMissionState`، نصب شنونده‌های `mission:*`، کلیدها، ماوس/چرخ، تغییر اندازه/پنهان‌شدن زبانه (مکث خودکار)، قلاب DEV و پاک‌سازی روی `SHUTDOWN` و `DESTROY`.
- `update`: `dt = min(delta, 50ms)`؛ ابتدا فرمان‌های صف‌شده اعمال می‌شوند (حتی در مکث)، سپس `stepMission`؛ رویدادها به `mission:event` و صدا نگاشت می‌شوند؛ HUD فوری پس از فرمان یا هر ۰٫۱ ثانیه؛ وضعیت پایانی پس از ۲۴۰ میلی‌ثانیه به Boot برمی‌گردد.
- **ورودی:** کلیک چپ = خانه/تعامل (`noisemakerClick` در حالت انتخاب طعمه)؛ کلیک راست/`Esc` = لغو یا درخواست منو؛ `Space` = مکث؛ `Shift` نگه‌داشته = خزیدن؛ `Tab` نگه‌داشته = نمایش دید/مسیرها؛ `۱` = انتخاب طعمه؛ `WASD`/جهت‌ها/درگ کلید میانی = دوربین؛ چرخ ماوس = زوم لنگرانداخته روی نشانگر (۰٫۷۵–۱٫۵). کلیدهای بازی وقتی فوکوس روی دکمه/ورودی/دیالوگ است نادیده گرفته می‌شوند؛ رهاکردن کلیدهای نگه‌داشته با `blur`/`visibilitychange` نیز بازنشانی می‌شود.
- **دوربین:** دستی (بدون `startFollow`)؛ زوم آغازین ۰٫۸۲ و مرکز آغازین `(950, 596)` تا ورودی و مأمور کنار HUD سمت راست پنهان نمانند؛ محدودهٔ جهانی `[-80..2060] × [60..1140]`.
- **رندر:** لایهٔ ثابت `drawStaticMap` فقط با تغییر امضای `dockDark + openDoors` بازرسم می‌شود؛ لایهٔ پویا هر فریم مخروط دید بریده‌شده با `computeVisionPolygon`، مسیر گشت/حس نزدیک در حالت `Tab`، خانهٔ زیر نشانگر، پیش‌نمایش طعمه، اجساد، نوار دوربین، موجودیت‌ها و نوارهای توجه/اقدام، حلقه‌های صدا و باران (در `prefers-reduced-motion` خاموش) را می‌کشد؛ برچسب‌ها `Phaser.GameObjects.Text` با وزیرمتن و `resolution = 2` هستند.
- **سه باگ واقعی رفع‌شده در تأیید مرورگری:** (۱) حلقهٔ بازگشتی در کمکی‌های `fillPoly`/`strokePoly`؛ (۲) پاک‌سازی ناقص هنگام `game.destroy()` که `DESTROY` می‌فرستد نه فقط `SHUTDOWN` — اکنون هر دو صحنه روی هر دو رویداد پاک‌سازی می‌کنند و در شنونده‌ها `this.sys?.game` بررسی می‌شود؛ (۳) مرزهای کهنهٔ بوم در نخستین کلیک — با `scale.refresh()` در `create` صحنه‌ها رفع شد.
- **قلاب تست:** `window.__misaq` فقط وقتی `import.meta.env.DEV` باشد نصب می‌شود (`getState` کپی سریال‌پذیر، `cellToClient`/`gridToClient` مختصات کلاینت، `placePlayer` فقط در وضعیت `running` و خانهٔ عبورپذیر، `focusPlayer`). در بیلد تولید وجود ندارد.

**صدا (`game/audio.ts`)**

- سرویس مستقل WebAudio با ساخت تنبل `AudioContext` در نخستین نشانه (پس از تعامل کاربر)، گرهٔ `master` و پوشش کامل `try/catch` تا خطای صدا هرگز جریان بازی را متوقف نکند.
- نگاشت رویداد → نشانه در `MissionScene.flushEvents`: کارت، در، مدرک، اجرای حکم، خنثی‌سازی، آلارم سراسری/محلی/کشف جسد، فیوز، طعمهٔ صوتی (نه صدای قدم)، دستگیری، شکست نرم، پیروزی. هر نشانه از یک/چند نوسان‌ساز کوتاه با پوش `gain` نمایی و بلندی کم ساخته می‌شود.
- `settings:sound` روشن/خاموش را روی `master` اعمال می‌کند و در روشن‌کردن یک نشانهٔ `ui` می‌نوازد. وضعیت صدا در حافظهٔ نشست است و در ذخیرهٔ نسخهٔ ۲ نگه داشته نمی‌شود.

**E2E و محیط تست**

- `tests/e2e/helpers.ts`: جمع‌آوری خطاهای `pageerror`/`console.error`، انتظار آماده‌شدن اپ، ورود به مأموریت، انتظار شرط روی وضعیت از طریق `expect.poll`، کلیک واقعی روی مرکز خانه با `cellToClient`، خواندن ذخیرهٔ محلی.
- `playwright.config.ts`: فقط پروژهٔ Firefox، viewport 1366×768، `locale: fa-IR`، `timeout: 120s`، `expect.timeout: 10s`، `workers: 1`. دلیل یک کارگر: در محیط بدون GPU، WebGL نرم‌افزاری با دو بوم هم‌زمان نرخ فریم را به‌شدت پایین می‌آورد و چون گام شبیه‌سازی هر فریم به ۵۰ms سقف‌خورده است، زمان شبیه‌سازی از ساعت دیواری عقب می‌ماند؛ اجرای تک‌کارگری تست‌ها را پایدار نگه می‌دارد (وگرنه مهلت اقدام‌های ۲ ثانیه‌ای شبیه‌سازی در انتظارهای ۸ ثانیه‌ای تمام می‌شد).

---

## ۶. کارایی و حجم

| سنجه | فاز ۰ (اندازه‌گیری واقعی) | فاز ۱ (اندازه‌گیری ۲۰۲۶-۱۲-۲۵) | هدف فاز ۱ |
|---|---|---|---|
| بستهٔ JS اولیه | ۱٬۷۷۶٫۴۷ kB خام / **۴۸۴٫۵۱ kB gzip** | **۱٬۹۰۱٫۲۲ kB خام / ۵۱۹٫۰۵ kB gzip** | < ۶۰۰ kB gzip ✅ |
| CSS | ۱۲٫۱۴ kB / ۲٫۸۸ kB gzip | **۳۷٫۳۹ kB / ۷٫۵۴ kB gzip** | < ۳۰ kB gzip ✅ |
| کل `dist/` | ۲٫۱۳ MiB (۲۸ فایل؛ شامل ۱۶ فایل فونت woff/woff2) | **~۲٫۴ MiB (۲۸ فایل؛ همان ۱۶ فایل فونت)**؛ دارایی‌های واقعی بارگذاری‌شدهٔ مدرن: JS gzip ۵۱۹ + CSS gzip ۷٫۵ + هشت woff2 عربی/لاتین (~۱۷۰ kB) ≈ ۷۰۰ kB gzip | < ۲ MiB gzip کل دارایی‌ها ✅ |
| زمان بیلد | ۳٫۵ ثانیه اول (سرد)، ۱٫۲۲ ثانیه بعدی | **۱۰٫۳۷ ثانیه** (گرم) / **۳۳٫۰۴ ثانیه** (اجرای اول روی محیط فعلی؛ ۹۰٪ در افزونهٔ CSS) | < ۱۰ ثانیه روی دستگاه معمول ⚠️/≈ |
| بار اولیه | ~۳٫۵ ثانیه بیلد؛ در تست دود صفحه در < ۲۰ ثانیه آماده شد | بوم در تست‌ها در چند ثانیه آماده می‌شود؛ با WebGL نرم‌افزاری و بارگذاری سرد، نخستین تست تا ~۵۵ ثانیه طول کشید | < ۱۰ ثانیه روی اتصال معمول ⏳ اندازه‌گیری با GPU انجام نشد |

- Phaser 4 سهم عمدهٔ بسته است (~۱٫۵ MB خام). در فاز ۱ در صورت نیاز می‌توان importهای سبک‌تر (`phaser/src/...`) را بررسی کرد، اما تا وقتی بودجهٔ gzip رعایت می‌شود، سادگی ترجیح دارد.
- فونت‌ها: ۴ وزن × ۲ زیرمجموعه (arabic/latin) × ۲ فرمت (woff2/woff) توسط `@fontsource` تولید می‌شوند؛ مرورگرهای مدرن فقط woff2 را دانلود می‌کنند (~۲۱–۲۲ kB برای هر وزن عربی). در فاز بعد در صورت نیاز فقط زیرمجموعهٔ عربی/woff2 کپی می‌شود.
- اهداف فاز ۱: ۶۰fps روی دسکتاپ ۱۳۶۶×۷۶۸؛ پرهیز از ساخت آبجکت در هر فریم (استفادهٔ مجدد Graphics)؛ رندر دید فقط هنگام حرکت/چرخش گاردها یا تغییر وضعیت.

---

## ۷. ذخیره‌سازی، مهاجرت و سازگاری

- کلید ثابت `misaq.save`؛ قالبی که کاربر ممکن است پاک کند/دست‌کاری کند؛ همهٔ مسیرها در برابر خرابی مقاوم‌اند (تست‌های واحد).
- نوشتن در فاز ۱: هنگام برداشتن مدرک (چک‌پوینت)، مرگ/جانشینی، پایان موفق، بازگشت به هاب، خرید/ارتقا.
- `writeSave` همگام است؛ در اهداف کوچک (چند کیلوبایت) مشکلی ندارد. در صورت افزودن دادهٔ حجیم‌تر، مهاجرت به IndexedDB بررسی می‌شود (خارج از دامنهٔ نسخهٔ ۱).
- سازگاری داده: هر گونه تغییر ساختار `PlayerProfile` نیازمند افزایش `SAVE_VERSION` و تست مهاجرت است؛ فیلدهای ناشناخته در `isValidSaveData` فعلاً رد می‌شوند (سخت‌گیرانه) و در مهاجرت باید صریح نگاشت شوند.

---

## ۸. امنیت، دسترسی‌پذیری، RTL

- **امنیت:** بازی استاتیک است؛ دادهٔ کاربر از `localStorage` می‌آید و پیش از استفاده اعتبارسنجی می‌شود. هیچ `innerHTML` با دادهٔ کاربر، `eval` یا منبع خارجی در زمان اجرا نیست. درگاه‌های خروجی/ورودی در فاز ۱ فقط JSON داخلی‌اند.
- **دسترسی‌پذیری:** HTML معنایی (`main`, `nav`, `h1`, `button`)، `:focus-visible` با کنتراست کافی، توست با `role="status"`، احترام به `prefers-reduced-motion` در CSS و Phaser، عدم انتقال معنا فقط با رنگ در فاز ۱ (آیکون + عدد برای سنجهٔ دید و حالت گارد).
- **RTL:** `lang="fa" dir="rtl"` روی `<html>`؛ استفاده از خصیصه‌های منطقی CSS (`inline-size`, `padding-inline`, `inset-inline`)؛ اعداد پرشدهٔ رابط با ارقام فارسی در متن ثابت؛ نام‌ها و داده‌های JSON با شناسه‌های لاتین (`baran-bandar`) و برچسب فارسی جداگانه.

---

## ۹. ابهام‌ها و تصمیم‌های باز فاز ۱

1. انتخاب «افشا/حکم» صدر: تعامل دوگانه در اتاق هدف یا انتخاب پس از استخراج (به طرح مأموریت ۶ موکول شد).
2. ~~`MissionScene` در `create` یا پس از آماده‌شدن منو ساخته شود~~ → **حل شد:** `BootScene` پس‌زمینه است و با `mission:start` به `MissionScene` می‌رود؛ `mission:stop` به Boot برمی‌گردد.
3. ~~نحوهٔ نمایش پیام‌های روایت~~ → **حل شد:** React برای متن/HUD/پوشش‌ها و برچسب‌های کوتاه روی بوم با `Phaser.GameObjects.Text`.
4. ~~قلاب تست e2e~~ → **حل شد:** `window.__misaq` فقط با `import.meta.env.DEV` نصب می‌شود.
5. سیاست دقیق `localStorage` غیرفعال (حالت ناشناس با محدودیت): فعلاً `ensureSave` در حافظهٔ null ذخیره را در حافظهٔ نشست نگه می‌دارد و ماندگار نیست؛ پشتیبانی کامل به فاز بعد موکول شد.
6. تنظیم صدای روشن/خاموش: فقط در نشست نگه داشته می‌شود و وارد ذخیرهٔ نسخهٔ ۲ نشد؛ در صورت نیاز آینده با ارتقای نسخهٔ ذخیره اضافه می‌شود.
7. حرارت: تجمعی و فقط نمایشی (بی‌صدا ۰، تمیز +۴، خونین +۱۲، سقف ۱۰۰) — تصمیم محصولی فاز ۱.

---

## ۱۰. تاریخچهٔ نسخه‌ها

| نسخه | تاریخ | تغییرات |
|---|---|---|
| 1.0 | 2026-12-24 | نگارش اولیه بر پایهٔ فاز ۰ تکمیل‌شده (استک وب‌نیتیو، EventBus، save v1، iso، BootScene، تست‌ها، نتایج بیلد) |
| 1.1 | 2026-12-25 | ثبت ساختار نهایی فاز ۱ (بخش ۵.۵)، save v2 و مهاجرت ۱→۲، رویدادها، `MissionScene`/دوربین/ورودی/رندر، صدا، قلاب دیباگ، نتایج واقعی حجم و زمان بیلد، تصمیم‌های حل‌شده |
