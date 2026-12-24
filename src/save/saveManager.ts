/**
 * مدیریت ذخیرهٔ محلی (localStorage) با دادهٔ JSON نسخه‌دار.
 *
 * قواعد:
 * - دادهٔ خراب یا نسخهٔ ناشناخته هرگز باعث کرش نمی‌شود؛ `loadSave` مقدار null می‌دهد.
 * - نسخه‌های قدیمی‌تر در آینده از طریق `migrateSave` به نسخهٔ جاری تبدیل می‌شوند.
 * - نوشتن، `updatedAt` را به‌روز می‌کند و نسخهٔ جاری را تضمین می‌کند.
 */

export const SAVE_KEY = 'misaq.save';
export const SAVE_VERSION = 2;

export const MISSION_RATINGS = ['silent', 'clean', 'bloody'] as const;
export type MissionRating = (typeof MISSION_RATINGS)[number];

/** چک‌پوینت ذخیره‌شده (فقط پس از برداشتن دفتر کل معتبر است). */
export interface SaveCheckpoint {
  missionId: string;
  evidenceTaken: true;
  targetDone: boolean;
}

export interface PlayerProfile {
  /** نام رمزی مأمور فعال؛ null یعنی هنوز مأموری انتخاب نشده است. */
  callsign: string | null;
  credits: number;
  intel: number;
  heat: number;
  /** نام رمزی مأمورانی که از دست رفته‌اند (یادبود سلول). */
  fallenOperatives: string[];
  /** ردهٔ پرونده‌های باز‌شده در فهرست ۹ نفره. */
  unlockedDossiers: number[];
  completedMissions: Record<string, MissionRating>;
  /** تنها چک‌پوینت فعال بازی (یا null). */
  checkpoint: SaveCheckpoint | null;
}

export interface SaveData {
  version: number;
  createdAt: string;
  updatedAt: string;
  profile: PlayerProfile;
}

/** حداقل قرارداد ذخیره‌ساز سازگار با localStorage؛ برای تست قابل جایگزینی است. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** ساخت پروفایل آغازین (فقط ردهٔ ۹ — ذیل فهرست — باز است). */
export function createSave(now: Date = new Date()): SaveData {
  const timestamp = now.toISOString();
  return {
    version: SAVE_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
    profile: {
      callsign: null,
      credits: 0,
      intel: 0,
      heat: 0,
      fallenOperatives: [],
      unlockedDossiers: [9],
      completedMissions: {},
      checkpoint: null,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isDossierArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => Number.isInteger(item) && item >= 1 && item <= 9);
}

function isMissionRating(value: unknown): value is MissionRating {
  return typeof value === 'string' && (MISSION_RATINGS as readonly string[]).includes(value);
}

function isValidCompletedMissions(value: unknown): value is Record<string, MissionRating> {
  return isRecord(value) && Object.values(value).every(isMissionRating);
}

function isValidCheckpoint(value: unknown): value is SaveCheckpoint {
  if (!isRecord(value)) return false;
  return (
    typeof value.missionId === 'string' &&
    value.missionId.length > 0 &&
    value.evidenceTaken === true &&
    typeof value.targetDone === 'boolean'
  );
}

function isValidProfile(value: unknown): value is PlayerProfile {
  if (!isRecord(value)) return false;
  return (
    (value.callsign === null || typeof value.callsign === 'string') &&
    isNonNegativeNumber(value.credits) &&
    isNonNegativeNumber(value.intel) &&
    isNonNegativeNumber(value.heat) &&
    isStringArray(value.fallenOperatives) &&
    isDossierArray(value.unlockedDossiers) &&
    isValidCompletedMissions(value.completedMissions) &&
    (value.checkpoint === null || isValidCheckpoint(value.checkpoint))
  );
}

/** اعتبارسنجی ساختاری دادهٔ ذخیره (نسخهٔ جاری). */
export function isValidSaveData(value: unknown): value is SaveData {
  if (!isRecord(value)) return false;
  return (
    value.version === SAVE_VERSION &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isValidProfile(value.profile)
  );
}

/**
 * تبدیل دادهٔ خام (هر نسخه‌ای) به نسخهٔ جاری.
 * - نسخهٔ ۱ (فاز ۰): افزودن `profile.checkpoint = null` و حفظ همهٔ فیلدها.
 * - نسخهٔ جاری: اعتبارسنجی کامل؛ نسخه‌های بالاتر/ناشناخته null می‌دهند.
 */
export function migrateSave(raw: unknown): SaveData | null {
  if (!isRecord(raw)) return null;
  if (raw.version === 1) {
    const profile = raw.profile;
    if (!isRecord(profile)) return null;
    const migrated: Record<string, unknown> = {
      ...raw,
      version: SAVE_VERSION,
      profile: { ...profile, checkpoint: null },
    };
    return isValidSaveData(migrated) ? migrated : null;
  }
  if (raw.version !== SAVE_VERSION) return null;
  return isValidSaveData(raw) ? raw : null;
}

/** خواندن و اعتبارسنجی ذخیره؛ در صورت نبود/خرابی، null. */
export function loadSave(
  storage: StorageLike | null = defaultStorage(),
  key: string = SAVE_KEY,
): SaveData | null {
  if (!storage) return null;
  let rawText: string | null;
  try {
    rawText = storage.getItem(key);
  } catch {
    return null;
  }
  if (rawText === null) return null;
  try {
    return migrateSave(JSON.parse(rawText) as unknown);
  } catch {
    return null;
  }
}

/** نوشتن ذخیره با به‌روزرسانی `updatedAt`؛ نسخهٔ به‌روزشده را برمی‌گرداند. */
export function writeSave(
  save: SaveData,
  storage: StorageLike | null = defaultStorage(),
  key: string = SAVE_KEY,
  now: Date = new Date(),
): SaveData {
  const normalized: SaveData = {
    ...save,
    version: SAVE_VERSION,
    updatedAt: now.toISOString(),
    profile: {
      ...save.profile,
      fallenOperatives: [...save.profile.fallenOperatives],
      unlockedDossiers: [...save.profile.unlockedDossiers],
      completedMissions: { ...save.profile.completedMissions },
      checkpoint: save.profile.checkpoint ? { ...save.profile.checkpoint } : null,
    },
  };
  try {
    storage?.setItem(key, JSON.stringify(normalized));
  } catch {
    // حافظه پر یا غیرفعال است؛ بازی نباید کرش کند.
  }
  return normalized;
}

/** حذف ذخیره (برای شروع دوباره یا تست). */
export function removeSave(
  storage: StorageLike | null = defaultStorage(),
  key: string = SAVE_KEY,
): void {
  try {
    storage?.removeItem(key);
  } catch {
    // نادیده گرفته می‌شود.
  }
}

/** اگر ذخیره‌ای معتبر نیست، ذخیرهٔ تازه می‌سازد و می‌نویسد. */
export function ensureSave(
  storage: StorageLike | null = defaultStorage(),
  key: string = SAVE_KEY,
  now: Date = new Date(),
): SaveData {
  const existing = loadSave(storage, key);
  if (existing) return existing;
  return writeSave(createSave(now), storage, key, now);
}
