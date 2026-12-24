import { create } from 'zustand';

/** وضعیت سبک رابط کاربری (پیام‌های گذرا و در آینده صفحه‌ها). */
interface AppState {
  toast: string | null;
  toastSeq: number;
  showToast: (message: string) => void;
  clearToast: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  toast: null,
  toastSeq: 0,
  showToast: (message) =>
    set((state) => ({
      toast: message,
      toastSeq: state.toastSeq + 1,
    })),
  clearToast: () => set({ toast: null }),
}));
