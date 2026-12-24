import { useEffect } from 'react';
import { useAppStore } from '../../core/appStore';

const TOAST_DURATION_MS = 3500;

/** پیام گذرای پایین صفحه (اعلان‌های غیرمسدودکننده). */
export function Toast() {
  const toast = useAppStore((state) => state.toast);
  const toastSeq = useAppStore((state) => state.toastSeq);
  const clearToast = useAppStore((state) => state.clearToast);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(clearToast, TOAST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [toast, toastSeq, clearToast]);

  if (!toast) return null;

  return (
    <div key={toastSeq} className="toast" role="status" aria-live="polite" data-testid="toast">
      <span className="toast__mark" aria-hidden="true">
        ◆
      </span>
      <span>{toast}</span>
    </div>
  );
}
