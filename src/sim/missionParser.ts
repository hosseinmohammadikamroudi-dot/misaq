import type {
  Balance,
  CameraDef,
  Cell,
  GuardDef,
  InteractableDef,
  MissionDefinition,
  RectZone,
  Waypoint,
} from './types';

const VALID_TILE_CHARS = new Set(['.', '#', 'C', 'D', '~']);

function fail(message: string): never {
  throw new Error(`دادهٔ مأموریت نامعتبر است: ${message}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) fail(`${label} باید رشتهٔ غیرخالی باشد.`);
  return value;
}

function requireFinite(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${label} باید عدد متناهی باشد.`);
  return value;
}

function requireCell(value: unknown, label: string, width: number, height: number): Cell {
  if (!isRecord(value)) fail(`${label} باید مختصات داشته باشد.`);
  const col = value.col;
  const row = value.row;
  if (typeof col !== 'number' || typeof row !== 'number' || !Number.isInteger(col) || !Number.isInteger(row)) {
    fail(`${label} باید ستون/ردیف صحیح داشته باشد.`);
  }
  if (col < 0 || row < 0 || col >= width || row >= height) {
    fail(`${label} (${col}،${row}) خارج از مرز نقشه است.`);
  }
  return { col, row };
}

function parseWaypoints(
  value: unknown,
  label: string,
  raw: Record<string, unknown>,
  width: number,
  height: number,
): Waypoint[] {
  if (!Array.isArray(value) || value.length === 0) fail(`${label}: دست‌کم یک نقطهٔ گشت لازم است.`);
  const tiles = raw.tiles as string[];
  return value.map((item, index) => {
    const cell = requireCell(item, `${label}[${index}]`, width, height);
    const ch = tiles[cell.row]?.[cell.col];
    if (ch !== '.') fail(`${label}[${index}] (${cell.col}،${cell.row}) روی خانهٔ عبورپذیر نیست («${ch ?? '?'}»).`);
    const wp: Waypoint = { ...cell };
    if (isRecord(item)) {
      if (item.wait !== undefined) wp.wait = requireFinite(item.wait, `${label}[${index}].wait`);
      if (item.facing !== undefined) wp.facing = requireFinite(item.facing, `${label}[${index}].facing`);
    }
    return wp;
  });
}

function validateRect(value: unknown, label: string, width: number, height: number): RectZone {
  if (!isRecord(value)) fail(`${label} باید مستطیل باشد.`);
  const rect: RectZone = {
    colMin: requireFinite(value.colMin, `${label}.colMin`),
    colMax: requireFinite(value.colMax, `${label}.colMax`),
    rowMin: requireFinite(value.rowMin, `${label}.rowMin`),
    rowMax: requireFinite(value.rowMax, `${label}.rowMax`),
  };
  if (rect.colMin < 0 || rect.rowMin < 0 || rect.colMax >= width || rect.rowMax >= height || rect.colMin > rect.colMax || rect.rowMin > rect.rowMax) {
    fail(`${label} خارج از مرز نقشه یا ناقص است.`);
  }
  return rect;
}

/**
 * اعتبارسنجی کامل JSON مأموریت و تبدیل به تعریف تایپ‌شده.
 * هر نقص ساختاری با پیام روشن (شامل نام بخش) خطا می‌دهد.
 */
