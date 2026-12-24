import { describe, expect, it } from 'vitest';
import { canHear, effectiveNoiseRadius, stepNoiseRadius, wallCutsBetween } from '../../src/sim/noise';
import { angleDiffDeg, cameraAngleAt, computeVisionPolygon, hasLineOfSight, isInCone } from '../../src/sim/los';
import {
  cellCenter,
  gridWithDoorsOpen,
  isWalkable,
  keyOf,
  neighbors8,
  openDoorAt,
  parseGrid,
  tileAt,
} from '../../src/sim/grid';
import { advanceAlongPath, findPath, nearestWalkableCell } from '../../src/sim/pathfinding';
import { parseBalance, parseMission } from '../../src/sim/missionParser';
import { applyReward, computeReward } from '../../src/sim/economy';
import {
  canExecute,
  canTakedown,
  isRearOrFlank,
  playerVisibilityFactor,
  targetSeesPlayer,
  zoneFactor,
} from '../../src/sim/operative';
import { BALANCE, MISSION, newState } from '../helpers/simFixtures';
import type { GuardRuntime, TargetRuntime } from '../../src/sim/types';

function makeGrid() {
  return parseGrid(MISSION);
}

describe('grid', () => {
  it('ابعاد ۲۴×۱۶ و انواع خانه را از JSON می‌سازد', () => {
    const grid = makeGrid();
    expect([grid.cols, grid.rows]).toEqual([24, 16]);
    expect(tileAt(grid, 1, 14)).toBe('floor');
    expect(tileAt(grid, 0, 5)).toBe('wall');
    expect(tileAt(grid, 3, 5)).toBe('container');
    expect(tileAt(grid, 12, 4)).toBe('door');
    expect(tileAt(grid, 0, 0)).toBe('water');
    expect(tileAt(grid, 99, 99)).toBe('water');
  });

  it('دیوار/کانتینر/درِ بسته مانع عبورند و درِ باز گذر دارد', () => {
    const grid = makeGrid();
    expect(isWalkable(grid, 1, 14)).toBe(true);
    expect(isWalkable(grid, 0, 5)).toBe(false);
    expect(isWalkable(grid, 3, 5)).toBe(false);
    expect(isWalkable(grid, 12, 4)).toBe(false);
    openDoorAt(grid, 12, 4);
    expect(isWalkable(grid, 12, 4)).toBe(true);
    expect(grid.openDoors).toContain(keyOf(12, 4));
  });

  it('همسایه‌های هشت‌جهته فقط داخل مرز و قابل‌عبور برمی‌گردند', () => {
    const grid = makeGrid();
    const inside = neighbors8(grid, 5, 5);
    expect(inside).toHaveLength(8);
    expect(inside).toContainEqual({ col: 6, row: 6 });
    const corridor = neighbors8(grid, 1, 14); // گوشهٔ حصار: شرق و شمال
    expect(corridor).toEqual(
      expect.arrayContaining([
        { col: 2, row: 14 },
        { col: 1, row: 13 },
      ]),
    );
    expect(neighbors8(grid, 5, 5)).not.toContainEqual({ col: 7, row: 5 }); // دیوار؟ (7,5) در باز است ولی فاصله ۲
    expect(gridWithDoorsOpen(grid).openDoors).toContain('12,4');
  });
});

