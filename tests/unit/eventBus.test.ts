import { describe, expect, it } from 'vitest';
import { TypedEventBus } from '../../src/core/eventBus';

interface TestEvents {
  count: number;
  note: string;
}

describe('TypedEventBus', () => {
  it('رویداد را با دادهٔ درست به همهٔ شنونده‌ها می‌رساند', () => {
    const bus = new TypedEventBus<TestEvents>();
    const seen: number[] = [];
    bus.on('count', (n) => seen.push(n));
    bus.on('count', (n) => seen.push(n * 10));

    bus.emit('count', 3);

    expect(seen).toEqual([3, 30]);
  });

  it('رویدادها از هم جدا هستند', () => {
    const bus = new TypedEventBus<TestEvents>();
    const notes: string[] = [];
    bus.on('note', (value) => notes.push(value));

    bus.emit('count', 5);
    expect(notes).toEqual([]);

    bus.emit('note', 'سلام');
    expect(notes).toEqual(['سلام']);
  });

  it('تابع بازگشتی on، شنونده را حذف می‌کند', () => {
    const bus = new TypedEventBus<TestEvents>();
    let calls = 0;
    const unsubscribe = bus.on('note', () => {
      calls += 1;
    });

    bus.emit('note', 'اول');
    unsubscribe();
    unsubscribe(); // حذف دوباره نباید خطا بدهد
    bus.emit('note', 'دوم');

    expect(calls).toBe(1);
  });

  it('off فقط شنوندهٔ مشخص را حذف می‌کند', () => {
    const bus = new TypedEventBus<TestEvents>();
    const seen: string[] = [];
    const first = (value: number) => seen.push(`first:${value}`);
    const second = (value: number) => seen.push(`second:${value}`);
    bus.on('count', first);
    bus.on('count', second);

    bus.off('count', first);
    bus.emit('count', 2);

    expect(seen).toEqual(['second:2']);
  });

  it('حذف شنونده در میانهٔ emit، شنونده‌های باقی‌ماندهٔ همان ارسال را قطع نمی‌کند', () => {
    const bus = new TypedEventBus<TestEvents>();
    const seen: string[] = [];
    const offSecond = bus.on('note', (value) => seen.push(`second:${value}`));

    bus.on('note', (value) => {
      seen.push(`first:${value}`);
      offSecond();
    });

    bus.emit('note', '۱');
    bus.emit('note', '۲');

    // شنونده‌ها به ترتیب ثبت اجرا می‌شوند و حذف، از ارسال بعدی اثر می‌گذارد.
    expect(seen).toEqual(['second:۱', 'first:۱', 'first:۲']);
  });

  it('بدون شنونده و پس از clear() امن است', () => {
    const bus = new TypedEventBus<TestEvents>();
    let calls = 0;
    bus.on('note', () => {
      calls += 1;
    });

    bus.clear();
    expect(() => bus.emit('note', 'بی‌کس')).not.toThrow();
    expect(() => bus.emit('count', 1)).not.toThrow();
    expect(calls).toBe(0);
  });
});
