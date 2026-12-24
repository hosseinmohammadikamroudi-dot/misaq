import { useEffect } from 'react';
import { useAppStore } from '../core/appStore';
import { appEvents } from '../core/eventBus';
import { ensureSave } from '../save/saveManager';
import { PhaserHost } from '../game/PhaserHost';
import { Toast } from './components/Toast';
import { MainMenu } from './screens/MainMenu';

/** ریشهٔ اپلیکیشن: بوم Phaser در پس‌زمینه، رابط React در پیش‌زمینه. */
export function App() {
  const showToast = useAppStore((state) => state.showToast);

  // ایجاد پروندهٔ محلی در نخستین اجرا (یا اگر ذخیرهٔ موجود نامعتبر باشد).
  useEffect(() => {
    ensureSave();
  }, []);

  // پل رویدادهای سراسری به وضعیت رابط کاربری.
  useEffect(
    () =>
      appEvents.on('app:notice', ({ message }) => {
        showToast(message);
      }),
    [showToast],
  );

  return (
    <div className="app">
      <PhaserHost />
      <div className="app__shade" aria-hidden="true" />
      <div className="app__ui">
        <MainMenu />
      </div>
      <Toast />
    </div>
  );
}
