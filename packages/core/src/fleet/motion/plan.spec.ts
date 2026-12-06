import { describe, expect, it } from 'vitest';
import type { FleetEvent, FleetState, MessageData } from '../../model/types.js';
import { fleet, makeAnchors, msg, NO_ANCHORS } from './fixtures/anchors.js';
import { planMotion } from './plan.js';
import { DEFAULT_MOTION_TOKENS as T } from './tokens.js';
import type { MotionAnchors, MotionFrame, MotionSprite } from './types.js';

const A = makeAnchors();
const AT = '2026-12-05T09:00:00Z';

function msgData(id: string, from: string, to: string, extra: Partial<MessageData> = {}): MessageData {
  return { id, from, to, kind: 'work', sentAt: AT, acked: false, ...extra };
}
function sentEvent(m: MessageData): FleetEvent {
  return { type: 'message', at: AT, message: m };
}
/** `after` for a message event: the message is pending in state (sentAt epoch from the event). */
function afterWith(m: MessageData, extra: Parameters<typeof msg>[4] = {}): FleetState {
  return fleet([msg(m.id, m.from, m.to, Date.parse(m.sentAt), { kind: m.kind, ...extra })]);
}
function plan(ev: FleetEvent, before: FleetState, after: FleetState, motion: 'full' | 'reduced' | 'off' = 'full', a: MotionAnchors = A) {
  return planMotion(ev, before, after, a, T, motion);
}
function sprite<K extends MotionSprite['kind']>(f: MotionFrame, kind: K): Extract<MotionSprite, { kind: K }> | undefined {
  return f.sprites.find((s) => s.kind === kind) as Extract<MotionSprite, { kind: K }> | undefined;
}

describe('message a -> b (SPEC §12.1)', () => {
  const m = msgData('m1', 'a', 'b');
  const [tl] = plan(sentEvent(m), fleet(), afterWith(m));

  it('totals about 2960 ms at default leg length', () => {
    expect(tl?.target).toBe('message:m1');
    expect(tl?.duration).toBeCloseTo(2957.6, 2);
  });
  it('hides the home controller and the pending token until the drop lands', () => {
    const f = tl!.sample(500);
    expect(f.hide).toContain('agent:a1');
    expect(f.hide).toContain('pending:m1');
    const g = tl!.sample(1790);
    expect(g.hide).toContain('agent:a1');
    expect(g.hide).not.toContain('pending:m1');
  });
  it('hops, legs and the hub crossing land on their boundaries', () => {
    const w = (t: number) => sprite(tl!.sample(t), 'walker')!;
    expect(w(0).at).toEqual({ sx: 0, sy: 100 });
    expect(w(200).at).toEqual({ sx: 20, sy: 100 });
    expect(w(840).at.sx).toBeCloseTo(301.6, 3);
    expect(w(960).at.sx).toBeCloseTo(698.4, 3);
    expect(w(1600).at.sx).toBeCloseTo(980, 3);
    expect(w(1599).carrying).toBe('work');
    expect(w(100).carrying).toBe('work');
    expect(w(100).facing).toBe(1);
  });
  it('crosses the hub linearly', () => {
    const mid = sprite(tl!.sample(900), 'walker')!;
    expect(mid.at.sx).toBeCloseTo((301.6 + 698.4) / 2, 3);
  });
  it('drops the token 9 px into the first free slot and the walker turns', () => {
    const start = sprite(tl!.sample(1600.001), 'token')!;
    expect(start.at.sx).toBe(996);
    expect(start.at.sy).toBeCloseTo(106.5 - 9, 1);
    const end = sprite(tl!.sample(1779.9), 'token')!;
    expect(end.at.sy).toBeCloseTo(106.5, 1);
    const w = sprite(tl!.sample(1700), 'walker')!;
    expect(w.carrying).toBeUndefined();
    expect(w.facing).toBe(-1);
    expect(sprite(tl!.sample(1790), 'token')).toBeUndefined();
  });
  it('returns at x0.67, pauses 120 and hops back', () => {
    const w = (t: number) => sprite(tl!.sample(t), 'walker')!;
    expect(w(1780 + 640 * 0.67).at.sx).toBeCloseTo(698.4, 2);
    expect(w(1780 + 640 * 0.67 + 120).at.sx).toBeCloseTo(301.6, 2);
    expect(w(1780 + 640 * 0.67 * 2 + 120).at.sx).toBeCloseTo(20, 2);
    expect(w(tl!.duration).at).toEqual({ sx: 0, sy: 100 });
    expect(w(tl!.duration).facing).toBe(-1);
  });
  it('draws a dotted trail off the road once the walker leaves it', () => {
    expect(sprite(tl!.sample(100), 'trail')).toBeUndefined();
    const t = sprite(tl!.sample(520), 'trail')!;
    expect(t.points.slice(0, 2)).toEqual([20, 100]);
    expect(t.points.length).toBe(4);
    expect(sprite(tl!.sample(900), 'trail')!.points.length).toBe(6);
  });
  it('clamps elapsed and is deterministic', () => {
    expect(tl!.sample(-5)).toEqual(tl!.sample(0));
    expect(tl!.sample(1e9)).toEqual(tl!.sample(tl!.duration));
    expect(tl!.sample(777)).toEqual(tl!.sample(777));
  });
  it('slows legs by length: clamp(length/crawl, min, max)', () => {
    const far: MotionAnchors = { ...A, hubEnd: (id) => (id === 'a' ? { sx: 20 + 10000, sy: 100 } : A.hubEnd(id)) };
    const [t2] = plan(sentEvent(m), fleet(), afterWith(m), 'full', far);
    expect(t2!.duration - tl!.duration).toBeCloseTo(900 - 640 + (900 - 640) * 0.67, 1);
    const near: MotionAnchors = { ...A, hubEnd: (id) => (id === 'a' ? { sx: 25, sy: 100 } : A.hubEnd(id)) };
    const [t3] = plan(sentEvent(m), fleet(), afterWith(m), 'full', near);
    expect(t3!.duration - tl!.duration).toBeLessThan(0);
  });
  it('uses the second slot behind an older pending message', () => {
    const old = msg('old', 'a', 'b', Date.parse(AT) - 1000);
    const after = fleet([old, msg('m1', 'a', 'b', Date.parse(AT))]);
    const [t2] = plan(sentEvent(m), fleet([old]), after);
    expect(sprite(t2!.sample(1700), 'token')!.at.sx).toBe(1005);
  });
  it('carries the message kind', () => {
    const q = msgData('q', 'a', 'b', { kind: 'question' });
    const [t2] = plan(sentEvent(q), fleet(), afterWith(q));
    expect(sprite(t2!.sample(100), 'walker')!.carrying).toBe('question');
  });
});