export function parseMission(raw: unknown): MissionDefinition {
  if (!isRecord(raw)) fail('ریشهٔ داده باید شیء باشد.');
  const id = requireString(raw.id, 'id');
  const title = requireString(raw.title, 'title');
  const rank = requireFinite(raw.rank, 'rank');
  const rankLabel = requireString(raw.rankLabel, 'rankLabel');
  const targetName = requireString(raw.targetName, 'targetName');
  const summary = requireString(raw.summary, 'summary');
  const width = requireFinite(raw.width, 'width');
  const height = requireFinite(raw.height, 'height');
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 4 || height < 4) {
    fail('ابعاد نقشه باید عدد صحیح و دست‌کم ۴×۴ باشد.');
  }
  if (!Array.isArray(raw.tiles) || raw.tiles.length !== height) {
    fail(`تعداد ردیف‌های نقشه باید ${height} باشد.`);
  }
  const tiles: string[] = raw.tiles.map((line, row) => {
    if (typeof line !== 'string' || line.length !== width) {
      fail(`ردیف ${row} نقشه باید دقیقاً ${width} نویسه باشد.`);
    }
    for (const ch of line) {
      if (!VALID_TILE_CHARS.has(ch)) fail(`نویسهٔ ناشناخته «${ch}» در نقشه.`);
    }
    return line;
  });
  const normalized = { ...raw, tiles };

  const entryCell = requireCell(raw.entry, 'entry', width, height);
  if (tiles[entryCell.row][entryCell.col] !== '.') fail('نقطهٔ ورود باید روی خانهٔ عبورپذیر (.) باشد.');

  if (!isRecord(raw.extraction)) fail('extraction تعریف نشده است.');
  const extractionCell = requireCell(raw.extraction, 'extraction', width, height);
  if (tiles[extractionCell.row][extractionCell.col] !== '.') fail('نقطهٔ استخراج باید روی خانهٔ عبورپذیر باشد.');
  const extraction = {
    ...extractionCell,
    label: requireString(raw.extraction.label, 'extraction.label'),
  };
  const extractionZone = validateRect(raw.extractionZone, 'extractionZone', width, height);
  if (
    extractionCell.col < extractionZone.colMin ||
    extractionCell.col > extractionZone.colMax ||
    extractionCell.row < extractionZone.rowMin ||
    extractionCell.row > extractionZone.rowMax
  ) {
    fail('نقطهٔ استخراج باید درون ناحیهٔ استخراج باشد.');
  }

  if (!Array.isArray(raw.doors)) fail('doors تعریف نشده است.');
  const doors = raw.doors.map((door, index) => {
    const cell = requireCell(door, `doors[${index}]`, width, height);
    const doorId = requireString((door as Record<string, unknown>).id, `doors[${index}].id`);
    if (tiles[cell.row][cell.col] !== 'D') fail(`درِ «${doorId}» باید روی خانهٔ D باشد.`);
    const labelRaw = (door as Record<string, unknown>).label;
    return labelRaw === undefined ? { id: doorId, ...cell } : { id: doorId, ...cell, label: requireString(labelRaw, `doors[${index}].label`) };
  });

  if (!Array.isArray(raw.hideSpots) || raw.hideSpots.length === 0) fail('حداقل یک مخفیگاه جسد لازم است.');
  const hideIds = new Set<string>();
  const hideSpots = raw.hideSpots.map((spot, index) => {
    if (!isRecord(spot)) fail(`hideSpots[${index}] نامعتبر است.`);
    const spotId = requireString(spot.id, `hideSpots[${index}].id`);
    if (hideIds.has(spotId)) fail(`شناسهٔ تکراری مخفیگاه «${spotId}».`);
    hideIds.add(spotId);
    const cell = requireCell(spot, `hideSpots[${index}]`, width, height);
    if (tiles[cell.row][cell.col] === '#' || tiles[cell.row][cell.col] === '~') fail(`مخفیگاه «${spotId}» روی دیوار/آب است.`);
    return { id: spotId, ...cell, label: requireString(spot.label, `hideSpots[${index}].label`) };
  });

  if (!Array.isArray(raw.interactables)) fail('interactables تعریف نشده است.');
  const interactableIds = new Set<string>();
  const interactableTypes = new Set(['card', 'evidence', 'fusebox-camera', 'fusebox-lights']);
  const interactables: InteractableDef[] = raw.interactables.map((item, index) => {
    if (!isRecord(item)) fail(`interactables[${index}] نامعتبر است.`);
    const itemId = requireString(item.id, `interactables[${index}].id`);
    if (interactableIds.has(itemId)) fail(`شناسهٔ تکراری تعامل «${itemId}».`);
    interactableIds.add(itemId);
    const type = requireString(item.type, `interactables[${index}].type`);
    if (!interactableTypes.has(type)) fail(`نوع تعامل ناشناخته «${type}».`);
    const cell = requireCell(item, `interactables[${index}]`, width, height);
    if (tiles[cell.row][cell.col] === '~') fail(`تعامل «${itemId}» روی آب است.`);
    const duration = requireFinite(item.duration, `interactables[${index}].duration`);
    const range = requireFinite(item.range, `interactables[${index}].range`);
    if (duration <= 0 || range <= 0) fail(`مدت/برد تعامل «${itemId}» باید مثبت باشد.`);
    return {
      id: itemId,
      type: type as InteractableDef['type'],
      ...cell,
      label: requireString(item.label, `interactables[${index}].label`),
      duration,
      range,
    };
  });
  const hasType = (type: InteractableDef['type']): boolean => interactables.some((item) => item.type === type);
  if (!hasType('card')) fail('تعامل کارت دفتر (type=card) لازم است.');
  if (!hasType('evidence')) fail('تعامل دفتر کل (type=evidence) لازم است.');

  if (!Array.isArray(raw.guards) || raw.guards.length === 0) fail('حداقل یک گارد لازم است.');
  const guardIds = new Set<string>();
  const guards: GuardDef[] = raw.guards.map((guard, index) => {
    if (!isRecord(guard)) fail(`guards[${index}] نامعتبر است.`);
    const guardId = requireString(guard.id, `guards[${index}].id`);
    if (guardIds.has(guardId)) fail(`شناسهٔ تکراری گارد «${guardId}».`);
    guardIds.add(guardId);
    return {
      id: guardId,
      name: requireString(guard.name, `guards[${index}].name`),
      waypoints: parseWaypoints(guard.waypoints, `guards[${index}].waypoints`, normalized, width, height),
    };
  });

  if (!isRecord(raw.accountant)) fail('accountant تعریف نشده است.');
  const accountantId = requireString(raw.accountant.id, 'accountant.id');
  if (guardIds.has(accountantId)) fail('شناسهٔ حسابدار با گارد تکراری است.');
  const accountant = {
    id: accountantId,
    name: requireString(raw.accountant.name, 'accountant.name'),
    waypoints: parseWaypoints(raw.accountant.waypoints, 'accountant.waypoints', normalized, width, height),
  };

  if (!isRecord(raw.camera)) fail('camera تعریف نشده است.');
  const cameraCell = requireCell(raw.camera, 'camera', width, height);
  const camera: CameraDef = {
    id: requireString(raw.camera.id, 'camera.id'),
    ...cameraCell,
    baseAngle: requireFinite(raw.camera.baseAngle, 'camera.baseAngle'),
    swingAngle: requireFinite(raw.camera.swingAngle, 'camera.swingAngle'),
    period: requireFinite(raw.camera.period, 'camera.period'),
  };
  if (camera.period <= 0) fail('دورهٔ چرخش دوربین باید مثبت باشد.');

  if (!isRecord(raw.lightZones) || !Array.isArray(raw.lightZones.darkRects)) {
    fail('lightZones.darkRects تعریف نشده است.');
  }
  const darkRects = raw.lightZones.darkRects.map((rect, index) =>
    validateRect(rect, `lightZones.darkRects[${index}]`, width, height),
  );
  const dockRect = validateRect(raw.lightZones.dockRect, 'lightZones.dockRect', width, height);

  return {
    id,
    title,
    rank,
    rankLabel,
    targetName,
    summary,
    width,
    height,
    tiles,
    entry: entryCell,
    extraction,
    extractionZone,
    doors,
    hideSpots,
    interactables,
    guards,
    accountant,
    camera,
    lightZones: { darkRects, dockRect },
  };
}

