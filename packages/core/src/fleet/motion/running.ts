/** Pure running-set helpers for the scene's frame loop (SPEC §12: motion never queues). */
import type { Millis } from '../../model/types.js';
import type { DrawKey, MotionFrame, MotionSprite, RunningTimeline, Timeline } from './types.js';

/** Start timelines at frame time `now`. A newer timeline on a running `target` replaces (jumps to end) the old one. */
export function startAll(
  running: readonly RunningTimeline[],
  timelines: readonly Timeline[],
  now: Millis,
): readonly RunningTimeline[] {
  if (timelines.length === 0) return running;
  const targets = new Set(timelines.map((t) => t.target));
  return [
    ...running.filter((r) => !targets.has(r.timeline.target)),
    ...timelines.map((timeline) => ({ timeline, startedAt: now })),
  ];
}

/** Merge every running timeline's frame at `now`; finished timelines are dropped. */
export function sampleAll(
  running: readonly RunningTimeline[],
  now: Millis,
): { frame: MotionFrame; running: readonly RunningTimeline[] } {
  const sprites: MotionSprite[] = [];
  const hide = new Set<DrawKey>();
  let fade: Record<string, number> | undefined;
  const alive: RunningTimeline[] = [];
  for (const r of running) {
    const elapsed = now - r.startedAt;
    if (elapsed >= r.timeline.duration) continue;
    alive.push(r);
    const f = r.timeline.sample(Math.max(0, elapsed));
    sprites.push(...f.sprites);
    for (const k of f.hide) hide.add(k);
    if (f.fade) {
      fade ??= {};
      for (const [k, v] of Object.entries(f.fade)) fade[k] = Math.min(fade[k] ?? 1, v);
    }
  }
  const frame: MotionFrame = { sprites, hide: [...hide], ...(fade ? { fade } : {}) };
  return { frame, running: alive };
}

export function isIdle(running: readonly RunningTimeline[]): boolean {
  return running.length === 0;
}