describe('message to the Commander and from the Commander', () => {
  it('ends at the hub centre with no drop, even for WORK', () => {
    const m = msgData('c1', 'a', 'commander');
    const [tl] = plan(sentEvent(m), fleet(), afterWith(m));
    expect(tl!.duration).toBeCloseTo(200 + 640 + 120 + 120 + 428.8 + 200, 1);
    expect(sprite(tl!.sample(960), 'walker')!.at).toEqual({ sx: 500, sy: 60 });
    expect(sprite(tl!.sample(950), 'walker')!.carrying).toBe('work');
    expect(sprite(tl!.sample(1000), 'walker')!.carrying).toBeUndefined();
    expect(sprite(tl!.sample(900), 'token')).toBeUndefined();
    expect(tl!.sample(900).hide).toEqual(['agent:a1']);
  });
  it('glides a Commander-sent token alone, then drops it', () => {
    const m = msgData('g1', 'commander', 'b');
    const [tl] = plan(sentEvent(m), fleet(), afterWith(m));
    expect(tl!.duration).toBeCloseTo(120 + 640 + 180, 1);
    const f0 = tl!.sample(0);
    expect(f0.sprites).toHaveLength(1);
    expect(sprite(f0, 'walker')).toBeUndefined();
    expect(sprite(f0, 'token')!.at).toEqual({ sx: 500, sy: 60 });
    expect(f0.hide).toEqual(['pending:g1']);
    expect(sprite(tl!.sample(759), 'token')!.at.sx).toBeCloseTo(980, 0);
    expect(sprite(tl!.sample(940), 'token')!.at).toEqual({ sx: 996, sy: 106.5 });
  });
  it('plans a broadcast as one gliding token per road, released together', () => {
    const m = msgData('bc', 'commander', '*', { kind: 'other' });
    const tls = plan(sentEvent(m), fleet(), fleet());
    expect(tls.map((t) => t.target).sort()).toEqual(['message:bc@a', 'message:bc@b']);
    for (const t of tls) {
      const tok = sprite(t.sample(0), 'token')!;
      expect(tok.at).toEqual({ sx: 500, sy: 60 });
      expect(tok.msgKind).toBe('other');
    }
    expect(sprite(tls[0]!.sample(tls[0]!.duration), 'token')!.opacity).toBe(0);
  });
});

