/** ثابت‌های هویتی و پالت رنگی بازی (مرجع اصلی رنگ‌ها). */

export const GAME_NAME_FA = 'میثاق';
export const GAME_SUBTITLE_FA = 'فهرست صدر تا ذیل';
export const GAME_TAGLINE_FA = 'ما باشیم یا نباشیم، میثاق می‌ماند.';
export const APP_VERSION = '0.1.0';
export const PHASE_LABEL_FA = 'فاز ۱ — پروتوتایپ «باران بندر»';

/** پالت پایه؛ مقادیر CSS متناظر در `src/app/styles/tokens.css` نگهداری می‌شوند. */
export const PALETTE = {
  charcoal: 0x0b0d12,
  charcoalSoft: 0x131821,
  charcoalRaised: 0x1a212c,
  bone: 0xece4d3,
  blood: 0xb3202a,
  bloodBright: 0xd6333f,
  teal: 0x2e8a85,
  tealBright: 0x52bdb5,
  amber: 0xd08a2e,
} as const;
