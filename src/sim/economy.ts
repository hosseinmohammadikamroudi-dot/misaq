import type { Balance, MissionRating } from './types';

export interface RewardInput {
  rating: MissionRating;
  evidenceTaken: boolean;
  isRepeat: boolean;
}

export interface RewardBreakdown {
  rating: MissionRating;
  base: number;
  multiplier: number;
  evaluationCredits: number;
  evidenceCredits: number;
  evidenceIntel: number;
  repeatFactor: number;
  credits: number;
  intel: number;
  heatGain: number;
}

/** پاداش پایه × ضریب ارزیابی + پاداش مدرک؛ در تکرار مأموریت، اعتبار کل نصف می‌شود. */
export function computeReward(balance: Balance, input: RewardInput): RewardBreakdown {
  const ev = balance.evaluation;
  const multiplier =
    input.rating === 'silent' ? ev.silentMult : input.rating === 'clean' ? ev.cleanMult : ev.bloodyMult;
  const evaluationCredits = Math.round(ev.baseReward * multiplier);
  const evidenceCredits = input.evidenceTaken ? ev.evidenceCredits : 0;
  const repeatFactor = input.isRepeat ? ev.repeatFactor : 1;
  const credits = Math.round((evaluationCredits + evidenceCredits) * repeatFactor);
  const intel = input.evidenceTaken ? ev.evidenceIntel : 0;
  const heatGain = balance.heat[input.rating];
  return {
    rating: input.rating,
    base: ev.baseReward,
    multiplier,
    evaluationCredits,
    evidenceCredits,
    evidenceIntel: intel,
    repeatFactor,
    credits,
    intel,
    heatGain,
  };
}

export interface RewardProfileLike {
  credits: number;
  intel: number;
  heat: number;
  completedMissions: Record<string, MissionRating>;
}

/** اعمال پاداش روی پروفایل (تغییر درجا) و ثبت نتیجه در completedMissions. */
export function applyReward(
  profile: RewardProfileLike,
  missionId: string,
  reward: RewardBreakdown,
  heatMax: number,
): void {
  profile.credits += reward.credits;
  profile.intel += reward.intel;
  profile.heat = Math.min(heatMax, profile.heat + reward.heatGain);
  profile.completedMissions[missionId] = reward.rating;
}