describe('ack (SPEC §12.2)', () => {
  const before = fleet([msg('m1', 'a', 'b', 1), msg('m2', 'a', 'b', 2, { kind: 'status' })]);
  const ev: FleetEvent = { type: 'message-ack', at: AT, messageId: 'm1' };
  const [tl] = plan(ev, before, before);

  it('lasts 1120 ms', () => {
    expect(tl!.target).toBe('message:m1');
    expect(tl!.duration).toBe(1120);
  });
  it('check scales 0.6 -> 1 over 160 ms', () => {
    expect(sprite(tl!.sample(0), 'check')!.scale).toBeCloseTo(0.6, 5);
    expect(sprite(tl!.sample(160), 'check')!.scale).toBe(1);
    expect(sprite(tl!.sample(80), 'check')!.scale).toBeGreaterThan(0.6);
  });
  it('holds, then fades token and check over 560-880', () => {
    expect(sprite(tl!.sample(560), 'token')!.opacity).toBe(1);
    expect(sprite(tl!.sample(720), 'token')!.opacity).toBeGreaterThan(0);
    expect(sprite(tl!.sample(720), 'token')!.opacity).toBeLessThan(1);
    expect(sprite(tl!.sample(880), 'token')!.opacity).toBe(0);
    expect(sprite(tl!.sample(880), 'check')!.opacity).toBe(0);
  });
  it('slides the next pending token 9 px into slot 0 over 880-1120', () => {
    const next = (t: number) => tl!.sample(t).sprites.find((s) => s.kind === 'token' && s.messageId === 'm2') as Extract<MotionSprite, { kind: 'token' }>;
    expect(next(500).at).toEqual({ sx: 1005, sy: 106.5 });
    expect(next(880).at).toEqual({ sx: 1005, sy: 106.5 });
    expect(next(1000).at.sx).toBeLessThan(1005);
    expect(next(1000).at.sx).toBeGreaterThan(996);
    expect(next(1120).at).toEqual({ sx: 996, sy: 106.5 });
    expect(next(1120).msgKind).toBe('status');
    expect(tl!.sample(500).hide).toContain('pending:m2');
  });
  it('plans nothing for an unknown, already-acked, Commander or overflow message', () => {
    expect(plan({ type: 'message-ack', at: AT, messageId: 'zz' }, before, before)).toEqual([]);
    const acked = fleet([msg('x', 'a', 'b', 1, { acked: true })]);
    expect(plan({ type: 'message-ack', at: AT, messageId: 'x' }, acked, acked)).toEqual([]);
    const toC = fleet([msg('y', 'a', 'commander', 1)]);
    expect(plan({ type: 'message-ack', at: AT, messageId: 'y' }, toC, toC)).toEqual([]);
    const three = fleet([msg('p', 'a', 'b', 1), msg('q', 'a', 'b', 2), msg('r', 'a', 'b', 3)]);
    // SVZ-022: the overflow token has no slot, but its "+N" count still crossfades down (a count-only timeline, no token or check).
    const overflow = plan({ type: 'message-ack', at: AT, messageId: 'r' }, three, three);
    expect(overflow.map((t) => t.target)).toEqual(['pending-more:b']);
    expect(overflow[0]!.sample(500).sprites.map((s) => s.kind)).toEqual(['badge']);
  });
});

describe('heartbeat (SPEC §12.3)', () => {
  const ev: FleetEvent = { type: 'heartbeat', at: AT, machineId: 'a' };
  const [tl] = plan(ev, fleet(), fleet());
  it('is one 600 ms ring keyed by machine', () => {
    expect(tl!.target).toBe('machine:a');
    expect(tl!.duration).toBe(600);
    const r0 = sprite(tl!.sample(0), 'ring')!;
    expect(r0.scale).toBeCloseTo(0.45, 5);
    expect(r0.opacity).toBeCloseTo(0.6, 5);
    expect(r0.rx).toBe(24);
    const r1 = sprite(tl!.sample(600), 'ring')!;
    expect(r1.scale).toBe(1);
    expect(r1.opacity).toBe(0);
  });
});

