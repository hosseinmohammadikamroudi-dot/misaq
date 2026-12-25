import type { MissionState } from '../sim/types';

export interface ClientPoint {
  x: number;
  y: number;
}

/**
 * قلاب دیباگ فقط-توسعه برای تست‌های E2E؛ در بیلد تولید وجود ندارد.
 * مختصات «client» همان مختصات CSS صفحه برای کلیک Playwright است.
 */
export interface MisaqDebugApi {
  /** کپی سریال‌پذیر از وضعیت جاری شبیه‌سازی (یا null تا پیش از آماده‌شدن صحنه). */
  getState: () => MissionState | null;
  /** مرکز خانهٔ شبکه روی صفحه (مختصات کلاینت). */
  cellToClient: (col: number, row: number) => ClientPoint;
  /** نقطهٔ پیوستهٔ شبکه روی صفحه (مختصات کلاینت). */
  gridToClient: (x: number, y: number) => ClientPoint;
  /** جابه‌جایی مستقیم بازیکن به مرکز خانه (فقط برای چیدمان تست). */
  placePlayer: (col: number, row: number) => boolean;
  /** بردن دوربین روی بازیکن. */
  focusPlayer: () => void;
}

declare global {
  interface Window {
    __misaq?: MisaqDebugApi;
  }
}
