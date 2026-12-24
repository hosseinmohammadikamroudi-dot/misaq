import { parseMission } from '../../src/sim/missionParser';
import { createMissionState } from '../../src/sim/mission';
import { BALANCE } from './simFixtures';
import type { GuardDef, MissionDefinition, MissionState } from '../../src/sim/types';

/** نقشهٔ صاف ۲۴×۱۶ برای تست‌های قطعی FSM (همهٔ خانه‌های داخلی قابل‌عبور، بدون دیوار). */
const FLAT_TILES: string[] = Array.from({ length: 16 }, (_, row) => {
  if (row === 0 || row === 15) return '~'.repeat(24);
  return '#' + '.'.repeat(22) + '~';
});

export interface FlatOptions {
  guards?: GuardDef[];
  camera?: Partial<MissionDefinition['camera']>;
}

const DEFAULT_GUARDS: GuardDef[] = [
  { id: 'g1', name: 'گارد یک', waypoints: [{ col: 10, row: 8, wait: 0, facing: 0 }] },
  { id: 'g2', name: 'گارد دو', waypoints: [{ col: 20, row: 12, wait: 0, facing: 0 }] },
  { id: 'g3', name: 'گارد سه', waypoints: [{ col: 20, row: 2, wait: 0, facing: 180 }] },
];

export function makeFlatMission(opts: FlatOptions = {}): MissionDefinition {
  return parseMission({
    id: 'flat-test',
    title: 'میدان تست',
    rank: 9,
    rankLabel: 'ردهٔ ۹',
    targetName: 'هدف',
    summary: 'نقشهٔ تست',
    width: 24,
    height: 16,
    tiles: FLAT_TILES,
    entry: { col: 1, row: 14 },
    extraction: { col: 1, row: 13, label: 'خروج' },
    extractionZone: { colMin: 0, colMax: 2, rowMin: 12, rowMax: 15 },
    doors: [],
    hideSpots: [{ id: 'hide', col: 12, row: 13, label: 'مخفیگاه' }],
    interactables: [
      { id: 'card', type: 'card', col: 3, row: 13, label: 'کارت', duration: 0.5, range: 1.3 },
      { id: 'evidence', type: 'evidence', col: 5, row: 13, label: 'دفتر', duration: 1.0, range: 1.3 },
    ],
    guards: opts.guards ?? DEFAULT_GUARDS,
    accountant: { id: 'a', name: 'حسابدار', waypoints: [{ col: 21, row: 3, wait: 6, facing: 0 }] },
    camera: { id: 'cam', col: 18, row: 1, baseAngle: 180, swingAngle: 0, period: 7, ...opts.camera },
    lightZones: {
      darkRects: [{ colMin: 0, colMax: 2, rowMin: 5, rowMax: 15 }],
      dockRect: { colMin: 15, colMax: 22, rowMin: 9, rowMax: 14 },
    },
  });
}

export function makeFlatState(opts: FlatOptions = {}): MissionState {
  const mission = makeFlatMission(opts);
  const state = createMissionState(mission, BALANCE, null);
  // هدف تست در گوشهٔ دور است؛ برای تست‌های FSM آن را غیرفعال می‌کنیم تا وارد معادله نشود.
  state.target.active = false;
  state.camera.disabled = true;
  return state;
}
