import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';

/**
 * ساخت نمونهٔ Phaser با اندازهٔ کامل ظرف والد.
 * در فاز ۰ فقط صحنهٔ پس‌زمینه اجرا می‌شود؛ ورودی و صدا خاموش‌اند.
 */
export function createGame(parent: HTMLElement): Phaser.Game {
  const width = Math.max(parent.clientWidth, 1);
  const height = Math.max(parent.clientHeight, 1);

  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width,
    height,
    backgroundColor: '#0b0d12',
    banner: false,
    audio: { noAudio: true },
    input: false,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width,
      height,
      expandParent: false,
    },
    render: {
      antialias: true,
      pixelArt: false,
    },
    scene: [BootScene],
  });
}
