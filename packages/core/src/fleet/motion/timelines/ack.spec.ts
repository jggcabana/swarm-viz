import { describe, expect, it } from 'vitest';
import type { FleetEvent } from '../../../model/types.js';
import { fleet, makeAnchors, msg } from '../fixtures/anchors.js';
import { planMotion } from '../plan.js';
import { DEFAULT_MOTION_TOKENS as T } from '../tokens.js';
import type { MotionFrame, MotionSprite } from '../types.js';
import { planCountXfade, plusAt } from './ack.js';

const A = makeAnchors();
const AT = '2026-12-06T09:00:00Z';
const KEY = 'pending-more:b';
const ack = (id: string): FleetEvent => ({ type: 'message-ack', at: AT, messageId: id });
const pending = (n: number) => Array.from({ length: n }, (_, i) => msg(`m${i}`, 'a', 'b', i + 1));
const acked = (n: number, id: string) => pending(n).map((m) => (m.id === id ? { ...m, acked: true } : m));
const badge = (f: MotionFrame) => f.sprites.find((s) => s.kind === 'badge') as Extract<MotionSprite, { kind: 'badge' }> | undefined;
const token = (f: MotionFrame, id: string) =>
  f.sprites.find((s) => s.kind === 'token' && s.messageId === id) as Extract<MotionSprite, { kind: 'token' }>;
const plus = plusAt(A.controllerFeet('b')!, 1);

function run(n: number, id: string) {
  return planMotion(ack(id), fleet(pending(n)), fleet(acked(n, id)), A, T, 'full')[0]!;
}

describe('ack: "+N" count down (SPEC 12.2)', () => {
  const tl = run(5, 'm0'); // +3 -> +2
  it('keeps the old count, then crossfades to the new one over 880-1120', () => {
    expect(tl.duration).toBe(1120);
    const early = tl.sample(500);
    expect(badge(early)).toMatchObject({ count: 3, opacity: 1, at: plus });
    expect(early.hide).toContain(KEY);
    const mid = tl.sample(1000);
    const b = badge(mid)!;
    expect(b.opacity).toBeGreaterThan(0);
    expect(b.opacity).toBeLessThan(1);
    expect(mid.hide).not.toContain(KEY);
    expect(mid.fade?.[KEY]).toBeCloseTo(1 - b.opacity, 10);
    expect(badge(tl.sample(1120))?.opacity).toBeCloseTo(0, 10);
    expect(tl.sample(1120).fade?.[KEY]).toBeCloseTo(1, 10);
  });
  it('is pure', () => expect(tl.sample(1000)).toEqual(tl.sample(1000)));
});

describe('ack: count to zero', () => {
  it('fades the last "+1" out', () => {
    const tl = run(3, 'm0');
    expect(tl.duration).toBe(1120);
    expect(badge(tl.sample(500))).toMatchObject({ count: 1, opacity: 1 });
    expect(badge(tl.sample(1120))?.opacity).toBeCloseTo(0, 10);
  });
});

describe('ack: slot 1 frees (SVZ-011 proposal)', () => {
  it('slides the overflow token from "+N" into slot 1 over 880-1120 and counts down', () => {
    const tl = run(4, 'm1'); // +2 -> +1
    expect(tl.duration).toBe(1120);
    expect(token(tl.sample(880), 'm2').at).toEqual(plus);
    expect(token(tl.sample(1120), 'm2').at).toEqual(A.pendingSlot('b', 1));
    expect(tl.sample(1000).hide).toContain('pending:m2');
    expect(badge(tl.sample(500))?.count).toBe(2);
  });
  it('slides nothing and plans no badge without overflow', () => {
    const tl = run(2, 'm1');
    expect(tl.duration).toBe(880);
    expect(badge(tl.sample(880))).toBeUndefined();
  });
});

describe('ack: reduced motion and off', () => {
  const before = fleet(pending(5));
  const after = fleet(acked(5, 'm0'));
  it('is one xfade crossfade of the count', () => {
    const [tl] = planCountXfade(ack('m0'), before, after, A, T);
    expect(tl!.target).toBe(KEY);
    expect(tl!.duration).toBe(T.xfade);
    expect(badge(tl!.sample(0))).toMatchObject({ count: 3, opacity: 1 });
    expect(badge(tl!.sample(T.xfade))?.opacity).toBe(0);
    expect(tl!.sample(T.xfade).fade?.[KEY]).toBe(1);
  });
  it('plans nothing when the count is unchanged, and nothing moves with motion off', () => {
    expect(planCountXfade(ack('m0'), fleet(pending(2)), fleet(acked(2, 'm0')), A, T)).toEqual([]);
    expect(planMotion(ack('m0'), before, after, A, T, 'off')).toEqual([]);
  });
});

describe('ack: overflow token (no slot)', () => {
  it('crossfades only the count down over 880-1120, no token or check', () => {
    const tl = planMotion(ack('m3'), fleet(pending(5)), fleet(acked(5, 'm3')), A, T, 'full')[0]!; // +3 -> +2
    expect(tl.target).toBe(KEY);
    expect(tl.duration).toBe(1120);
    expect(tl.sample(500).sprites.map((s) => s.kind)).toEqual(['badge']);
    expect(badge(tl.sample(500))).toMatchObject({ count: 3, opacity: 1 });
    expect(tl.sample(1120).fade?.[KEY]).toBeCloseTo(1, 10);
  });
  it('is part of the reduced crossfade too, via the reduced planner', () => {
    const tls = planMotion(ack('m3'), fleet(pending(5)), fleet(acked(5, 'm3')), A, T, 'reduced');
    expect(tls.some((t) => t.target === KEY && t.duration === T.xfade)).toBe(true);
  });
});