describe('pathfinding', () => {
  it('مسیر مستقیم و مارپیچ با خانه‌های متصل', () => {
    const grid = makeGrid();
    const path = findPath(grid, { col: 1, row: 14 }, { col: 1, row: 10 });
    expect(path).toEqual([
      { col: 1, row: 13 },
      { col: 1, row: 12 },
      { col: 1, row: 11 },
      { col: 1, row: 10 },
    ]);
    const maze = findPath(grid, { col: 3, row: 9 }, { col: 20, row: 2 });
    expect(maze.length).toBeGreaterThan(0);
    expect(maze[maze.length - 1]).toEqual({ col: 20, row: 2 });
    // مسیر واقعاً پیوسته و قابل‌عبور است
    let prev = { col: 3, row: 9 };
    for (const cell of maze) {
      expect(isWalkable(grid, cell.col, cell.row)).toBe(true);
      expect(Math.max(Math.abs(cell.col - prev.col), Math.abs(cell.row - prev.row))).toBe(1);
      prev = cell;
    }
  });

  it('مبدأ = مقصد، مقصد نامعتبر و مسیر ناموجود آرایهٔ خالی می‌دهند', () => {
    const grid = makeGrid();
    expect(findPath(grid, { col: 5, row: 5 }, { col: 5, row: 5 })).toEqual([]);
    expect(findPath(grid, { col: 5, row: 5 }, { col: 3, row: 5 })).toEqual([]); // کانتینر
    expect(findPath(grid, { col: 1, row: 14 }, { col: 12, row: 4 })).toEqual([]); // در بسته
    const opened = gridWithDoorsOpen(grid);
    const toOffice = findPath(opened, { col: 11, row: 4 }, { col: 13, row: 4 });
    expect(toOffice).toEqual([
      { col: 12, row: 4 },
      { col: 13, row: 4 },
    ]);
  });

  it('ممنوعیت برش گوشه: از میان دو دیوار مورب عبور نمی‌کند', () => {
    const grid = parseGrid({
      ...MISSION,
      width: 5,
      height: 5,
      tiles: ['~~~~~', '~.#.~', '~#..~', '~...~', '~~~~~'],
    });
    // (2,1) و (1,2) دیوار؛ عبور مورب از (1,1) به (2,2) ممنوع است.
    const path = findPath(grid, { col: 1, row: 1 }, { col: 2, row: 2 });
    if (path.length > 0) {
      for (let i = 0; i < path.length; i += 1) {
        const prev = i === 0 ? { col: 1, row: 1 } : path[i - 1];
        const cell = path[i];
        const diagonal = cell.col !== prev.col && cell.row !== prev.row;
        if (diagonal) {
          expect(isWalkable(grid, cell.col, prev.row) && isWalkable(grid, prev.col, cell.row)).toBe(true);
        }
      }
    }
    // مسیر مستقیم دوخانه‌ای مورب نباید وجود داشته باشد
    expect(path).not.toEqual([{ col: 2, row: 2 }]);
  });

  it('nearestWalkableCell برای خانهٔ اشغال بهترین همسایه را می‌دهد و حرکت پیوسته سرعت را رعایت می‌کند', () => {
    const grid = makeGrid();
    const near = nearestWalkableCell(grid, { col: 3, row: 5 }, { x: 2.5, y: 5.5 });
    expect(near).toEqual({ col: 2, row: 5 });
    expect(nearestWalkableCell(grid, { col: 5, row: 5 }, { x: 5, y: 5 })).toEqual({ col: 5, row: 5 });

    const res = advanceAlongPath({ x: 1.5, y: 5.5 }, [{ col: 2, row: 5 }], 0, 2.0, 0.25);
    expect(res.moved).toBe(true);
    expect(res.pos.x).toBeCloseTo(2.0, 5);
    expect(res.path).toEqual([{ col: 2, row: 5 }]);
    expect(res.facing).toBeCloseTo(0, 5);
  });
});