describe('task (SPEC §12.4)', () => {
  const lease: FleetEvent = { type: 'lease', at: AT, agentId: 'a1', task: { id: 't1', ref: 'PAN-1', status: 'running' } };
  const withTask = fleet([], true);
  const [tl] = plan(lease, fleet(), withTask);
  const chip = (t: number, l = tl!) => sprite(l.sample(t), 'chip')!;

  it('fades in 24 px above the beacon, travels to 50 px above, settles at 44.5', () => {
    expect(tl!.target).toBe('task:t1');
    expect(tl!.duration).toBe(1100);
    expect(chip(0).opacity).toBe(0);
    expect(chip(160).opacity).toBe(1);
    expect(chip(160).at).toEqual({ sx: 500, sy: -4 });
    expect(chip(860).at).toEqual({ sx: 0, sy: 50 });
    expect(chip(1100).at).toEqual({ sx: 0, sy: 55.5 });
    expect(chip(500).at.sx).toBeGreaterThan(0);
    expect(chip(500).at.sx).toBeLessThan(500);
    expect(tl!.sample(500).hide).toEqual(['chip:t1']);
  });
  it('complete crossfades to done (+160), then drops 3.5 px (+240)', () => {
    const [c] = plan({ type: 'complete', at: AT, taskId: 't1' }, withTask, withTask);
    expect(c!.duration).toBe(400);
    const states = (t: number) => c!.sample(t).sprites.map((s) => (s.kind === 'chip' ? `${s.state}:${s.opacity}` : ''));
    expect(states(0)).toEqual(['running:1', 'completed:0']);
    expect(states(160)).toEqual(['running:0', 'completed:1']);
    expect(c!.sample(400).sprites.find((s) => s.kind === 'chip' && s.state === 'completed')).toMatchObject({ at: { sx: 0, sy: 59 } });
  });
  it('fail draws the crack (+160), then tilts -4 and drops (+240)', () => {
    const [f] = plan({ type: 'fail', at: AT, taskId: 't1' }, withTask, withTask);
    const failed = (t: number) => f!.sample(t).sprites.find((s) => s.kind === 'chip' && s.state === 'failed') as Extract<MotionSprite, { kind: 'chip' }>;
    expect(failed(0).crack).toBe(0);
    expect(failed(160).crack).toBe(1);
    expect(failed(160).rotate).toBe(0);
    expect(failed(400).rotate).toBeCloseTo(-4, 5);
    expect(f!.duration).toBe(400);
  });
  it('cancel and requeue fade the chip out over the fade token', () => {
    for (const type of ['cancel', 'requeue'] as const) {
      const [c] = plan({ type, at: AT, taskId: 't1' }, withTask, withTask);
      expect(c!.duration).toBe(320);
      expect(chip(0, c!).opacity).toBe(1);
      expect(chip(320, c!).opacity).toBe(0);
    }
  });
  it('scales chip offsets by the agent scale', () => {
    const [s] = plan(lease, fleet(), withTask, 'full', makeAnchors(0.8));
    expect(chip(1100, s!).at.sy).toBeCloseTo(100 - 44.5 * 0.8, 5);
  });
  it('plans nothing for sub-agents, unknown tasks or unknown agents', () => {
    expect(plan({ type: 'lease', at: AT, agentId: 'nope', task: { id: 't', status: 'running' } }, fleet(), fleet())).toEqual([]);
    expect(plan({ type: 'complete', at: AT, taskId: 'nope' }, withTask, withTask)).toEqual([]);
  });
});

