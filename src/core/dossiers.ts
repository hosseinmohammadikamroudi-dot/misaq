/**
 * فهرست ۹ نفرهٔ «شورای سایه» برای «تختهٔ فهرست» هاب و برچسب‌های ارزیابی.
 * همهٔ لقب‌ها و نقش‌ها ساختگی‌اند (مرجع: docs/04_Content_Bible.md).
 */
import type { MissionRating } from '../sim/types';

export interface DossierEntry {
  rank: number;
  epithet: string;
  role: string;
  note?: string;
}

/** ردهٔ ۱ (صدر) در بالا تا ردهٔ ۹ (ذیل) در پایین تخته. */
export const DOSSIERS: readonly DossierEntry[] = [
  { rank: 1, epithet: 'معمار', role: 'راهبری کل شبکه', note: 'صدر فهرست' },
  { rank: 2, epithet: 'خزانه‌دار', role: 'مالی و تطهیر پول' },
  { rank: 3, epithet: 'راهبر', role: 'لجستیک' },
  { rank: 4, epithet: 'قاضی خون', role: 'حقوقی–قضایی' },
  { rank: 5, epithet: 'زندانبان', role: 'امنیت داخلی' },
  { rank: 6, epithet: 'سرهنگ', role: 'عملیات میدانی' },
  { rank: 7, epithet: 'حنجره', role: 'اطلاعات و رسانه' },
  { rank: 8, epithet: 'دلال', role: 'تدارکات نظامی' },
  { rank: 9, epithet: 'حسابدار', role: 'مالی', note: 'ذیل فهرست' },
] as const;

export const RATING_LABELS: Record<MissionRating, string> = {
  silent: 'بی‌صدا',
  clean: 'تمیز',
  bloody: 'خونین',
};

export const RATING_DESCRIPTIONS: Record<MissionRating, string> = {
  silent: 'بدون آلارم، بدون کشف جسد و بدون شناسایی کامل',
  clean: 'بدون آلارم سراسری',
  bloody: 'آلارم سراسری فعال شد',
};
