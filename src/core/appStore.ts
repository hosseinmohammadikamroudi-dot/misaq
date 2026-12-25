import { create } from 'zustand';
import { BALANCE, MISSION, MISSION_ID } from './gameData';
import { ensureCallsign, substituteOperative } from './roster';
import { appEvents } from './eventBus';
import { ensureSave, writeSave } from '../save/saveManager';
import type { PlayerProfile, SaveData } from '../save/saveManager';
import { applyReward, computeReward } from '../sim/economy';
import type { RewardBreakdown } from '../sim/economy';
import type {
  MissionCheckpoint,
  MissionCommand,
  MissionEvent,
  MissionHudSnapshot,
  MissionRating,
  MissionStats,
} from '../sim/types';

export type Screen = 'menu' | 'hub' | 'briefing' | 'mission' | 'result';
export type ModalKind = null | 'guide' | 'settings' | 'pause';

export interface SubstitutionInfo {
  fallen: string;
  replacement: string;
  fallenCount: number;
  evidenceTaken: boolean;
  targetDone: boolean;
}

export interface SoftFailInfo {
  message: string;
  hasCheckpoint: boolean;
}

export interface MissionResultInfo {
  missionId: string;
  missionTitle: string;
  callsign: string;
  rating: MissionRating;
  evidenceTaken: boolean;
  stats: MissionStats;
  reward: RewardBreakdown;
  isRepeat: boolean;
  totals: { credits: number; intel: number; heat: number; fallenCount: number };
}

interface AppState {
  // پیام گذرا
  toast: string | null;
  toastSeq: number;
  showToast: (message: string) => void;
  clearToast: () => void;

  // ذخیره و ناوبری
  booted: boolean;
  save: SaveData | null;
  screen: Screen;
  modal: ModalKind;

  // اجرای جاری مأموریت
  runId: number;
  runCallsign: string;
  hud: MissionHudSnapshot | null;
  substitution: SubstitutionInfo | null;
  softFail: SoftFailInfo | null;
  result: MissionResultInfo | null;

  // منوی توقف
  /** آیا گشودن منوی توقف، مکث تاکتیکی را روشن کرده است (برای بازگرداندنش هنگام بستن)؟ */
  pauseMenuDidPause: boolean;

  // صدا
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;

  // کنش‌ها
  boot: () => void;
  openHub: () => void;
  openMenu: () => void;
  openBriefing: () => void;
  openModal: (modal: Exclude<ModalKind, null>) => void;
  closeModal: () => void;
  openPauseMenu: (pausedAtOpen: boolean) => void;
  closePauseMenu: () => void;
  startMission: (options?: { resume?: boolean }) => void;
  continueAfterCapture: () => void;
  continueAfterSoftFail: () => void;
  returnToHub: () => void;
  setHud: (hud: MissionHudSnapshot) => void;
  handleMissionEvent: (event: MissionEvent) => void;
  sendCommand: (command: MissionCommand) => void;
}

/** برچسب دکمهٔ کارت پرونده در هاب/بریفینگ بر اساس وضعیت ذخیره. */
export function missionCtaLabel(profile: PlayerProfile): string {
  if (profile.checkpoint && profile.checkpoint.missionId === MISSION_ID) return 'ادامه';
  if (profile.completedMissions[MISSION_ID]) return 'تکرار مأموریت';
  return 'شروع';
}

/** آیا چک‌پوینت ذخیره‌شده برای مأموریت جاری معتبر است؟ */
export function activeCheckpoint(profile: PlayerProfile): MissionCheckpoint | null {
  const cp = profile.checkpoint;
  if (!cp || cp.missionId !== MISSION_ID || cp.evidenceTaken !== true) return null;
  return { missionId: MISSION_ID, evidenceTaken: true, targetDone: Boolean(cp.targetDone) };
}

function emitStart(payloadMeta: { runId: number; callsign: string; checkpoint: MissionCheckpoint | null }): void {
  appEvents.emit('mission:start', {
    runId: payloadMeta.runId,
    callsign: payloadMeta.callsign,
    checkpoint: payloadMeta.checkpoint,
    targetName: MISSION.targetName,
  });
}

