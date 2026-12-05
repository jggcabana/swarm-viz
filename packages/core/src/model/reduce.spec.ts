import { describe, expect, it } from 'vitest';
import { normalize, type Diagnostic } from './normalize.js';
import { reduce } from './reduce.js';
import type { FleetEvent, FleetState } from './types.js';

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    if (o instanceof Map) o.forEach((v, k) => (deepFreeze(k), deepFreeze(v)));
    else for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

const T0 = Date.parse('2026-12-05T09:00:00Z');
const at = (s: number): string => new Date(T0 + s * 1000).toISOString();

const base = (): FleetState =>
  deepFreeze(
    normalize({
      asOf: at(0),
      machines: [
        { id: 'm2', status: 'offline', agents: [{ id: 'c2' }] },
        {
          id: 'm1',
          agents: [
            {
              id: 'c1',
              status: 'busy',
              statusLabel: 'busy: PAN-1',
              task: { id: 't1', status: 'running' },
              activeSubAgents: 3,
              agents: [{ id: 's1', agents: [{ id: 'g1' }] }],
            },
          ],
        },
      ],
      messages: [
        { id: 'x1', from: 'commander', to: 'm1', kind: 'work', sentAt: at(0), acked: false },
        { id: 'x2', from: 'm2', to: 'commander', kind: 'status', sentAt: at(0), acked: false },
        { id: 'x3', from: 'm1', to: 'm2', kind: 'question', sentAt: at(0), acked: false },
      ],
    }),
  );

function run(event: FleetEvent, s: FleetState = base()): { next: FleetState; diags: Diagnostic[]; s: FleetState } {
  const diags: Diagnostic[] = [];
  return { next: reduce(s, event, { onDiagnostic: (d) => diags.push(d) }), diags, s };
}

describe('reduce: machines', () => {
  it('machine-upsert creates with defaults, keeps id order, merges patches', () => {
    const { next, s } = run({ type: 'machine-upsert', at: at(5), machine: { id: 'm0', label: 'Zero' } });
    expect([...next.machines.keys()]).toEqual(['m0', 'm1', 'm2']);
    expect(next.machines.get('m0')).toMatchObject({ label: 'Zero', role: 'worker', status: 'unknown', agentIds: [] });
    expect(next.machines.get('m0')!.lastSeenAt).toBeUndefined();
    expect(next.agents).toBe(s.agents);
    expect(next.asOf).toBe(T0 + 5000);

    const merged = reduce(next, { type: 'machine-upsert', at: at(6), machine: { id: 'm0', status: 'online', label: undefined, lastSeenAt: at(6) } });
    expect(merged.machines.get('m0')).toMatchObject({ label: 'Zero', status: 'online', lastSeenAt: T0 + 6000 });
  });

  it('machine-upsert with no change returns the same state', () => {
    const s = base();
    expect(reduce(s, { type: 'machine-upsert', at: at(1), machine: { id: 'm1', form: 'box' } })).toBe(s);
  });

  it('machine-remove drops its agents and messages to or from it', () => {
    const { next } = run({ type: 'machine-remove', at: at(1), machineId: 'm1' });
    expect(next.machines.has('m1')).toBe(false);
    expect([...next.agents.keys()]).toEqual(['c2']);
    expect([...next.messages.keys()]).toEqual(['x2']);
  });

  it('heartbeat sets online, lastSeenAt and simulated', () => {
    const { next } = run({ type: 'heartbeat', at: at(9), machineId: 'm2', simulated: true });
    expect(next.machines.get('m2')).toMatchObject({ status: 'online', lastSeenAt: T0 + 9000, simulated: true });
    const again = reduce(next, { type: 'heartbeat', at: at(10), machineId: 'm2' });
    expect(again.machines.get('m2')).toMatchObject({ lastSeenAt: T0 + 10000, simulated: true });
  });
});