describe('reduced and off (SPEC §12.6)', () => {
  it('message: token fades in at the target slot over xfade', () => {
    const m = msgData('m1', 'a', 'b');
    const tls = plan(sentEvent(m), fleet(), afterWith(m), 'reduced');
    expect(tls).toHaveLength(1);
    expect(tls[0]!.duration).toBe(160);
    expect(tls[0]!.sample(0).fade).toEqual({ 'pending:m1': 0 });
    expect(tls[0]!.sample(160).fade).toEqual({ 'pending:m1': 1 });
    expect(tls[0]!.sample(80).sprites).toEqual([]);
  });
  it('message to the Commander or broadcast leaves nothing to fade', () => {
    const m = msgData('m1', 'a', 'commander');
    expect(plan(sentEvent(m), fleet(), afterWith(m), 'reduced')).toEqual([]);
    expect(plan(sentEvent(msgData('b', 'commander', '*')), fleet(), fleet(), 'reduced')).toEqual([]);
  });
  it('ack: token fades out', () => {
    const before = fleet([msg('m1', 'a', 'b', 1)]);
    const [tl] = plan({ type: 'message-ack', at: AT, messageId: 'm1' }, before, before, 'reduced');
    expect(tl!.duration).toBe(160);
    expect(sprite(tl!.sample(0), 'token')!.opacity).toBe(1);
    expect(sprite(tl!.sample(160), 'token')!.opacity).toBe(0);
  });
  it('heartbeat: no ring', () => {
    expect(plan({ type: 'heartbeat', at: AT, machineId: 'a' }, fleet(), fleet(), 'reduced')).toEqual([]);
  });
  it('lease: chip fades in above the agent; complete/fail swap state', () => {
    const withTask = fleet([], true);
    const [l] = plan({ type: 'lease', at: AT, agentId: 'a1', task: { id: 't1', status: 'running' } }, fleet(), withTask, 'reduced');
    expect(l!.duration).toBe(160);
    expect(l!.sample(80).fade).toEqual({ 'chip:t1': 0.5 });
    const [c] = plan({ type: 'complete', at: AT, taskId: 't1' }, withTask, withTask, 'reduced');
    expect(c!.duration).toBe(160);
    expect(c!.sample(160).sprites.at(-1)).toMatchObject({ state: 'completed', opacity: 1 });
    const [f] = plan({ type: 'fail', at: AT, taskId: 't1' }, withTask, withTask, 'reduced');
    expect(f!.sample(160).sprites.at(-1)).toMatchObject({ state: 'failed', crack: 1, rotate: -4 });
    for (const tl of [l, c, f]) expect(tl!.sample(80).sprites.every((s) => s.kind === 'chip')).toBe(true);
  });
  it('off plans nothing', () => {
    const m = msgData('m1', 'a', 'b');
    expect(plan(sentEvent(m), fleet(), afterWith(m), 'off')).toEqual([]);
    expect(plan({ type: 'heartbeat', at: AT, machineId: 'a' }, fleet(), fleet(), 'off')).toEqual([]);
  });
});

describe('fencing and real transitions (ADR 0002 amendment)', () => {
  const withTask = fleet([], true);
  it('plans nothing for a settle fenced to an agent other than the holder', () => {
    for (const type of ['complete', 'fail', 'cancel', 'requeue'] as const) {
      expect(plan({ type, at: AT, taskId: 't1', agentId: 'b1' }, withTask, withTask)).toEqual([]);
      expect(plan({ type, at: AT, taskId: 't1', agentId: 'a1' }, withTask, withTask)).toHaveLength(1);
      expect(plan({ type, at: AT, taskId: 't1' }, withTask, withTask)).toHaveLength(1);
    }
  });
  it('plans nothing for a lease re-upsert of the same task, agent and status', () => {
    const lease: FleetEvent = { type: 'lease', at: AT, agentId: 'a1', task: { id: 't1', ref: 'PAN-1', status: 'running' } };
    expect(plan(lease, withTask, withTask)).toEqual([]);
    expect(plan(lease, fleet(), withTask)).toHaveLength(1);
  });
  it('plans nothing for a settle that changes nothing', () => {
    const base = fleet([], true);
    const done: FleetState = { ...base, agents: new Map([...base.agents, ['a1', { ...base.agents.get('a1')!, task: { id: 't1', status: 'completed' as const } }]]) };
    expect(plan({ type: 'complete', at: AT, taskId: 't1' }, done, done)).toEqual([]);
  });
});

