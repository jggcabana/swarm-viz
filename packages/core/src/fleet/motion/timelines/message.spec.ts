import { describe, expect, it } from 'vitest';
import type { FleetEvent } from '../../../model/types.js';
import { fleet, makeAnchors, msg } from '../fixtures/anchors.js';
import { planMotion } from '../plan.js';
import { DEFAULT_MOTION_TOKENS as T } from '../tokens.js';
import type { MotionFrame } from '../types.js';
import { planCountXfade } from './ack.js';

const A = makeAnchors();
const AT = '2026-12-06T09:00:00Z';
const KEY = 'pending-more:b';
const many = (n: number) => Array.from({ length: n }, (_, i) => msg(`m${i}`, 'a', 'b', Date.parse(AT) + i));
const ev = (i: number): FleetEvent => ({
  type: 'message',
  at: AT,
  message: { id: `m${i}`, from: 'a', to: 'b', kind: 'work', sentAt: new Date(Date.parse(AT) + i).toISOString(), acked: false },
});
const badge = (f: MotionFrame) => f.sprites.find((s) => s.kind === 'badge') as { count: number; opacity: number } | undefined;
const plan = (i: number, motion: 'full' | 'off' = 'full') => planMotion(ev(i), fleet(many(i)), fleet(many(i + 1)), A, T, motion);

describe('message: "+N" count up on arrival', () => {
  it('shows the old count while the walker is out, then crossfades up over the drop', () => {
    const tl = plan(4)[0]!; // +2 -> +3
    expect(badge(tl.sample(1000))).toMatchObject({ count: 2, opacity: 1 });
    expect(tl.sample(1000).hide).toContain(KEY);
    const mid = tl.sample(1690);
    expect(badge(mid)!.opacity).toBeGreaterThan(0);
    expect(badge(mid)!.opacity).toBeLessThan(1);
    expect(mid.fade?.[KEY]).toBeCloseTo(1 - badge(mid)!.opacity, 10);
    expect(tl.sample(1780).fade?.[KEY]).toBeCloseTo(1, 10);
  });
  it('fades a first "+1" in from nothing', () => {
    const tl = plan(2)[0]!;
    expect(badge(tl.sample(1000))).toBeUndefined();
    expect(tl.sample(1000).hide).toContain(KEY);
    expect(tl.sample(1780).fade?.[KEY]).toBeCloseTo(1, 10);
  });
  it('leaves the count alone when the message takes a free slot', () => {
    const tl = plan(1)[0]!;
    expect(tl.sample(1000).hide).not.toContain(KEY);
    expect(tl.sample(1780).fade).toBeUndefined();
  });
  it('is one crossfade under reduced motion, and does not move with motion off', () => {
    const [x] = planCountXfade(ev(4), fleet(many(4)), fleet(many(5)), A, T);
    expect(x!.duration).toBe(T.xfade);
    expect(badge(x!.sample(0))).toMatchObject({ count: 2, opacity: 1 });
    expect(x!.sample(T.xfade).fade?.[KEY]).toBe(1);
    expect(plan(4, 'off')).toEqual([]);
  });
});

describe('message: "+N" count up when no road is drawn (hub hide, SVZ-018)', () => {
  it('crossfades the count over one xfade in the reduced route', () => {
    const roadless = { ...A, hubEnd: () => null };
    const tls = planMotion(ev(4), fleet(many(4)), fleet(many(5)), roadless, T, 'full');
    const x = tls.find((t) => t.target === KEY)!;
    expect(x.duration).toBe(T.xfade);
    expect(badge(x.sample(0))).toMatchObject({ count: 2, opacity: 1 });
    expect(x.sample(T.xfade).fade?.[KEY]).toBe(1);
  });
  it('reduced motion through the planner carries it too', () => {
    const tls = planMotion(ev(4), fleet(many(4)), fleet(many(5)), A, T, 'reduced');
    expect(tls.map((t) => t.target)).toContain(KEY);
  });
});