describe('reduce: agents', () => {
  it('agent-upsert adds a top-level agent and a nested one', () => {
    const a = reduce(base(), { type: 'agent-upsert', at: at(1), machineId: 'm2', agent: { id: 'c3', label: 'Second' } });
    expect(a.machines.get('m2')!.agentIds).toEqual(['c2', 'c3']);
    expect(a.agents.get('c3')).toMatchObject({ depth: 0, status: 'unknown', label: 'Second', machineId: 'm2' });
    const b = reduce(a, { type: 'agent-upsert', at: at(2), machineId: 'm2', parentId: 'c3', agent: { id: 'k', status: 'idle' } });
    expect(b.agents.get('c3')!.childIds).toEqual(['k']);
    expect(b.agents.get('k')).toMatchObject({ depth: 1, parentId: 'c3', status: 'idle' });
    expect(b.agents.get('k')!.activeSubAgents).toBeUndefined();
  });

  it('agent-upsert merges a patch and leaves undefined fields', () => {
    const { next } = run({ type: 'agent-upsert', at: at(1), machineId: 'm1', agent: { id: 'c1', status: undefined, model: 'claude-opus-5-5' } });
    expect(next.agents.get('c1')).toMatchObject({ status: 'busy', model: 'claude-opus-5-5', activeSubAgents: 3 });
  });

  it('agent-upsert converts usage and task times', () => {
    const { next } = run({
      type: 'agent-upsert',
      at: at(1),
      machineId: 'm2',
      agent: { id: 'c2', usage: { windowPercent: 10, resetsAt: at(60) }, task: { id: 't9', status: 'leased', leaseExpiresAt: at(30) } },
    });
    expect(next.agents.get('c2')!.usage).toEqual({ windowPercent: 10, resetsAt: T0 + 60000 });
    expect(next.agents.get('c2')!.task).toEqual({ id: 't9', status: 'leased', leaseExpiresAt: T0 + 30000 });
  });

  it('agent-upsert under a different parent is rejected', () => {
    const { next, diags, s } = run({ type: 'agent-upsert', at: at(1), machineId: 'm1', agent: { id: 'g1' } });
    expect(next).toBe(s);
    expect(diags[0]?.code).toBe('invalid-parent');
  });

  it('agent-remove drops the subtree and unlinks it', () => {
    const { next } = run({ type: 'agent-remove', at: at(1), agentId: 's1' });
    expect([...next.agents.keys()].sort()).toEqual(['c1', 'c2']);
    expect(next.agents.get('c1')!.childIds).toEqual([]);
    const top = reduce(next, { type: 'agent-remove', at: at(2), agentId: 'c1' });
    expect(top.machines.get('m1')!.agentIds).toEqual([]);
  });

  it('agent-status sets status and statusLabel, clearing a stale label', () => {
    const a = run({ type: 'agent-status', at: at(1), agentId: 'c1', status: 'stalled', statusLabel: 'no progress' }).next;
    expect(a.agents.get('c1')).toMatchObject({ status: 'stalled', statusLabel: 'no progress' });
    const b = reduce(a, { type: 'agent-status', at: at(2), agentId: 'c1', status: 'idle' });
    expect(b.agents.get('c1')!.status).toBe('idle');
    expect(b.agents.get('c1')!.statusLabel).toBeUndefined();
  });
});

describe('reduce: tasks', () => {
  it('lease sets the agent task', () => {
    const { next } = run({ type: 'lease', at: at(1), agentId: 's1', task: { id: 't2', ref: 'PAN-2', status: 'leased', leaseExpiresAt: at(90) } });
    expect(next.agents.get('s1')!.task).toEqual({ id: 't2', ref: 'PAN-2', status: 'leased', leaseExpiresAt: T0 + 90000 });
  });

  it.each([
    ['complete', 'completed'],
    ['fail', 'failed'],
    ['cancel', 'cancelled'],
  ] as const)('%s sets the status on the holder', (type, status) => {
    const { next } = run({ type, at: at(1), taskId: 't1' });
    expect(next.agents.get('c1')!.task).toEqual({ id: 't1', status });
  });

  it('requeue removes the task from its agent', () => {
    const { next } = run({ type: 'requeue', at: at(1), taskId: 't1' });
    expect('task' in next.agents.get('c1')!).toBe(false);
  });
});

describe('reduce: messages', () => {
  it('adds a message and dedupes by id', () => {
    const msg = { id: 'x9', from: 'm1', to: 'commander', kind: 'status', sentAt: at(3), acked: false } as const;
    const a = reduce(base(), { type: 'message', at: at(3), message: msg });
    expect(a.messages.get('x9')).toMatchObject({ sentAt: T0 + 3000, to: 'commander' });
    expect(reduce(a, { type: 'message', at: at(4), message: { ...msg, kind: 'work' } })).toBe(a);
  });

  it('accepts commander endpoints without a registered commander and broadcast to', () => {
    const s = normalize({ machines: [{ id: 'm1' }] });
    const a = reduce(s, { type: 'message', at: at(1), message: { id: 'q', from: 'commander', to: 'm1', kind: 'work', sentAt: at(1), acked: false } });
    expect(a.messages.size).toBe(1);
    const b = reduce(a, { type: 'message', at: at(1), message: { id: 'r', from: 'm1', to: '*', kind: 'status', sentAt: at(1), acked: false } });
    expect(b.messages.size).toBe(2);
  });

  it('message-ack sets acked', () => {
    const { next } = run({ type: 'message-ack', at: at(1), messageId: 'x1' });
    expect(next.messages.get('x1')!.acked).toBe(true);
    expect(reduce(next, { type: 'message-ack', at: at(2), messageId: 'x1' })).toBe(next);
  });
});

