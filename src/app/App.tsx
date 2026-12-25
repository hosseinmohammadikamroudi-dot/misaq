import { useEffect } from 'react';
import { useAppStore } from '../core/appStore';
import { appEvents } from '../core/eventBus';
import { PhaserHost } from '../game/PhaserHost';
import { ModalHost } from './components/ModalHost';
import { SoftFailOverlay, SubstitutionOverlay } from './components/Overlays';
import { Toast } from './components/Toast';
import { BriefingScreen } from './screens/BriefingScreen';
import { HubScreen } from './screens/HubScreen';
import { MainMenu } from './screens/MainMenu';
import { MissionScreen } from './screens/MissionScreen';
import { ResultScreen } from './screens/ResultScreen';

/** ریشهٔ اپلیکیشن: بوم Phaser در پس‌زمینه، رابط React در پیش‌زمینه و پل رویدادها. */
export function App() {
  const boot = useAppStore((state) => state.boot);
  const screen = useAppStore((state) => state.screen);
  const showToast = useAppStore((state) => state.showToast);
  const handleMissionEvent = useAppStore((state) => state.handleMissionEvent);
  const setHud = useAppStore((state) => state.setHud);
  const openPauseMenu = useAppStore((state) => state.openPauseMenu);

  // راه‌اندازی ذخیره/مأمور فعال و اتصال رویدادهای Phaser و شبیه‌سازی به استور.
  useEffect(() => {
    const unsubscribers = [
      appEvents.on('mission:event', (event) => handleMissionEvent(event)),
      appEvents.on('mission:hud', (hud) => setHud(hud)),
      appEvents.on('mission:menu-request', ({ paused }) => openPauseMenu(paused)),
      appEvents.on('app:notice', ({ message }) => showToast(message)),
    ];
    boot();

    return () => {
      for (const unsubscribe of unsubscribers) unsubscribe();
    };
  }, [boot, handleMissionEvent, setHud, openPauseMenu, showToast]);

  return (
    <div className={`app app--${screen}`}>
      <PhaserHost />
      {screen === 'menu' ? <div className="app__shade" aria-hidden="true" /> : null}
      <div className="app__ui">
        {screen === 'menu' ? <MainMenu /> : null}
        {screen === 'hub' ? <HubScreen /> : null}
        {screen === 'briefing' ? <BriefingScreen /> : null}
        {screen === 'mission' ? <MissionScreen /> : null}
        {screen === 'result' ? <ResultScreen /> : null}
      </div>
      <ModalHost />
      <SubstitutionOverlay />
      <SoftFailOverlay />
      <Toast />
    </div>
  );
}
