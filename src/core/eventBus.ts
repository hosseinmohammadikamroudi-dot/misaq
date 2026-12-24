/**
 * گذرگاه رویداد تایپ‌شده برای ارتباط بخش‌های مستقل بازی
 * (رابط کاربری، صحنه‌های Phaser، منطق شبیه‌سازی و ذخیره‌سازی).
 */

export type Listener<T> = (payload: T) => void;

export class TypedEventBus<Events> {
  private readonly listeners = new Map<keyof Events, Set<Listener<unknown>>>();

  /** ثبت شنونده؛ تابع بازگشتی، شنونده را حذف می‌کند. */
  on<K extends keyof Events>(event: K, listener: Listener<Events[K]>): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    bucket.add(listener as Listener<unknown>);
    return () => this.off(event, listener);
  }

  off<K extends keyof Events>(event: K, listener: Listener<Events[K]>): void {
    this.listeners.get(event)?.delete(listener as Listener<unknown>);
  }

  /** ارسال رویداد؛ اگر شنونده‌ای هنگام ارسال حذف/اضافه شود، رفتار پایدار می‌ماند. */
  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    for (const listener of [...bucket]) {
      (listener as Listener<Events[K]>)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

/** رویدادهای سراسری اپلیکیشن (فاز ۰). */
export type AppEvents = {
  'app:notice': { message: string };
  'game:boot-ready': { width: number; height: number };
};

export const appEvents = new TypedEventBus<AppEvents>();
