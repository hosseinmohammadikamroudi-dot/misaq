import { useEffect, useRef, useState } from 'react';
import { appEvents } from '../core/eventBus';
import { createGame } from './createGame';

/** میزبان بوم Phaser درون درخت React؛ با unmount نمونهٔ بازی را کامل تخریب می‌کند. */
export function PhaserHost() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    // پیش از ساخت بازی مشترک می‌شویم تا رویداد آماده‌شدن از دست نرود.
    const unsubscribe = appEvents.on('game:boot-ready', () => setReady(true));
    const game = createGame(host);

    return () => {
      unsubscribe();
      game.destroy(true);
      setReady(false);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="game-host"
      data-testid="game-host"
      data-ready={ready ? 'true' : 'false'}
      aria-hidden="true"
    />
  );
}