export const useAppStore = create<AppState>((set, get) => ({
  toast: null,
  toastSeq: 0,
  showToast: (message) =>
    set((state) => ({
      toast: message,
      toastSeq: state.toastSeq + 1,
    })),
  clearToast: () => set({ toast: null }),

  booted: false,
  save: null,
  screen: 'menu',
  modal: null,

  runId: 0,
  runCallsign: '',
  hud: null,
  substitution: null,
  softFail: null,
  result: null,
  pauseMenuDidPause: false,

  soundEnabled: true,
  setSoundEnabled: (enabled) => {
    set({ soundEnabled: enabled });
    appEvents.emit('settings:sound', { enabled });
  },

  boot: () => {
    const save = ensureSave();
    const before = save.profile.callsign;
    const callsign = ensureCallsign(save.profile);
    const next = callsign !== before ? writeSave(save) : save;
    set({ save: next, booted: true });
  },

  openHub: () => set({ screen: 'hub', modal: null, result: null, hud: null }),
  openMenu: () => {
    const state = get();
    if (state.screen === 'mission' || state.screen === 'result') {
      appEvents.emit('mission:stop', null);
    }
    set({
      screen: 'menu',
      modal: null,
      hud: null,
      substitution: null,
      softFail: null,
      result: null,
      pauseMenuDidPause: false,
    });
  },
  openBriefing: () => set({ screen: 'briefing', modal: null }),
  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null, pauseMenuDidPause: false }),

  openPauseMenu: (pausedAtOpen) => {
    const state = get();
    if (state.screen !== 'mission' || state.modal !== null) return;
    const didPause = !pausedAtOpen;
    if (didPause) appEvents.emit('mission:command', { type: 'togglePause' });
    set({ modal: 'pause', pauseMenuDidPause: didPause });
  },

  closePauseMenu: () => {
    const state = get();
    if (state.modal !== 'pause') return;
    if (state.pauseMenuDidPause) {
      appEvents.emit('mission:command', { type: 'togglePause' });
    }
    set({ modal: null, pauseMenuDidPause: false });
  },

  startMission: (options) => {
    const state = get();
    const save = state.save;
    if (!save) return;
    const profile = save.profile;
    const resume = Boolean(options?.resume);
    const checkpoint = resume ? activeCheckpoint(profile) : null;
    if (!resume) profile.checkpoint = null;
    const callsign = ensureCallsign(profile);
    const saved = writeSave(save);
    const runId = state.runId + 1;
    set({
      save: saved,
      runId,
      runCallsign: callsign,
      screen: 'mission',
      modal: null,
      pauseMenuDidPause: false,
      hud: null,
      substitution: null,
      softFail: null,
      result: null,
    });
    emitStart({ runId, callsign, checkpoint });
  },

  continueAfterCapture: () => {
    const state = get();
    const save = state.save;
    if (!save) return;
    const checkpoint = activeCheckpoint(save.profile);
    const callsign = ensureCallsign(save.profile);
    const saved = writeSave(save);
    const runId = state.runId + 1;
    set({
      save: saved,
      runId,
      runCallsign: callsign,
      screen: 'mission',
      modal: null,
      pauseMenuDidPause: false,
      hud: null,
      substitution: null,
      softFail: null,
      result: null,
    });
    emitStart({ runId, callsign, checkpoint });
  },

  continueAfterSoftFail: () => {
    const state = get();
    const save = state.save;
    if (!save) return;
    const checkpoint = activeCheckpoint(save.profile);
    const callsign = ensureCallsign(save.profile);
    const runId = state.runId + 1;
    set({
      runId,
      runCallsign: callsign,
      screen: 'mission',
      modal: null,
      pauseMenuDidPause: false,
      hud: null,
      substitution: null,
      softFail: null,
      result: null,
    });
    emitStart({ runId, callsign, checkpoint });
  },

  returnToHub: () => {
    const state = get();
    if (state.screen === 'mission' || state.screen === 'result') {
      appEvents.emit('mission:stop', null);
    }
    const saved = state.save ? writeSave(state.save) : state.save;
    set({
      save: saved,
      screen: 'hub',
      modal: null,
      pauseMenuDidPause: false,
      hud: null,
      substitution: null,
      softFail: null,
      result: null,
    });
  },

  setHud: (hud) => {
    const state = get();
    if (hud.runId !== state.runId) return;
    if (state.screen !== 'mission') return;
    set({ hud });
  },

  handleMissionEvent: (event) => {
    const current = get();
    if (current.screen !== 'mission') return;

    switch (event.type) {
      case 'toast':
        current.showToast(event.message);
        return;

      case 'checkpoint': {
        const save = current.save;
        if (!save || !event.checkpoint.evidenceTaken) return;
        save.profile.checkpoint = {
          missionId: MISSION_ID,
          evidenceTaken: true,
          targetDone: event.checkpoint.targetDone,
        };
        set({ save: writeSave(save) });
        return;
      }

      case 'captured': {
        const save = current.save;
        if (!save) return;
        const profile = save.profile;
        // فقط چک‌پوینت معتبر (برداشتن دفتر کل) نگه داشته می‌شود؛ مرگ پیش از آن یعنی شروع از آغاز.
        profile.checkpoint = event.evidenceTaken
          ? { missionId: MISSION_ID, evidenceTaken: true, targetDone: event.targetDone }
          : null;
        const substitution = substituteOperative(profile);
        const saved = writeSave(save);
        set({
          save: saved,
          substitution: {
            fallen: substitution.fallen,
            replacement: substitution.replacement,
            fallenCount: substitution.fallenCount,
            evidenceTaken: event.evidenceTaken,
            targetDone: event.targetDone,
          },
        });
        return;
      }

      case 'soft-fail': {
        const save = current.save;
        set({
          softFail: {
            message: event.message,
            hasCheckpoint: Boolean(save && activeCheckpoint(save.profile)),
          },
        });
        return;
      }

      case 'won': {
        const save = current.save;
        if (!save) return;
        const profile = save.profile;
        const isRepeat = Boolean(profile.completedMissions[MISSION_ID]);
        const reward = computeReward(BALANCE, {
          rating: event.rating,
          evidenceTaken: event.evidenceTaken,
          isRepeat,
        });
        applyReward(profile, MISSION_ID, reward, BALANCE.heat.max);
        profile.checkpoint = null;
        const saved = writeSave(save);
        set({
          save: saved,
          hud: null,
          modal: null,
          pauseMenuDidPause: false,
          screen: 'result',
          result: {
            missionId: MISSION_ID,
            missionTitle: MISSION.title,
            callsign: ensureCallsign(profile),
            rating: event.rating,
            evidenceTaken: event.evidenceTaken,
            stats: { ...event.stats },
            reward,
            isRepeat,
            totals: {
              credits: profile.credits,
              intel: profile.intel,
              heat: profile.heat,
              fallenCount: profile.fallenOperatives.length,
            },
          },
        });
        return;
      }

      default:
        // سایر رویدادها (آلارم، فیوز، جسد و ...) توسط HUD/صحنه نمایش داده می‌شوند.
        return;
    }
  },

  sendCommand: (command) => {
    appEvents.emit('mission:command', command);
  },
}));
