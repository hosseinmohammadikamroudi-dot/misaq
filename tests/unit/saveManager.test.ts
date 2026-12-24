import { describe, expect, it } from 'vitest';
import {
  SAVE_KEY,
  SAVE_VERSION,
  createSave,
  ensureSave,
  loadSave,
  migrateSave,
  removeSave,
  writeSave,
} from '../../src/save/saveManager';
import type { StorageLike } from '../../src/save/saveManager';

class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const T0 = new Date('2026-12-24T10:00:00.000Z');
const T1 = new Date('2026-12-24T11:30:00.000Z');

describe('saveManager: ساخت ذخیره', () => {
  it('ذخیرهٔ پیش‌فرض با نسخهٔ جاری و پروفایل آغازین ساخته می‌شود', () => {
    const save = createSave(T0);
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.createdAt).toBe(T0.toISOString());
    expect(save.updatedAt).toBe(T0.toISOString());
    expect(save.profile).toEqual({
      callsign: null,
      credits: 0,
      intel: 0,
      heat: 0,
      fallenOperatives: [],
      unlockedDossiers: [9],
      completedMissions: {},
    });
  });

  it('نسخهٔ ۱ تنها ردهٔ ۹ (ذیل فهرست) را باز دارد', () => {
    expect(createSave(T0).profile.unlockedDossiers).toEqual([9]);
  });
});

describe('saveManager: نوشتن و خواندن', () => {
  it('ذخیره را می‌نویسد، updatedAt را به‌روز می‌کند و دقیقاً برمی‌گرداند', () => {
    const storage = new MemoryStorage();
    const written = writeSave(createSave(T0), storage, SAVE_KEY, T1);

    expect(written.updatedAt).toBe(T1.toISOString());
    expect(written.createdAt).toBe(T0.toISOString());
    expect(loadSave(storage)).toEqual(written);
  });

  it('تغییرات پروفایل (اعتبار، اطلاعات، حرارت، مدرک، یادبود) حفظ می‌شوند', () => {
    const storage = new MemoryStorage();
    const save = createSave(T0);
    save.profile.callsign = 'کاوه';
    save.profile.credits = 420;
    save.profile.intel = 3;
    save.profile.heat = 2;
    save.profile.fallenOperatives.push('پرستو');
    save.profile.unlockedDossiers.push(7);
    save.profile.completedMissions['baran-bandar'] = 'silent';

    writeSave(save, storage, SAVE_KEY, T1);
    const loaded = loadSave(storage);

    expect(loaded?.profile.callsign).toBe('کاوه');
    expect(loaded?.profile.credits).toBe(420);
    expect(loaded?.profile.intel).toBe(3);
    expect(loaded?.profile.heat).toBe(2);
    expect(loaded?.profile.fallenOperatives).toEqual(['پرستو']);
    expect(loaded?.profile.unlockedDossiers).toEqual([9, 7]);
    expect(loaded?.profile.completedMissions).toEqual({ 'baran-bandar': 'silent' });
  });

  it('نوشتن، ساختارهای تودرتو را کپی می‌کند و تغییر بعدی روی نمونهٔ اصلی اثری ندارد', () => {
    const storage = new MemoryStorage();
    const save = createSave(T0);
    const written = writeSave(save, storage, SAVE_KEY, T1);

    save.profile.unlockedDossiers.push(8);
    save.profile.completedMissions.someMission = 'clean';

    expect(written.profile.unlockedDossiers).toEqual([9]);
    expect(written.profile.completedMissions).toEqual({});
    expect(loadSave(storage)?.profile.unlockedDossiers).toEqual([9]);
  });

  it('ذخیرهٔ ناموجود null می‌دهد', () => {
    expect(loadSave(new MemoryStorage())).toBeNull();
  });

  it('با حافظهٔ تهی (null) کرش نمی‌کند', () => {
    const save = createSave(T0);
    const written = writeSave(save, null, SAVE_KEY, T1);
    expect(written.updatedAt).toBe(T1.toISOString());
    expect(loadSave(null)).toBeNull();
    expect(() => removeSave(null)).not.toThrow();
  });
});

describe('saveManager: دادهٔ خراب و نسخه‌ها', () => {
  it('JSON نامعتبر null می‌دهد', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{not-json');
    expect(loadSave(storage)).toBeNull();
  });

  it('ساختار ناقص یا نامعتبر رد می‌شود', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        version: 1,
        createdAt: T0.toISOString(),
        updatedAt: T0.toISOString(),
        profile: { credits: -5 },
      }),
    );
    expect(loadSave(storage)).toBeNull();
  });

  it('مقدار غیرعددی/منفی در اعتبار رد می‌شود', () => {
    const save = createSave(T0);
    (save.profile as { credits: unknown }).credits = 'زیاد';
    expect(migrateSave(save)).toBeNull();

    const negative = createSave(T0);
    negative.profile.heat = -1;
    expect(migrateSave(negative)).toBeNull();
  });

  it('نسخهٔ ناشناخته رد می‌شود (از جمله نسخهٔ جدیدتر)', () => {
    const future = { ...createSave(T0), version: SAVE_VERSION + 1 };
    expect(migrateSave(future)).toBeNull();

    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify(future));
    expect(loadSave(storage)).toBeNull();
  });

  it('رتبهٔ مأموریت نامعتبر رد می‌شود', () => {
    const save = createSave(T0);
    (save.profile.completedMissions as Record<string, string>).mission = 'perfect';
    expect(migrateSave(save)).toBeNull();
  });

  it('نسخهٔ درست از migrateSave عبور می‌کند', () => {
    expect(migrateSave(createSave(T0))).not.toBeNull();
  });
});

describe('saveManager: ensureSave و removeSave', () => {
  it('ensureSave در اولین اجرا ذخیره می‌سازد و بار بعد همان را برمی‌گرداند', () => {
    const storage = new MemoryStorage();
    const first = ensureSave(storage, SAVE_KEY, T0);
    expect(first.createdAt).toBe(T0.toISOString());

    const second = ensureSave(storage, SAVE_KEY, T1);
    expect(second.createdAt).toBe(first.createdAt);
    expect(second.updatedAt).toBe(T0.toISOString());
    expect(loadSave(storage, SAVE_KEY)).toEqual(second);
  });

  it('ensureSave ذخیرهٔ خراب را با ذخیرهٔ تازه جایگزین می‌کند', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, 'garbage');
    const fresh = ensureSave(storage, SAVE_KEY, T1);
    expect(fresh.createdAt).toBe(T1.toISOString());
    expect(loadSave(storage, SAVE_KEY)).toEqual(fresh);
  });

  it('removeSave ذخیره را پاک می‌کند', () => {
    const storage = new MemoryStorage();
    writeSave(createSave(T0), storage, SAVE_KEY, T0);
    removeSave(storage, SAVE_KEY);
    expect(loadSave(storage, SAVE_KEY)).toBeNull();
  });
});
