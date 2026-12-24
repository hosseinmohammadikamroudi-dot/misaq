import { describe, expect, it } from 'vitest';
import {
  CALLSIGNS,
  ensureCallsign,
  nextCallsign,
  substituteOperative,
  toPersianDigits,
} from '../../src/core/roster';
import type { RosterProfile } from '../../src/core/roster';

function profile(callsign: string | null = null, fallen: string[] = []): RosterProfile {
  return { callsign, fallenOperatives: [...fallen] };
}

describe('roster: نام‌های رمزی و جانشینی', () => {
  it('فهرست هشت نام رمزی به ترتیب و بدون «دنا» است', () => {
    expect([...CALLSIGNS]).toEqual(['کاوه', 'پرستو', 'سهند', 'آذر', 'هومان', 'نیما', 'بامداد', 'سرو']);
    expect(CALLSIGNS).not.toContain('دنا');
    expect(toPersianDigits(125)).toBe('۱۲۵');
  });

  it('پروفایل بدون نام، «کاوه» می‌گیرد و جانشینی اول «پرستو» می‌دهد', () => {
    const p = profile();
    expect(ensureCallsign(p)).toBe('کاوه');
    expect(p.callsign).toBe('کاوه');

    const first = substituteOperative(p);
    expect(first).toEqual({ fallen: 'کاوه', replacement: 'پرستو', fallenCount: 1 });
    expect(p.callsign).toBe('پرستو');
    expect(p.fallenOperatives).toEqual(['کاوه']);
  });

  it('هشت جانشینی همهٔ نام‌های فهرست را مصرف می‌کند و نهمی «مأمور تازه ۱» است', () => {
    const p = profile();
    const fallen: string[] = [];
    for (const expected of CALLSIGNS) {
      const result = substituteOperative(p);
      expect(result.fallen).toBe(expected);
      fallen.push(expected);
      expect(p.fallenOperatives).toEqual(fallen);
    }
    expect(p.callsign).toBe('مأمور تازه ۱');
    const next = substituteOperative(p);
    expect(next.fallen).toBe('مأمور تازه ۱');
    expect(next.replacement).toBe('مأمور تازه ۲');
    expect(next.fallenCount).toBe(9);
    expect(p.callsign).toBe('مأمور تازه ۲');
  });

  it('nextCallsign نام‌های تکراری/پراکنده در یادبود را نادیده می‌گیرد و تکرار نمی‌کند', () => {
    expect(nextCallsign([])).toBe('کاوه');
    expect(nextCallsign(['کاوه', 'پرستو'])).toBe('سهند');
    expect(nextCallsign(['کاوه', 'کاوه', 'پرستو'])).toBe('سهند');
    const all = [...CALLSIGNS];
    expect(nextCallsign(all)).toBe('مأمور تازه ۱');
    expect(nextCallsign([...all, 'مأمور تازه ۱'])).toBe('مأمور تازه ۲');
    expect(nextCallsign([...all, 'مأمور تازه ۲'])).toBe('مأمور تازه ۱');
  });

  it('ensureCallsign نام موجود را تغییر نمی‌دهد', () => {
    const p = profile('آذر', ['کاوه', 'پرستو']);
    expect(ensureCallsign(p)).toBe('آذر');
    expect(p.fallenOperatives).toEqual(['کاوه', 'پرستو']);
  });
});
