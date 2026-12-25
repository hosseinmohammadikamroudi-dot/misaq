/**
 * داده‌های ثابت بازی: تعادل و مأموریت «باران بندر» یک‌بار هنگام بارگذاری ماژول تجزیه و اعتبارسنجی می‌شوند.
 */
import balanceRaw from '../data/balance.json';
import missionRaw from '../data/missions/baran-bandar.json';
import { parseBalance, parseMission } from '../sim/missionParser';

export const BALANCE = parseBalance(balanceRaw);
export const MISSION = parseMission(missionRaw);
export const MISSION_ID = MISSION.id;
