import { describe, expect, it } from 'vitest';
import { normalize, toFleetData, type Diagnostic } from './normalize.js';
import type { FleetData } from './types.js';

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

const data = (): FleetData => ({
  machines: [
    {
      id: 'm2',
      lastSeenAt: '2026-12-05T09:14:30Z',
      agents: [
        {
          id: 'a1',
          status: 'busy',
          activeSubAgents: 2,
          usage: { windowPercent: 40, resetsAt: '2026-12-05T10:00:00Z' },
          task: { id: 't1', status: 'running', leaseExpiresAt: '2026-12-05T09:20:00Z' },
          agents: [{ id: 'a2' }, { id: 'a3', agents: [{ id: 'a4' }] }],
        },
      ],
    },
    { id: 'm1', form: 'tower', role: 'commander' },
  ],
  messages: [{ id: 'x1', from: 'commander', to: 'm2', kind: 'work', sentAt: '2026-12-05T09:15:00Z', acked: false }],
});

describe('normalize', () => {
  it('sorts machines, parses ISO to ms and applies defaults', () => {
    const s = normalize(deepFreeze(data()));
    expect([...s.machines.keys()]).toEqual(['m1', 'm2']);
    const m2 = s.machines.get('m2')!;
    expect(m2).toMatchObject({ role: 'worker', form: 'box', status: 'unknown', simulated: false, label: 'm2' });
    expect(m2.lastSeenAt).toBe(Date.parse('2026-12-05T09:14:30Z'));
    expect(s.machines.get('m1')!.lastSeenAt).toBeUndefined();
    expect(s.synthetic).toBe(false);
    expect(s.agents.get('a2')!.status).toBe('unknown');
  });

  it('fills depth, parentId, childIds and machineId', () => {
    const s = normalize(data());
    expect(s.machines.get('m2')!.agentIds).toEqual(['a1']);
    expect(s.agents.get('a1')).toMatchObject({ depth: 0, machineId: 'm2', childIds: ['a2', 'a3'] });
    expect(s.agents.get('a1')!.parentId).toBeUndefined();
    expect(s.agents.get('a4')).toMatchObject({ depth: 2, parentId: 'a3', machineId: 'm2' });
  });

  it('never defaults absent values to 0 or idle', () => {
    const a = normalize(data()).agents.get('a2')!;
    expect(a.activeSubAgents).toBeUndefined();
    expect(a.usage).toBeUndefined();
    expect(a.task).toBeUndefined();
    expect(a.status).toBe('unknown');
  });

  it('asOf is data.asOf, else the latest time in the data, else 0', () => {
    expect(normalize(data()).asOf).toBe(Date.parse('2026-12-05T09:15:00Z'));
    expect(normalize({ ...data(), asOf: '2026-12-06T00:00:00Z' }).asOf).toBe(Date.parse('2026-12-06T00:00:00Z'));
    expect(normalize({ machines: [{ id: 'z' }] }).asOf).toBe(0);
  });

  it('reports duplicate ids, first wins, never throws', () => {
    const seen: Diagnostic[] = [];
    const s = normalize(
      {
        machines: [
          { id: 'm', label: 'first', agents: [{ id: 'a' }] },
          { id: 'm', label: 'second' },
          { id: 'n', agents: [{ id: 'a', label: 'dup' }] },
        ],
        messages: [
          { id: 'x', from: 'm', to: 'n', kind: 'status', sentAt: '2026-12-05T09:15:00Z', acked: false },
          { id: 'x', from: 'n', to: 'm', kind: 'work', sentAt: '2026-12-05T09:16:00Z', acked: true },
        ],
      },
      { onDiagnostic: (d) => seen.push(d) },
    );
    expect(s.machines.get('m')!.label).toBe('first');
    expect(s.agents.get('a')!.machineId).toBe('m');
    expect(s.machines.get('n')!.agentIds).toEqual([]);
    expect(s.messages.get('x')!.kind).toBe('status');
    expect(seen.map((d) => d.id)).toEqual(['m', 'a', 'x']);
    expect(seen.every((d) => d.code === 'duplicate-id')).toBe(true);
  });

  it('reports unparseable times instead of inventing them', () => {
    const seen: Diagnostic[] = [];
    const s = normalize({ machines: [{ id: 'm', lastSeenAt: 'nope' }] }, { onDiagnostic: (d) => seen.push(d) });
    expect(s.machines.get('m')!.lastSeenAt).toBeUndefined();
    expect(seen[0]?.code).toBe('invalid-time');
  });

  it('parses offsets and fractional seconds', () => {
    const s = normalize({ machines: [{ id: 'm', lastSeenAt: '2026-12-05T10:14:30.250+01:00' }] });
    expect(s.machines.get('m')!.lastSeenAt).toBe(Date.parse('2026-12-05T09:14:30.250Z'));
  });
});

describe('toFleetData', () => {
  it('round-trips with defaults made explicit', () => {
    const d: FleetData = {
      asOf: '2026-12-05T09:15:00.000Z',
      source: 'synthetic',
      synthetic: true,
      machines: [
        { id: 'm1', label: 'm1', role: 'commander', form: 'tower', status: 'unknown', simulated: false },
        {
          id: 'm2',
          label: 'Two',
          role: 'worker',
          form: 'box',
          status: 'online',
          simulated: true,
          lastSeenAt: '2026-12-05T09:14:30.000Z',
          agents: [
            {
              id: 'a1',
              label: 'a1',
              status: 'busy',
              statusLabel: 'working',
              provider: 'anthropic',
              runtimeLabel: 'opus-5.5 medium',
              roleLabel: 'controller',
              activeSubAgents: 2,
              usage: { windowPercent: 40, resetsAt: '2026-12-05T10:00:00.000Z', simulated: true },
              task: { id: 't1', ref: 'PAN-1', status: 'running', leaseExpiresAt: '2026-12-05T09:20:00.000Z' },
              agents: [
                { id: 'a2', label: 'a2', status: 'unknown' },
                { id: 'a3', label: 'a3', status: 'idle', agents: [{ id: 'a4', label: 'a4', status: 'unknown' }] },
              ],
            },
          ],
        },
      ],
      messages: [
        { id: 'x1', from: 'commander', to: 'm2', kind: 'work', sentAt: '2026-12-05T09:15:00.000Z', acked: false, taskId: 't1' },
      ],
    };
    expect(toFleetData(normalize(deepFreeze(d)))).toEqual(d);
  });

  it('makes defaults explicit for sparse input', () => {
    const out = toFleetData(normalize({ machines: [{ id: 'm', agents: [{ id: 'a' }] }] }));
    expect(out).toEqual({
      asOf: '1970-01-01T00:00:00.000Z',
      synthetic: false,
      machines: [
        {
          id: 'm',
          label: 'm',
          role: 'worker',
          form: 'box',
          status: 'unknown',
          simulated: false,
          agents: [{ id: 'a', label: 'a', status: 'unknown' }],
        },
      ],
    });
  });
});