describe('los', () => {
  const grid = makeGrid();

  it('خط دید در فضای باز برقرار و با دیوار/کانتینر/در بسته مسدود است', () => {
    expect(hasLineOfSight(grid, cellCenter({ col: 5, row: 5 }), cellCenter({ col: 5, row: 3 }))).toBe(true);
    expect(hasLineOfSight(grid, cellCenter({ col: 2, row: 4 }), cellCenter({ col: 8, row: 4 }))).toBe(false); // در/دیوار
    // کانتینر (3,5) بین (2,5) و (4,5)
    expect(hasLineOfSight(grid, cellCenter({ col: 2, row: 5 }), cellCenter({ col: 4, row: 5 }))).toBe(false);
    // در بسته (12,4) بین (11,4) و (13,4)
    expect(hasLineOfSight(grid, cellCenter({ col: 11, row: 4 }), cellCenter({ col: 13, row: 4 }))).toBe(false);
    const opened = gridWithDoorsOpen(grid);
    expect(hasLineOfSight(opened, cellCenter({ col: 11, row: 4 }), cellCenter({ col: 13, row: 4 }))).toBe(true);
  });

  it('مرزهای مخروط: ۷۰° گارد، ۴۶° دوربین، ۱۰۰° هدف و برد دقیق', () => {
    const origin = { x: 5, y: 5 };
    const at = (angleDeg: number, radius: number) => ({
      x: origin.x + Math.cos((angleDeg * Math.PI) / 180) * radius,
      y: origin.y + Math.sin((angleDeg * Math.PI) / 180) * radius,
    });
    expect(isInCone(origin, 0, 70, 7, at(34.9, 7))).toBe(true);
    expect(isInCone(origin, 0, 70, 7, at(35.1, 7))).toBe(false);
    expect(isInCone(origin, 0, 46, 8, at(22.9, 8))).toBe(true);
    expect(isInCone(origin, 0, 46, 8, at(23.1, 8))).toBe(false);
    expect(isInCone(origin, 0, 100, 4, at(49.9, 4))).toBe(true);
    expect(isInCone(origin, 0, 100, 4, at(50.1, 4))).toBe(false);
    expect(isInCone(origin, 0, 70, 7, at(0, 7.001))).toBe(false);
    expect(isInCone(origin, 0, 70, 7, origin)).toBe(true);
    expect(angleDiffDeg(350, 10)).toBeCloseTo(20, 5);
  });

  it('پالیگان دید پشت مانع را نمی‌پوشاند', () => {
    // داخل دفتر سرپرست (ستون‌های ۱۳ تا ۱۵، ردیف‌های ۳ و ۴): دیوارها و درِ بستهٔ (12,4) دید را محدود می‌کنند
    const office = cellCenter({ col: 14, row: 3 });
    const polygon = computeVisionPolygon(grid, office, 0, 70, 10, 24);
    expect(polygon.length).toBe(26);
    expect(polygon[0]).toEqual(office);
    for (const p of polygon) {
      expect(p.x).toBeGreaterThanOrEqual(13 - 1e-6);
      expect(p.x).toBeLessThanOrEqual(16 + 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(3 - 1e-6);
      expect(p.y).toBeLessThanOrEqual(5 + 1e-6);
    }
    // روبه‌شرق از راهرو: هیچ نقطه‌ای پشت سر (غرب مبدأ) نیست و دیوار انبار جلوی دید مرکزی را می‌گیرد
    const origin = cellCenter({ col: 5, row: 5 });
    const east = computeVisionPolygon(grid, origin, 0, 70, 15, 24);
    expect(Math.min(...east.map((p) => p.x))).toBeGreaterThanOrEqual(origin.x - 1e-9);
    const centerRay = east[Math.floor((east.length - 1) / 2)];
    expect(centerRay.x).toBeLessThan(12.1);
    expect(centerRay.x).toBeGreaterThan(11.5);
  });

  it('زاویهٔ دوربین سینوسی با دورهٔ ۷ ثانیه و دامنهٔ ±۲۵ درجه است', () => {
    expect(cameraAngleAt(MISSION.camera, 0)).toBeCloseTo(180, 5);
    expect(cameraAngleAt(MISSION.camera, MISSION.camera.period / 4)).toBeCloseTo(205, 5);
    expect(cameraAngleAt(MISSION.camera, (MISSION.camera.period * 3) / 4)).toBeCloseTo(155, 5);
  });
});

describe('noise', () => {
  const grid = makeGrid();

  it('شعاع قدم عادی ۲٫۵ و خزیده ۱٫۰ و شعاع طعمهٔ صوتی ۶ است', () => {
    expect(stepNoiseRadius(BALANCE, false)).toBe(2.5);
    expect(stepNoiseRadius(BALANCE, true)).toBe(1.0);
    expect(BALANCE.player.noisemakerNoise).toBe(6);
  });

  it('هر مانع ۴۰٪ کاهش و حداکثر دو برش (۴۰٪ و ۶۴٪) اعمال می‌شود', () => {
    const source = { x: 1.5, y: 5.5 };
    const listener = { x: 6.5, y: 5.5 }; // دیوار/کانتینر بین راه: ستون 3 کانتینر است
    const cuts = wallCutsBetween(grid, source, listener, 2);
    expect(cuts).toBeGreaterThan(0);
    const radius = effectiveNoiseRadius(6, grid, source, { x: 3.5, y: 5.5 }, BALANCE);
    expect(radius).toBeCloseTo(6 * 0.6, 5);
    // دو مانع: (3,5) کانتینر و دیوار (7,5)? برای دو برش از (2,5) به (8,8) استفاده می‌کنیم
    const double = effectiveNoiseRadius(10, grid, { x: 2.5, y: 5.5 }, { x: 8.5, y: 8.5 }, BALANCE);
    expect(double).toBeCloseTo(10 * 0.6 * 0.6, 5);
    // خارج از شعاع مؤثر شنیده نمی‌شود
    expect(canHear(grid, { x: 5.5, y: 5.5 }, 2.5, { x: 9.5, y: 5.5 }, BALANCE)).toBe(false);
    expect(canHear(grid, { x: 5.5, y: 5.5 }, 2.5, { x: 7.0, y: 5.5 }, BALANCE)).toBe(true);
  });
});

describe('operative', () => {
  it('ضریب نور ناحیه و سنجهٔ دید (روشن ۱٫۰، تاریک ۰٫۷، اسکله پس از فیوز ۰٫۷۵، خزیده ۰٫۸)', () => {
    expect(zoneFactor(MISSION, BALANCE, cellCenter({ col: 18, row: 2 }), false)).toBe(1.0);
    expect(zoneFactor(MISSION, BALANCE, cellCenter({ col: 5, row: 6 }), false)).toBe(0.7);
    expect(zoneFactor(MISSION, BALANCE, cellCenter({ col: 18, row: 11 }), false)).toBe(1.0);
    expect(zoneFactor(MISSION, BALANCE, cellCenter({ col: 18, row: 11 }), true)).toBe(0.75);
    expect(playerVisibilityFactor(MISSION, BALANCE, cellCenter({ col: 18, row: 11 }), false, true)).toBeCloseTo(0.75, 5);
    expect(playerVisibilityFactor(MISSION, BALANCE, cellCenter({ col: 5, row: 6 }), true, false)).toBeCloseTo(0.7 * 0.8, 5);
    expect(playerVisibilityFactor(MISSION, BALANCE, cellCenter({ col: 18, row: 2 }), false, false)).toBe(1.0);
  });

  it('خنثی‌سازی: فقط پشت/پهلو، فاصله ≤ ۱٫۲ و گارد غافل', () => {
    const guard: GuardRuntime = {
      id: 'g',
      name: 'گ',
      pos: { x: 5, y: 5 },
      facing: 0,
      mode: 'PATROL',
      attention: 0,
      waypoints: [],
      waypointIndex: 0,
      waitTimer: 0,
      path: [],
      pathTarget: null,
      stateTime: 0,
      suspiciousLowTime: 0,
      investigateTimer: 0,
      lookTimer: 0,
      lookAnchor: null,
      searchUntil: 0,
      searchOrigin: null,
      chaseLoseTimer: 0,
      repathTimer: 0,
      lastKnown: null,
      stimulusPos: null,
      down: false,
      downAt: null,
      hidden: false,
      bodySpotProgress: 0,
      seesPlayer: false,
      searchWaypointIndex: 0,
      stimulusKind: null,
      searchBound: false,
    };
    expect(canTakedown(BALANCE, guard, { x: 3.9, y: 5 })).toEqual({ ok: true }); // پشت
    expect(canTakedown(BALANCE, guard, { x: 5, y: 6 })).toEqual({ ok: true }); // پهلو
    expect(canTakedown(BALANCE, guard, { x: 6.1, y: 5 })).toEqual({ ok: false, reason: 'facing' }); // روبه‌رو
    expect(isRearOrFlank(0, { x: 5, y: 5 }, { x: 6, y: 5 })).toBe(false);
    const aware = { ...guard, attention: 0.35 };
    expect(canTakedown(BALANCE, aware, { x: 3.9, y: 5 })).toEqual({ ok: false, reason: 'guard-aware' });
    const chasing = { ...guard, mode: 'CHASE' as const };
    expect(canTakedown(BALANCE, chasing, { x: 3.9, y: 5 })).toEqual({ ok: false, reason: 'guard-aware' });
    expect(canTakedown(BALANCE, guard, { x: 3.5, y: 5 })).toEqual({ ok: false, reason: 'range' });
    const down = { ...guard, down: true };
    expect(canTakedown(BALANCE, down, { x: 3.9, y: 5 })).toEqual({ ok: false, reason: 'target-inactive' });
  });

  it('حسابدار: مخروط ۱۰۰°/۴ خانه و حس نزدیک ۱٫۲ خانه؛ هنگام اجرا حس نزدیک سرکوب می‌شود', () => {
    const grid = makeGrid();
    const target: TargetRuntime = {
      id: 'accountant',
      name: 'حسابدار',
      pos: { x: 14.5, y: 3.5 },
      facing: 0,
      active: true,
      waypoints: [],
      waypointIndex: 0,
      waitTimer: 0,
      path: [],
      pathTarget: null,
      executed: false,
    };
    expect(targetSeesPlayer(BALANCE, target, { x: 15.7, y: 4.0 }, grid)).toBe(true); // جلو، ۲ خانه
    expect(targetSeesPlayer(BALANCE, target, { x: 13.2, y: 3.5 }, grid)).toBe(false); // پشت، ۱٫۳ خانه (بیرون حس نزدیک)
    expect(targetSeesPlayer(BALANCE, target, { x: 13.5, y: 3.9 }, grid)).toBe(true); // پشت نزدیک (≤۱٫۲)
    expect(targetSeesPlayer(BALANCE, target, { x: 13.5, y: 3.9 }, grid, true)).toBe(false); // حین اجرا سرکوب
    expect(targetSeesPlayer(BALANCE, target, { x: 14.5, y: 4.2 }, grid)).toBe(true); // پهلو نزدیک
    expect(targetSeesPlayer(BALANCE, target, { x: 14.5, y: 4.2 }, grid, true)).toBe(false); // حین اجرا سرکوب
    expect(targetSeesPlayer(BALANCE, target, { x: 15.5, y: 3.5 }, grid, true)).toBe(true); // جلو داخل مخروط حین اجرا → لو می‌رود
    // شرایط آغاز اجرا
    expect(canExecute(BALANCE, target, { x: 13.5, y: 3.5 }, grid)).toEqual({ ok: true }); // پشت ≤۱٫۲
    expect(canExecute(BALANCE, target, { x: 13.2, y: 3.5 }, grid)).toEqual({ ok: false, reason: 'range' });
    expect(canExecute(BALANCE, target, { x: 15.5, y: 3.5 }, grid)).toEqual({ ok: false, reason: 'target-aware' });
  });
});

describe('economy و missionParser', () => {
  it('پاداش پایه × ضریب ارزیابی + مدرک؛ تکرار نصف می‌شود و در completedMissions ثبت می‌گردد', () => {
    const silent = computeReward(BALANCE, { rating: 'silent', evidenceTaken: true, isRepeat: false });
    expect(silent.evaluationCredits).toBe(Math.round(250 * 1.5));
    expect(silent.credits).toBe(375 + 100);
    expect(silent.intel).toBe(1);
    expect(silent.heatGain).toBe(0);

    const clean = computeReward(BALANCE, { rating: 'clean', evidenceTaken: false, isRepeat: false });
    expect([clean.credits, clean.intel, clean.heatGain]).toEqual([250, 0, 4]);

    const bloody = computeReward(BALANCE, { rating: 'bloody', evidenceTaken: true, isRepeat: true });
    expect(bloody.credits).toBe(Math.round((Math.round(250 * 0.7) + 100) * 0.5));
    expect(bloody.intel).toBe(1);

    const profile = { credits: 10, intel: 0, heat: 96, completedMissions: {} as Record<string, 'silent'> };
    applyReward(profile, 'baran-bandar', clean, 100);
    expect(profile).toEqual({ credits: 260, intel: 0, heat: 100, completedMissions: { 'baran-bandar': 'clean' } });
  });

  it('parseMission دادهٔ معتبر را می‌پذیرد و دادهٔ ناقص/نامعتبر را با خطای روشن رد می‌کند', () => {
    expect(MISSION.width).toBe(24);
    expect(MISSION.guards).toHaveLength(3);
    expect(MISSION.interactables.some((i) => i.type === 'evidence')).toBe(true);
    const raw = {
      id: 'x',
      title: 'x',
      rank: 9,
      rankLabel: 'x',
      targetName: 'x',
      summary: 'x',
      width: 5,
      height: 5,
      tiles: ['~~~~~', '~...~', '~.C.~', '~...~', '~~~~~'],
      entry: { col: 1, row: 1 },
      extraction: { col: 1, row: 1, label: 'خروج' },
      extractionZone: { colMin: 0, colMax: 1, rowMin: 0, rowMax: 1 },
      doors: [],
      hideSpots: [{ id: 'h', col: 2, row: 2, label: 'مخفیگاه' }],
      interactables: [
        { id: 'c', type: 'card', col: 1, row: 2, label: 'کارت', duration: 1, range: 1.3 },
        { id: 'e', type: 'evidence', col: 3, row: 3, label: 'دفتر', duration: 2, range: 1.3 },
      ],
      guards: [{ id: 'g1', name: 'گ', waypoints: [{ col: 3, row: 1 }] }],
      accountant: { id: 'a', name: 'ح', waypoints: [{ col: 1, row: 3 }] },
      camera: { id: 'cam', col: 3, row: 3, baseAngle: 180, swingAngle: 25, period: 7 },
      lightZones: {
        darkRects: [{ colMin: 0, colMax: 1, rowMin: 0, rowMax: 1 }],
        dockRect: { colMin: 0, colMax: 1, rowMin: 0, rowMax: 1 },
      },
    };
    expect(parseMission(raw).guards[0].id).toBe('g1');
    expect(() => parseMission({ ...raw, tiles: raw.tiles.slice(0, 4) })).toThrow(/ردیف|ابعاد/);
    expect(() => parseMission({ ...raw, entry: { col: 2, row: 2 } })).toThrow(/ورود/);
    expect(() => parseMission({ ...raw, guards: [{ id: 'g1', name: 'گ', waypoints: [{ col: 2, row: 2 }] }] })).toThrow(/عبورپذیر/);
    expect(() => parseMission({ ...raw, interactables: raw.interactables.slice(0, 1) })).toThrow(/دفتر/);
    expect(() => parseMission({ ...raw, guards: [...raw.guards, ...raw.guards] })).toThrow(/تکراری/);
    expect(() => parseBalance({ ...BALANCE, vision: { ...BALANCE.vision, fov: 'x' } })).toThrow(/fov/);
  });

  it('چک‌پوینت: هدف حذف‌شده و مدرک برداشته‌شده بازسازی می‌شود و گاردها ریست می‌شوند', () => {
    const state = newState({ missionId: 'baran-bandar', evidenceTaken: true, targetDone: true });
    expect(state.evidenceTaken).toBe(true);
    expect(state.targetDone).toBe(true);
    expect(state.target.active).toBe(false);
    expect(state.cardTaken).toBe(true);
    expect(state.interactables.find((i) => i.type === 'evidence')?.used).toBe(true);
    expect(state.interactables.find((i) => i.type === 'card')?.used).toBe(true);
    expect(state.guards.every((g) => !g.down && g.mode === 'PATROL')).toBe(true);
    expect(state.player.pos).toEqual(cellCenter(MISSION.entry));
  });
});
