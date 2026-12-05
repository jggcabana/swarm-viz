import { describe, expect, it } from 'vitest';
import { normalize } from './normalize.js';
import { controllerOf, isStale, pendingFor, staleMachineIds, subAgentOverflow } from './selectors.js';
import type { FleetData } from './types.js';

const T = Date.parse('2026-12-05T09:00:00Z');
const iso = (ms: number): string => new Date(ms).toISOString();

const state = () =>
  normalize({
    machines: [
      { id: 'm1', lastSeenAt: iso(T), agents: [{ id: 'c1', activeSubAgents: 5, agents: [{ id: 's1' }, { id: 's2' }] }] },
      { id: 'm2', lastSeenAt: iso(T - 10_001), agents: [{ id: 'c2' }] },
      { id: 'm3' },
    ],
    messages: [
      { id: 'b', from: 'commander', to: 'm1', kind: 'work', sentAt: iso(T + 2000), acked: false },
      { id: 'a', from: 'commander', to: 'm1', kind: 'status', sentAt: iso(T + 1000), acked: false },
      { id: 'c', from: 'commander', to: 'm1', kind: 'status', sentAt: iso(T), acked: true },
      { id: 'd', from: 'commander', to: 'm2', kind: 'status', sentAt: iso(T), acked: false },
    ] satisfies NonNullable<FleetData['messages']>,
  });

describe('staleness', () => {
  it('exactly staleAfterMs is not stale; one ms more is', () => {
    const s = state();
    const m1 = s.machines.get('m1')!;
    expect(isStale(m1, T + 10_000, 10_000)).toBe(false);
    expect(isStale(m1, T + 10_001, 10_000)).toBe(true);
  });

  it('a never-seen machine is unknown, not stale', () => {
    const s = state();
    expect(isStale(s.machines.get('m3')!, T + 1e9, 10_000)).toBe(false);
  });

  it('staleMachineIds lists in id order', () => {
    expect(staleMachineIds(state(), T, 10_000)).toEqual(['m2']);
    expect(staleMachineIds(state(), T + 10_001, 10_000)).toEqual(['m1', 'm2']);
  });
});

describe('controllerOf and pendingFor', () => {
  it('controller is the first top-level agent', () => {
    const s = state();
    expect(controllerOf(s, 'm1')?.id).toBe('c1');
    expect(controllerOf(s, 'm3')).toBeUndefined();
    expect(controllerOf(s, 'nope')).toBeUndefined();
  });

  it('pending is unacked to that machine, oldest first', () => {
    const s = state();
    expect(pendingFor(s, 'm1').map((m) => m.id)).toEqual(['a', 'b']);
    expect(pendingFor(s, 'm2').map((m) => m.id)).toEqual(['d']);
    expect(pendingFor(s, 'm3')).toEqual([]);
  });
});

describe('subAgentOverflow', () => {
  it('+N when activeSubAgents exceeds listed', () => {
    const s = state();
    expect(subAgentOverflow(s.agents.get('c1')!, 3)).toEqual({ shown: 2, extra: 3, unknown: false });
  });

  it('caps listed agents and counts the rest', () => {
    const s = state();
    expect(subAgentOverflow(s.agents.get('c1')!, 1)).toEqual({ shown: 1, extra: 4, unknown: false });
  });

  it('+? only for a controller with an absent count; never +0', () => {
    const s = state();
    expect(subAgentOverflow(s.agents.get('c2')!, 3)).toEqual({ shown: 0, extra: 0, unknown: true });
    expect(subAgentOverflow(s.agents.get('s1')!, 3)).toEqual({ shown: 0, extra: 0, unknown: false });
  });

  it('boundary: count equal to listed has no badge', () => {
    const s = normalize({
      machines: [{ id: 'm', agents: [{ id: 'c', activeSubAgents: 2, agents: [{ id: 'a' }, { id: 'b' }] }] }],
    });
    expect(subAgentOverflow(s.agents.get('c')!, 3)).toEqual({ shown: 2, extra: 0, unknown: false });
  });
});

describe('subAgentOverflow without a count', () => {
  it('absent count with more listed than the cap: +N for the hidden listed ones and +? for the unknown', () => {
    const s = normalize({
      machines: [{ id: 'm', agents: [{ id: 'c', agents: [{ id: 'a' }, { id: 'b' }, { id: 'c2' }, { id: 'd' }] }] }],
    });
    expect(subAgentOverflow(s.agents.get('c')!, 3)).toEqual({ shown: 3, extra: 1, unknown: true });
  });
});
