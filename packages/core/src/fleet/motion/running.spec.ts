import { describe, expect, it } from 'vitest';
import { isIdle, sampleAll, startAll } from './running.js';
import type { MotionFrame, Timeline } from './types.js';

function tl(target: string, duration: number, key: string, fade?: number): Timeline {
  return {
    target,
    duration,
    sample(elapsed): MotionFrame {
      const e = Math.min(duration, Math.max(0, elapsed));
      return {
        sprites: [{ kind: 'ring', machineId: target, centre: { sx: e, sy: 0 }, rx: 1, ry: 1, scale: 1, opacity: 1 }],
        hide: [`agent:${key}`],
        ...(fade !== undefined ? { fade: { k: fade } } : {}),
      };
    },
  };
}

describe('running set', () => {
  it('starts timelines at the frame time', () => {
    const r = startAll([], [tl('x', 100, 'a')], 50);
    expect(r).toHaveLength(1);
    expect(r[0]!.startedAt).toBe(50);
    expect(isIdle(r)).toBe(false);
    expect(isIdle([])).toBe(true);
  });
  it('a new timeline on the same target replaces the running one (never queues)', () => {
    const r1 = startAll([], [tl('x', 100, 'old'), tl('y', 100, 'y')], 0);
    const r2 = startAll(r1, [tl('x', 100, 'new')], 40);
    expect(r2).toHaveLength(2);
    const { frame } = sampleAll(r2, 60);
    expect(frame.hide).toContain('agent:new');
    expect(frame.hide).not.toContain('agent:old');
    expect(frame.hide).toContain('agent:y');
  });
  it('merges sprites and hide keys, dedupes keys, and drops finished timelines', () => {
    const r = startAll([], [tl('x', 100, 'a'), tl('y', 200, 'a')], 0);
    const mid = sampleAll(r, 50);
    expect(mid.frame.sprites).toHaveLength(2);
    expect(mid.frame.hide).toEqual(['agent:a']);
    expect(mid.running).toHaveLength(2);
    const later = sampleAll(mid.running, 150);
    expect(later.frame.sprites).toHaveLength(1);
    expect(later.running).toHaveLength(1);
    const done = sampleAll(later.running, 200);
    expect(done.frame).toEqual({ sprites: [], hide: [] });
    expect(isIdle(done.running)).toBe(true);
  });
  it('merges fades by the smallest value and is deterministic', () => {
    const r = startAll([], [tl('x', 100, 'a', 0.8), tl('y', 100, 'b', 0.3)], 0);
    expect(sampleAll(r, 10).frame.fade).toEqual({ k: 0.3 });
    expect(sampleAll(r, 10)).toEqual(sampleAll(r, 10));
  });
  it('clamps a sample before the start', () => {
    const r = startAll([], [tl('x', 100, 'a')], 100);
    expect(sampleAll(r, 90).frame.sprites).toHaveLength(1);
  });
});
