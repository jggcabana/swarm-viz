import { useEffect, useMemo, useRef } from 'react';
import type { FleetOptions, VizHandle } from '@swarmviz/core';
import { Stage } from '../Stage';
import { createHeroPlayer, heroData } from './heroScript';

/**
 * Full-width live Fleet driven by the deterministic hero script. The script's timer runs only while the
 * hero is on screen and the tab is visible, and is disposed on unmount. The stage clock is the script's
 * own clock, never the wall clock. `motion: 'auto'` follows prefers-reduced-motion: state still updates.
 */
export function HeroFleet({ height = 560 }: { height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<VizHandle<FleetOptions> | null>(null);
  const player = useRef<ReturnType<typeof createHeroPlayer> | null>(null);
  player.current ??= createHeroPlayer(() => handle.current);
  const options = useMemo(() => ({ now: () => player.current?.now() ?? 0, motion: 'auto' as const }), []);
  const data = useMemo(() => heroData(0), []);

  useEffect(() => {
    const p = player.current;
    const el = box.current;
    if (!p || !el) return undefined;
    let onScreen = typeof IntersectionObserver !== 'function';
    const sync = (): void => p.setActive(onScreen && !document.hidden);
    const io =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            onScreen = entries.some((e) => e.isIntersecting);
            sync();
          })
        : null;
    io?.observe(el);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      document.removeEventListener('visibilitychange', sync);
      io?.disconnect();
      p.dispose();
      // StrictMode re-runs this effect: hand it a fresh player.
      player.current = createHeroPlayer(() => handle.current);
    };
  }, []);

  return (
    <div ref={box} data-testid="hero">
      <Stage ref={handle} label="demo" data={data} options={options} height={height} />
    </div>
  );
}