describe('ack overflow slide (SPEC §12.2)', () => {
  const four = fleet([msg('p', 'a', 'b', 1), msg('q', 'a', 'b', 2, { kind: 'status' }), msg('r', 'a', 'b', 3, { kind: 'question' }), msg('s', 'a', 'b', 4)]);
  const [tl] = plan({ type: 'message-ack', at: AT, messageId: 'p' }, four, four);
  const tok = (t: number, id: string) => tl!.sample(t).sprites.find((s) => s.kind === 'token' && s.messageId === id) as Extract<MotionSprite, { kind: 'token' }>;
  it('slides the +N token into slot 1 while slot 1 slides into slot 0', () => {
    expect(tok(880, 'r').at).toEqual({ sx: 1021, sy: 106.5 });
    expect(tok(1120, 'r').at).toEqual({ sx: 1005, sy: 106.5 });
    expect(tok(1000, 'r').at.sx).toBeLessThan(1021);
    expect(tok(1000, 'r').at.sx).toBeGreaterThan(1005);
    expect(tok(880, 'q').at).toEqual({ sx: 1005, sy: 106.5 });
    expect(tok(1120, 'q').at).toEqual({ sx: 996, sy: 106.5 });
    expect(tl!.sample(500).hide).toEqual(expect.arrayContaining(['pending:q', 'pending:r']));
    expect(tl!.sample(500).hide).not.toContain('pending:s');
  });
  it('slides no overflow token when nothing overflows', () => {
    const two = fleet([msg('p', 'a', 'b', 1), msg('q', 'a', 'b', 2)]);
    const [t2] = plan({ type: 'message-ack', at: AT, messageId: 'p' }, two, two);
    expect(t2!.sample(500).sprites.filter((s) => s.kind === 'token')).toHaveLength(2);
  });
});

describe('trail retracts on the return leg (SPEC §6)', () => {
  const m = msgData('m1', 'a', 'b');
  const [tl] = plan(sentEvent(m), fleet(), afterWith(m));
  const len = (t: number): number => {
    const p = sprite(tl!.sample(t), 'trail')!.points;
    let l = 0;
    for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
    return l;
  };
  it('is the path still to walk home: it grows out and shortens back', () => {
    expect(len(1600)).toBeCloseTo(960, 0); // box edge 20 -> far end 980
    expect(len(1780 + 428.8)).toBeCloseTo(698.4 - 20, 0); // walker at the hub end of b's road
    expect(len(2500)).toBeLessThan(len(1780 + 428.8));
    expect(len(2750)).toBeLessThan(len(2500));
    expect(sprite(tl!.sample(2500), 'trail')!.points.slice(-2)).toEqual([20, 100]);
  });
});

describe('honesty', () => {
  it('events with no visual plan nothing', () => {
    const evs: FleetEvent[] = [
      { type: 'machine-upsert', at: AT, machine: { id: 'a' } },
      { type: 'machine-remove', at: AT, machineId: 'a' },
      { type: 'agent-upsert', at: AT, machineId: 'a', agent: { id: 'a1' } },
      { type: 'agent-remove', at: AT, agentId: 'a1' },
      { type: 'agent-status', at: AT, agentId: 'a1', status: 'busy' },
    ];
    for (const ev of evs) for (const mo of ['full', 'reduced'] as const) expect(plan(ev, fleet(), fleet(), mo)).toEqual([]);
  });
  it('null anchors plan nothing, never a guess', () => {
    const m = msgData('m1', 'a', 'b');
    const withTask = fleet([msg('m1', 'a', 'b', 1)], true);
    const evs: FleetEvent[] = [
      sentEvent(m),
      sentEvent(msgData('g', 'commander', 'b')),
      sentEvent(msgData('bc', 'commander', '*')),
      { type: 'message-ack', at: AT, messageId: 'm1' },
      { type: 'heartbeat', at: AT, machineId: 'a' },
      { type: 'lease', at: AT, agentId: 'a1', task: { id: 't1', status: 'running' } },
      { type: 'complete', at: AT, taskId: 't1' },
      { type: 'fail', at: AT, taskId: 't1' },
      { type: 'cancel', at: AT, taskId: 't1' },
    ];
    for (const ev of evs) for (const mo of ['full', 'reduced'] as const) expect(plan(ev, withTask, withTask, mo, NO_ANCHORS)).toEqual([]);
  });
  it('a sender with no controller plans no walker', () => {
    const m = msgData('m', 'ghost', 'b');
    expect(plan(sentEvent(m), fleet(), afterWith(m))).toEqual([]);
  });
  it('unknown ids never throw', () => {
    const evs: FleetEvent[] = [
      sentEvent(msgData('m', 'ghost', 'phantom')),
      sentEvent(msgData('m', 'a', 'phantom')),
            { type: 'heartbeat', at: AT, machineId: 'ghost' },
      { type: 'message-ack', at: AT, messageId: 'ghost' },
      { type: 'lease', at: AT, agentId: 'ghost', task: { id: 't', status: 'running' } },
    ];
    for (const ev of evs) for (const mo of ['full', 'reduced', 'off'] as const) expect(plan(ev, fleet(), fleet(), mo)).toEqual([]);
  });
});