describe('reduce: unknown references', () => {
  const cases: [string, FleetEvent, string][] = [
    ['machine-remove', { type: 'machine-remove', at: at(1), machineId: 'zz' }, 'unknown-machine'],
    ['heartbeat', { type: 'heartbeat', at: at(1), machineId: 'zz' }, 'unknown-machine'],
    ['agent-upsert machine', { type: 'agent-upsert', at: at(1), machineId: 'zz', agent: { id: 'n' } }, 'unknown-machine'],
    ['agent-upsert parent', { type: 'agent-upsert', at: at(1), machineId: 'm1', parentId: 'zz', agent: { id: 'n' } }, 'unknown-agent'],
    ['agent-remove', { type: 'agent-remove', at: at(1), agentId: 'zz' }, 'unknown-agent'],
    ['agent-status', { type: 'agent-status', at: at(1), agentId: 'zz', status: 'idle' }, 'unknown-agent'],
    ['lease', { type: 'lease', at: at(1), agentId: 'zz', task: { id: 't', status: 'leased' } }, 'unknown-agent'],
    ['complete', { type: 'complete', at: at(1), taskId: 'zz' }, 'unknown-task'],
    ['fail', { type: 'fail', at: at(1), taskId: 'zz' }, 'unknown-task'],
    ['cancel', { type: 'cancel', at: at(1), taskId: 'zz' }, 'unknown-task'],
    ['requeue', { type: 'requeue', at: at(1), taskId: 'zz' }, 'unknown-task'],
    ['message-ack', { type: 'message-ack', at: at(1), messageId: 'zz' }, 'unknown-message'],
    ['message from unknown', { type: 'message', at: at(1), message: { id: 'n', from: 'zz', to: 'm1', kind: 'work', sentAt: at(1), acked: false } }, 'unknown-machine'],
    ['message to unknown', { type: 'message', at: at(1), message: { id: 'n', from: 'm1', to: 'zz', kind: 'work', sentAt: at(1), acked: false } }, 'unknown-machine'],
  ];
  it.each(cases)('%s returns the same state and reports a diagnostic', (_n, event, code) => {
    const { next, diags, s } = run(event);
    expect(next).toBe(s);
    expect(diags.map((d) => d.code)).toEqual([code]);
  });

  it('an unparseable event time is a no-op', () => {
    const { next, diags, s } = run({ type: 'heartbeat', at: 'later', machineId: 'm1' });
    expect(next).toBe(s);
    expect(diags[0]?.code).toBe('invalid-time');
  });
});

describe('reduce: purity', () => {
  it('never mutates its (frozen) input and shares unchanged maps', () => {
    const s = base();
    const next = reduce(s, { type: 'message-ack', at: at(1), messageId: 'x1' });
    expect(next).not.toBe(s);
    expect(next.machines).toBe(s.machines);
    expect(next.agents).toBe(s.agents);
    expect(s.messages.get('x1')!.acked).toBe(false);
  });

  it('asOf is the max of asOf and at', () => {
    const s = base();
    expect(reduce(s, { type: 'heartbeat', at: at(-100), machineId: 'm1' }).asOf).toBe(T0);
    expect(reduce(s, { type: 'heartbeat', at: at(100), machineId: 'm1' }).asOf).toBe(T0 + 100000);
  });
});

