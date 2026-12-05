/**
 * SPEC §3 sample fleet as hand-built FleetState literals (no reducer yet).
 * Positions are the hand-tuned artboard values (geometry/fleet.py SAMPLE_*).
 */
import type { AgentState, AgentStatus, FleetState, MachineForm, MachineState, MessageState } from '../../model/types.js';

export const SAMPLE_DESKTOP = {
  'attic-laptop': { x: -6.5, y: -4.5 },
  'shelf-mini': { x: -2.5, y: 6.5 },
  'den-tower': { x: 6.5, y: -2.5 },
} as const;

export const SAMPLE_PHONE = {
  'attic-laptop': { x: -6.6, y: -4.2 },
  'shelf-mini': { x: 1.5, y: 6 },
  'den-tower': { x: 6, y: 1.5 },
} as const;

export const positionMap = (p: Record<string, { x: number; y: number }>): ReadonlyMap<string, { x: number; y: number }> =>
  new Map(Object.entries(p));

export function machine(id: string, form: MachineForm, agentIds: string[] = [], status: MachineState['status'] = 'online'): MachineState {
  return { id, label: id, role: 'worker', form, status, simulated: false, agentIds };
}

export function agent(id: string, machineId: string, status: AgentStatus, extra: Partial<AgentState> = {}): AgentState {
  return { id, label: id, status, machineId, depth: 0, childIds: [], ...extra };
}

export function state(machines: MachineState[], agents: AgentState[], messages: MessageState[] = []): FleetState {
  const sorted = [...machines].sort((a, b) => (a.id < b.id ? -1 : 1));
  return {
    asOf: 0,
    synthetic: true,
    machines: new Map(sorted.map((m) => [m.id, m])),
    agents: new Map(agents.map((a) => [a.id, a])),
    messages: new Map(messages.map((m) => [m.id, m])),
  };
}

/** den-tower: controller + 3 sub-agents + task chip + one pending WORK; shelf-mini: 2 subs; attic-laptop: stale, exhausted. */
export function sampleFleet(): FleetState {
  return state(
    [
      machine('den-tower', 'tower', ['den-ctl']),
      machine('shelf-mini', 'mini', ['shelf-ctl']),
      machine('attic-laptop', 'slab', ['attic-ctl']),
    ],
    [
      agent('den-ctl', 'den-tower', 'busy', {
        childIds: ['den-s1', 'den-s2', 'den-s3'],
        activeSubAgents: 3,
        task: { id: 't1', ref: 'PAN-101', status: 'running' },
      }),
      agent('den-s1', 'den-tower', 'busy', { depth: 1, parentId: 'den-ctl' }),
      agent('den-s2', 'den-tower', 'stalled', { depth: 1, parentId: 'den-ctl' }),
      agent('den-s3', 'den-tower', 'busy', { depth: 1, parentId: 'den-ctl' }),
      agent('shelf-ctl', 'shelf-mini', 'idle', { childIds: ['shelf-s1', 'shelf-s2'], activeSubAgents: 2 }),
      agent('shelf-s1', 'shelf-mini', 'idle', { depth: 1, parentId: 'shelf-ctl' }),
      agent('shelf-s2', 'shelf-mini', 'idle', { depth: 1, parentId: 'shelf-ctl' }),
      agent('attic-ctl', 'attic-laptop', 'exhausted', { activeSubAgents: 0 }),
    ],
    [{ id: 'm1', from: 'commander', to: 'den-tower', kind: 'work', sentAt: 1, acked: false }],
  );
}

export const SAMPLE_STALE: ReadonlySet<string> = new Set(['attic-laptop']);

/**
 * Worst-case ring of n machines (SVZ-013): each controller holds a running task, four sub-agents (activeSubAgents 6,
 * so the +N badge shows) and three unacked WORK messages waiting at its feet (two tokens and the +N pad).
 */
export function richRing(n: number): FleetState {
  const forms = ['box', 'tower', 'mini', 'slab'] as const;
  const ids = Array.from({ length: n }, (_, i) => i);
  const subs = [1, 2, 3, 4];
  return state(
    ids.map((i) => machine(`m${i}`, forms[i % 4]!, [`c${i}`])),
    ids.flatMap((i) => [
      agent(`c${i}`, `m${i}`, 'busy', {
        childIds: subs.map((k) => `c${i}-s${k}`),
        activeSubAgents: 6,
        task: { id: `t${i}`, ref: 'PAN-101', status: 'running' },
      }),
      ...subs.map((k) => agent(`c${i}-s${k}`, `m${i}`, 'busy', { depth: 1, parentId: `c${i}` })),
    ]),
    ids.flatMap((i) => [1, 2, 3].map((k) => ({ id: `w${i}-${k}`, from: 'commander', to: `m${i}`, kind: 'work' as const, sentAt: k, acked: false }))),
  );
}
