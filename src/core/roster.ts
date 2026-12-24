/**
 * فهرست نام‌های رمزی مأموران و منطق جانشینی (یادبود سلول).
 * پس از مرگ هر مأمور، نامش در `fallenOperatives` می‌ماند و نام بعدی به مأمور تازه می‌رسد.
 */

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** تبدیل ارقام لاتین به فارسی برای متن‌های ثابت و نام‌های تولیدی. */
export function toPersianDigits(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

/** ترتیب نام‌های رمزی فهرست (دنا در فهرست رزرو است و استفاده نمی‌شود). */
export const CALLSIGNS = ['کاوه', 'پرستو', 'سهند', 'آذر', 'هومان', 'نیما', 'بامداد', 'سرو'] as const;

export interface RosterProfile {
  callsign: string | null;
  fallenOperatives: string[];
}

export interface SubstitutionResult {
  /** نام رمزی مأموری که از دست رفت. */
  fallen: string;
  /** نام رمزی مأمور تازه. */
  replacement: string;
  /** شمار کل یادبود پس از این جانشینی. */
  fallenCount: number;
}

/** نام رمزی بعدی که در یادبود نیست؛ پس از پایان فهرست: «مأمور تازه ۱»، «مأمور تازه ۲»، … */
export function nextCallsign(fallen: readonly string[]): string {
  const taken = new Set(fallen);
  const next = CALLSIGNS.find((name) => !taken.has(name));
  if (next) return next;
  let index = 1;
  while (taken.has(`مأمور تازه ${toPersianDigits(index)}`)) index += 1;
  return `مأمور تازه ${toPersianDigits(index)}`;
}

/** اگر پروفایل هنوز نام رمزی ندارد، نخستین نام آزاد فهرست را انتخاب می‌کند. */
export function ensureCallsign(profile: RosterProfile): string {
  if (profile.callsign === null || profile.callsign.length === 0) {
    profile.callsign = nextCallsign(profile.fallenOperatives);
  }
  return profile.callsign;
}

/**
 * ثبت مرگ مأمور فعال در یادبود و انتخاب مأمور تازه.
 * پروفایل درجا تغییر می‌کند؛ چک‌پوینت، اعتبار، اطلاعات و پیشرفت فهرست دست‌نخورده می‌مانند.
 */
export function substituteOperative(profile: RosterProfile): SubstitutionResult {
  const fallen = ensureCallsign(profile);
  profile.fallenOperatives.push(fallen);
  const replacement = nextCallsign(profile.fallenOperatives);
  profile.callsign = replacement;
  return { fallen, replacement, fallenCount: profile.fallenOperatives.length };
}
