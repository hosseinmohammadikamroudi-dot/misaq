# میثاق — سند فنی (TDD)

| | |
|---|---|
| **نسخه** | 1.0 |
| **تاریخ** | 2026-12-24 |
| **وضعیت** | فاز ۰ تکمیل‌شده؛ مرجع پیاده‌سازی فاز ۱ |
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
export const SAVE_VERSION = 1;
export const MISSION_RATINGS = ['silent', 'clean', 'bloody'] as const;

export interface PlayerProfile {
  callsign: string | null;                 // نام رمزی مأمور فعال
  credits: number; intel: number; heat: number;  // ≥ 0
  fallenOperatives: string[];              // یادبود سلول
  unlockedDossiers: number[];              // رده‌های ۱..۹ بازشده (شروع: [9])
  completedMissions: Record<string, MissionRating>;
}
export interface SaveData {
  version: number; createdAt: string; updatedAt: string; profile: PlayerProfile;
}
```

- API: `createSave(now)`، `loadSave(storage?, key?)`، `writeSave(save, storage?, key?, now?)`، `removeSave`، `ensureSave`، `migrateSave(raw)`، `isValidSaveData(value)`.
- `StorageLike` تزریق‌پذیر است؛ `defaultStorage()` در صورت نبود `localStorage` یا دسترسی ممنوع `null` می‌دهد و هرگز throw نمی‌کند.
- **اعتبارسنجی:** null نبودن رکورد، `version === 1`، رشته‌بودن `createdAt/updatedAt`، `callsign` رشته یا null، `credits/intel/heat` عدد متناهی ≥ ۰، آرایهٔ رشته‌ای `fallenOperatives`، آرایهٔ اعداد صحیح ۱..۹ برای `unlockedDossiers`، و مقادیر `completedMissions` فقط از سه رتبهٔ مجاز.
- **نوشتن:** `writeSave` کپی عمیقِ سطح‌دوم (آرایه‌ها و مپ مأموریت‌ها) می‌سازد، `version` جاری و `updatedAt` را می‌نشاند، سپس `JSON.stringify` می‌کند؛ خطای حافظه (سهمیه/غیرفعال) بلعیده می‌شود و نسخهٔ نرمال‌شده برگردانده می‌شود.
- **مهاجرت:** `migrateSave` نقطهٔ ورود نسخه‌ها است. در فاز ۰ فقط نسخهٔ ۱ پذیرفته و نسخه‌های دیگر (از جمله آیندهٔ ناشناخته) `null` می‌شوند. در فاز ۱ با افزودن `profile.checkpoint` یا هر فیلد جدید، `SAVE_VERSION` به ۲ می‌رود و شاخهٔ مهاجرت ۱→۲ این‌جا نوشته می‌شود؛ `loadSave` بدون تغییر باقی می‌ماند.
- **`ensureSave`:** اگر خواندن معتبر بود همان را برمی‌گرداند؛ در غیر این صورت (نبود، JSON خراب، ساختار نامعتبر) ذخیرهٔ تازه می‌سازد و می‌نویسد.
- **تست‌ها (۱۶ مورد):** ساخت پیش‌فرض و قفل ردهٔ ۹، نوشتن/خواندن و به‌روزرسانی `updatedAt`، حفظ تغییرات پروفایل، کپی‌بودن داده، حافظهٔ null، JSON نامعتبر، ساختار ناقص، مقادیر منفی/غیرعددی، نسخهٔ ناشناخته/جدیدتر، رتبهٔ نامعتبر، عبور نسخهٔ درست، `ensureSave` (ساخت/بازخوانی/جایگزینی خراب) و `removeSave`.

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

---

## ۶. کارایی و حجم

| سنجه | فاز ۰ (اندازه‌گیری واقعی) | هدف فاز ۱ |
|---|---|---|
| بستهٔ JS اولیه | ۱٬۷۷۶٫۴۷ kB خام / **۴۸۴٫۵۱ kB gzip** | < ۶۰۰ kB gzip |
| CSS | ۱۱٫۹۹ kB / ۲٫۸۴ kB gzip | < ۳۰ kB gzip |
| کل `dist/` | ۲٫۱۳ MiB (۲۸ فایل؛ شامل ۱۶ فایل فونت woff/woff2) | < ۲ MiB gzip کل دارایی‌ها |
| زمان بیلد | ۳٫۵ ثانیه اول (سرد)، ۱٫۲۲ ثانیه بعدی | < ۱۰ ثانیه |
| بار اولیه | ~۳٫۵ ثانیه بیلد؛ در تست دود صفحه در < ۲۰ ثانیه آماده شد | < ۱۰ ثانیه روی اتصال معمول |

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
2. `MissionScene` در `create` یا پس از آماده‌شدن منو ساخته شود؛ پیشنهاد: `BootScene` پس‌زمینه + تعویض صحنه با `scene.start`.
3. نحوهٔ نمایش پیام‌های روایت (دیالوگ DOM یا باند روی بوم)؛ پیشنهاد: React برای متن و دسترسی‌پذیری.
4. قلاب تست e2e: `?e2e=1` یا `import.meta.env.DEV` (تصمیم نهایی هنگام نوشتن تست مسیر موفق).
5. سیاست دقیق `localStorage` غیرفعال (حالت ناشناس با محدودیت): بازی باید بدون ذخیره هم قابل بازی باشد؛ `ensureSave` در حافظهٔ null مقدار برمی‌گرداند اما ماندگار نیست (فعلاً پشتیبانی نمی‌شود؛ در صورت نیاز یک لایهٔ حافظهٔ موقت اضافه می‌شود).

---

## ۱۰. تاریخچهٔ نسخه‌ها

| نسخه | تاریخ | تغییرات |
|---|---|---|
| 1.0 | 2026-12-24 | نگارش اولیه بر پایهٔ فاز ۰ تکمیل‌شده (استک وب‌نیتیو، EventBus، save v1، iso، BootScene، تست‌ها، نتایج بیلد) |
