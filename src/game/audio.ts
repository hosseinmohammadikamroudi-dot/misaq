/**
 * لایهٔ صوتی مینیمال با WebAudio — بدون فایل صوتی؛ همهٔ نشانه‌ها با نوسان‌ساز کوتاه ساخته می‌شوند.
 * این ماژول فقط به گذرگاه رویداد گوش می‌دهد و هیچ وابستگی‌ای به Phaser یا React ندارد.
 */
import { appEvents } from '../core/eventBus';

export type SoundCue =
  | 'ui'
  | 'card'
  | 'door'
  | 'evidence'
  | 'noise'
  | 'alarm'
  | 'alarm-local'
  | 'takedown'
  | 'execute'
  | 'fusebox'
  | 'capture'
  | 'fail'
  | 'win';

interface Tone {
  freq: number;
  /** فرکانس پایان برای لغزش ملایم؛ اختیاری. */
  to?: number;
  /** تأخیر شروع نسبت به حال (ثانیه). */
  at?: number;
  dur: number;
  type: OscillatorType;
  vol: number;
}

const CUES: Record<SoundCue, readonly Tone[]> = {
  ui: [{ freq: 620, dur: 0.06, type: 'sine', vol: 0.025 }],
  card: [{ freq: 880, dur: 0.09, type: 'sine', vol: 0.045 }],
  door: [{ freq: 190, to: 140, dur: 0.16, type: 'triangle', vol: 0.06 }],
  evidence: [
    { freq: 523, dur: 0.12, type: 'sine', vol: 0.05 },
    { freq: 784, dur: 0.18, type: 'sine', vol: 0.045, at: 0.1 },
  ],
  noise: [
    { freq: 170, to: 90, dur: 0.18, type: 'triangle', vol: 0.08 },
    { freq: 520, to: 300, dur: 0.1, type: 'sawtooth', vol: 0.025 },
  ],
  alarm: [
    { freq: 311, to: 233, dur: 0.32, type: 'sawtooth', vol: 0.055 },
    { freq: 311, to: 233, dur: 0.32, type: 'sawtooth', vol: 0.055, at: 0.34 },
  ],
  'alarm-local': [
    { freq: 440, to: 349, dur: 0.22, type: 'triangle', vol: 0.06 },
    { freq: 440, to: 349, dur: 0.22, type: 'triangle', vol: 0.045, at: 0.24 },
  ],
  takedown: [{ freq: 110, to: 70, dur: 0.24, type: 'triangle', vol: 0.09 }],
  execute: [
    { freq: 130, to: 60, dur: 0.3, type: 'triangle', vol: 0.09 },
    { freq: 70, dur: 0.35, type: 'sine', vol: 0.06, at: 0.04 },
  ],
  fusebox: [{ freq: 300, to: 130, dur: 0.14, type: 'square', vol: 0.03 }],
  capture: [
    { freq: 220, to: 130, dur: 0.45, type: 'sawtooth', vol: 0.055 },
    { freq: 165, to: 98, dur: 0.5, type: 'triangle', vol: 0.06, at: 0.22 },
  ],
  fail: [
    { freq: 196, to: 147, dur: 0.4, type: 'triangle', vol: 0.05 },
    { freq: 147, to: 98, dur: 0.45, type: 'triangle', vol: 0.05, at: 0.3 },
  ],
  win: [
    { freq: 392, dur: 0.16, type: 'sine', vol: 0.055 },
    { freq: 523, dur: 0.16, type: 'sine', vol: 0.055, at: 0.14 },
    { freq: 659, dur: 0.26, type: 'sine', vol: 0.05, at: 0.28 },
    { freq: 784, dur: 0.42, type: 'sine', vol: 0.045, at: 0.44 },
  ],
};

const MASTER_LEVEL = 0.9;

class GameAudio {
  private enabled = true;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;

  constructor() {
    appEvents.on('settings:sound', ({ enabled }) => {
      this.setEnabled(enabled);
      if (enabled) this.play('ui');
    });
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(enabled ? MASTER_LEVEL : 0, this.context.currentTime, 0.015);
    }
  }

  play(cue: SoundCue): void {
    if (!this.enabled) return;
    const context = this.ensureContext();
    if (!context || !this.master) return;

    try {
      if (context.state === 'suspended') {
        void context.resume().catch(() => undefined);
      }
      const now = context.currentTime;
      for (const tone of CUES[cue]) {
        this.scheduleTone(context, tone, now);
      }
    } catch {
      // صدا یک لایهٔ اختیاری است؛ هر خطای مرورگر نباید جریان بازی را متوقف کند.
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.context) return this.context;
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.context = new Ctor();
      this.master = this.context.createGain();
      this.master.gain.value = this.enabled ? MASTER_LEVEL : 0;
      this.master.connect(this.context.destination);
      return this.context;
    } catch {
      this.context = null;
      this.master = null;
      return null;
    }
  }

  private scheduleTone(context: AudioContext, tone: Tone, now: number): void {
    if (!this.master) return;
    const start = now + (tone.at ?? 0);
    const end = start + tone.dur;

    const osc = context.createOscillator();
    osc.type = tone.type;
    osc.frequency.setValueAtTime(tone.freq, start);
    if (tone.to !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, tone.to), end);
    }

    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(tone.vol, start + Math.min(0.015, tone.dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(end + 0.03);
  }
}

export const gameAudio = new GameAudio();