describe('reduce: exclusive leases and fencing', () => {
  it('lease moves a task: lease t->A then t->B leaves A without it and complete only changes B', () => {
    const a = reduce(base(), { type: 'lease', at: at(1), agentId: 'c2', task: { id: 't1', status: 'leased' } });
    expect(a.agents.get('c1')!.task).toBeUndefined();
    expect(a.agents.get('c2')!.task).toEqual({ id: 't1', status: 'leased' });
    const done = reduce(a, { type: 'complete', at: at(2), taskId: 't1' });
    expect(done.agents.get('c2')!.task!.status).toBe('completed');
    expect(done.agents.get('c1')!.task).toBeUndefined();
    expect(done.agents.get('s1')).toBe(a.agents.get('s1'));
  });

  it.each(['complete', 'fail', 'cancel', 'requeue'] as const)('%s fenced to a non-holder is ignored and diagnosed', (type) => {
    const { next, diags, s } = run({ type, at: at(1), taskId: 't1', agentId: 'c2' });
    expect(next).toBe(s);
    expect(diags.map((d) => d.code)).toEqual(['fenced']);
  });

  it('a fence naming the holder applies', () => {
    const { next, diags } = run({ type: 'complete', at: at(1), taskId: 't1', agentId: 'c1' });
    expect(next.agents.get('c1')!.task!.status).toBe('completed');
    expect(diags).toEqual([]);
    expect('task' in run({ type: 'requeue', at: at(1), taskId: 't1', agentId: 'c1' }).next.agents.get('c1')!).toBe(false);
  });

  it('a late complete from a superseded attempt cannot touch the new holder', () => {
    const moved = reduce(base(), { type: 'lease', at: at(1), agentId: 'c2', task: { id: 't1', status: 'running' } });
    const late = reduce(moved, { type: 'complete', at: at(2), taskId: 't1', agentId: 'c1' });
    expect(late).toBe(moved);
  });
});

describe('reduce: heartbeat ordering', () => {
  it('an out-of-order beat never ages the machine', () => {
    const a = reduce(base(), { type: 'heartbeat', at: at(10), machineId: 'm1' });
    const b = reduce(a, { type: 'heartbeat', at: at(5), machineId: 'm1' });
    expect(b.machines.get('m1')).toMatchObject({ status: 'online', lastSeenAt: T0 + 10000 });
    expect(b.asOf).toBe(T0 + 10000);
  });
});

describe('reduce: machine-remove sharing', () => {
  it('reuses agents and messages when nothing referenced the machine', () => {
    const s = reduce(base(), { type: 'machine-upsert', at: at(1), machine: { id: 'm0' } });
    const next = reduce(s, { type: 'machine-remove', at: at(2), machineId: 'm0' });
    expect(next.agents).toBe(s.agents);
    expect(next.messages).toBe(s.messages);
    expect(next.machines.has('m0')).toBe(false);
  });
});

describe('reduce: immutability and structural sharing for every event type', () => {
  type MapName = 'machines' | 'agents' | 'messages';
  const msg = { id: 'n1', from: 'm1', to: 'commander', kind: 'status', sentAt: at(3), acked: false } as const;
  const cases: [FleetEvent, MapName[]][] = [
    [{ type: 'machine-upsert', at: at(3), machine: { id: 'm0', label: 'new' } }, ['agents', 'messages']],
    [{ type: 'machine-remove', at: at(3), machineId: 'm2' }, []],
    [{ type: 'heartbeat', at: at(3), machineId: 'm1' }, ['agents', 'messages']],
    [{ type: 'agent-upsert', at: at(3), machineId: 'm1', parentId: 'c1', agent: { id: 'n' } }, ['machines', 'messages']],
    [{ type: 'agent-remove', at: at(3), agentId: 's1' }, ['machines', 'messages']],
    [{ type: 'agent-status', at: at(3), agentId: 'c1', status: 'idle' }, ['machines', 'messages']],
    [{ type: 'lease', at: at(3), agentId: 's1', task: { id: 't7', status: 'leased' } }, ['machines', 'messages']],
    [{ type: 'complete', at: at(3), taskId: 't1' }, ['machines', 'messages']],
    [{ type: 'fail', at: at(3), taskId: 't1' }, ['machines', 'messages']],
    [{ type: 'cancel', at: at(3), taskId: 't1' }, ['machines', 'messages']],
    [{ type: 'requeue', at: at(3), taskId: 't1' }, ['machines', 'messages']],
    [{ type: 'message', at: at(3), message: msg }, ['machines', 'agents']],
    [{ type: 'message-ack', at: at(3), messageId: 'x1' }, ['machines', 'agents']],
  ];

  it('covers all 13 event types', () => {
    expect(new Set(cases.map(([e]) => e.type)).size).toBe(13);
  });

  it.each(cases)('$0.type leaves its input unchanged and shares untouched maps', (event, shared) => {
    const s = base();
    const before = structuredClone(s);
    const next = reduce(s, event);
    expect(next).not.toBe(s);
    expect(s).toEqual(before);
    for (const name of shared) expect(next[name]).toBe(s[name]);
  });
});