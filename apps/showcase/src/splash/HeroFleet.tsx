import { useEffect, useMemo, useRef, useState } from 'react';
import type { FleetOptions, VizHandle } from '@swarmviz/core';
import { Stage } from '../Stage';
import { createHeroPlayer, heroData } from './heroScript';

/** Below this width the hero plays the three-machine loop, so the drawing stays legible on a phone. */
const NARROW = '(max-width: 639px)';
const isNarrow = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches;

/**
 * Full-width live Fleet driven by the deterministic hero script. The script's timer runs only while the
 * hero is on screen and the tab is visible, and is disposed on unmount. The stage clock is the script's
 * own clock, never the wall clock. `motion: 'auto'` follows prefers-reduced-motion: state still updates.
 */
export function HeroFleet({ height = 560 }: { height?: number }) {
  const [narrow, setNarrow] = useState(isNarrow);
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<VizHandle<FleetOptions> | null>(null);
  const player = useRef<ReturnType<typeof createHeroPlayer> | null>(null);
  const options = useMemo(() => ({ now: () => player.current?.now() ?? 0, motion: 'auto' as const }), []);
  const data = useMemo(() => heroData(0, narrow), [narrow]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(NARROW);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const p = createHeroPlayer(() => handle.current, narrow);
    player.current = p;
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
    };
  }, [narrow]);

  return (
    <div ref={box} data-testid="hero">
      <Stage ref={handle} label="demo" data={data} options={options} height={narrow ? 380 : height} />
    </div>
  );
}