function requireNumberFields(source: unknown, template: Record<string, number>, label: string): void {
  if (!isRecord(source)) fail(`بخش «${label}» در تعادل نیست.`);
  for (const key of Object.keys(template)) {
    const value = source[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      fail(`مقدار «${label}.${key}» باید عدد نامنفی باشد.`);
    }
  }
}

/** اعتبارسنجی ساختاری `balance.json` (همهٔ بخش‌ها و کلیدهای عددی). */
export function parseBalance(raw: unknown): Balance {
  if (!isRecord(raw)) fail('ریشهٔ balance باید شیء باشد.');
  const numericShape: Record<keyof Balance, Record<string, number>> = {
    player: {
      walkSpeed: 0,
      crouchSpeed: 0,
      noiseWalk: 0,
      noiseCrouch: 0,
      noiseStepInterval: 0,
      crouchVisibility: 0,
      standVisibility: 0,
      takedownTime: 0,
      takedownRange: 0,
      executeTime: 0,
      executeRange: 0,
      evidenceTime: 0,
      extractTime: 0,
      hideBodyTime: 0,
      fuseboxTime: 0,
      cardTime: 0,
      interactRange: 0,
      noisemakerCount: 0,
      noisemakerRange: 0,
      noisemakerFuse: 0,
      noisemakerNoise: 0,
    },
    vision: {
      fov: 0,
      range: 0,
      baseDetectTime: 0,
      suspiciousThreshold: 0,
      detectThreshold: 0,
      attentionDecay: 0,
      nearSenseRadius: 0,
    },
    guard: {
      patrolSpeed: 0,
      suspiciousExitDelay: 0,
      suspiciousToInvestigateDelay: 0,
      investigateSpeed: 0,
      investigateLookTime: 0,
      searchSpeed: 0,
      searchDuration: 0,
      chaseSpeed: 0,
      loseTime: 0,
      catchRange: 0,
      bodySpotRange: 0,
      bodySpotDelay: 0,
      alarmDuration: 0,
      alarmNearCount: 0,
    },
    camera: { fov: 0, range: 0, fillTime: 0, swingAngle: 0, period: 0 },
    target: { fov: 0, range: 0, nearRange: 0, speed: 0 },
    noise: { wallAttenuation: 0, maxBranches: 0 },
    light: { lit: 0, shade: 0, dockLit: 0, dockDark: 0 },
    evaluation: {
      silentMult: 0,
      cleanMult: 0,
      bloodyMult: 0,
      baseReward: 0,
      evidenceCredits: 0,
      evidenceIntel: 0,
      repeatFactor: 0,
    },
    heat: { silent: 0, clean: 0, bloody: 0, max: 0 },
  };
  for (const section of Object.keys(numericShape) as Array<keyof Balance>) {
    requireNumberFields(raw[section], numericShape[section], section);
  }
  if ((raw.player as Record<string, number>).walkSpeed <= 0) fail('سرعت راه‌رفتن باید مثبت باشد.');
  if ((raw.guard as Record<string, number>).alarmDuration <= 0) fail('مدت آلارم باید مثبت باشد.');
  return raw as unknown as Balance;
}
