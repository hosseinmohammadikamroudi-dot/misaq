/** کمک‌تابع‌های قالب‌بندی فارسی برای متن‌های ثابت رابط کاربری. */
import { toPersianDigits } from '../core/roster';

/** ارقام فارسی و ممیز فارسی («۰٫۷۵»). */
export function fa(value: number | string): string {
  return toPersianDigits(value).replace(/\./g, '٫');
}

/** عدد اعشاری با تعداد رقم ثابت و ارقام فارسی. */
export function faFixed(value: number, digits = 2): string {
  return fa(value.toFixed(digits));
}

/** علامت مثبت فارسی برای مقادیر پاداش. */
export function faSigned(value: number): string {
  return `${fa(Math.abs(value))}${value < 0 ? '−' : '+'}`;
}
