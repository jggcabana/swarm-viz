/**
 * Hand-built synthetic data. Every stage built from this file is labelled "synthetic" (AGENTS.md,
 * SPEC §15.11). None of it comes from a real run.
 */
import type { AgentData, AgentStatus, FleetData, MachineData, MachineForm, MachineStatus } from '@swarmviz/core';

/** Fixed showcase clock so stale ages are stable (the stage's `options.now`). */
export const NOW = Date.parse('2026-12-06T12:00:00Z');
export const iso = (ms: number): string => new Date(ms).toISOString();
export const SYNTHETIC_LABEL = 'synthetic';

export type MachineState = MachineStatus | 'stale';
export const MACHINE_STATES: readonly MachineState[] = ['online', 'stale', 'offline', 'unknown'];
export const FORMS: readonly MachineForm[] = ['box', 'tower', 'mini', 'slab'];
export const AGENT_STATUSES: readonly AgentStatus[] = [
  'idle',
  'busy',
  'awaiting-approval',
  'blocked',
  'stalled',
  'failed',
  'exhausted',
  'paused',
  'offline',
  'unknown',
];
/** Placeholder providers only (SPEC §8); the last one is deliberately unknown. */
export const PROVIDERS = ['anthropic', 'openai', 'deepseek', 'qwen', 'google', 'acme'] as const;

export interface MachineSpec {
  form: MachineForm;
  state: MachineState;
  simulated: boolean;
  agent: AgentStatus;
  subAgents: number;
}

export const defaultSpec = (i: number): MachineSpec => ({
  form: FORMS[i % FORMS.length] ?? 'box',
  state: 'online',
  simulated: false,
  agent: i % 3 === 0 ? 'busy' : 'idle',
  subAgents: i % 4 === 1 ? 2 : 0,
});

export function controller(id: string, status: AgentStatus, provider: string | undefined, extra: Partial<AgentData> = {}): AgentData {
  return {
    id,
    label: 'controller',
    status,
    ...(provider ? { provider, model: `${provider}-demo`, modelLabel: `${provider} demo` } : {}),
    harness: 'demo-harness',
    effort: 'medium',
    ...extra,
  };
}

export function machineFrom(i: number, spec: MachineSpec): MachineData {
  const id = `m${String(i + 1).padStart(2, '0')}`;
  const sub: AgentData[] = Array.from({ length: spec.subAgents }, (_, k) => ({ id: `${id}-s${k + 1}`, label: `sub ${k + 1}`, status: 'busy' }));
  return {
    id,
    label: `demo-${i + 1}`,
    form: spec.form,
    status: spec.state === 'stale' ? 'online' : spec.state,
    lastSeenAt: iso(spec.state === 'stale' ? NOW - 6 * 60_000 : NOW),
    simulated: spec.simulated,
    agents: [controller(`${id}-c`, spec.agent, PROVIDERS[i % PROVIDERS.length], { agents: sub, activeSubAgents: spec.subAgents })],
  };
}

export function fleetFrom(specs: readonly MachineSpec[]): FleetData {
  return { asOf: iso(NOW), source: SYNTHETIC_LABEL, synthetic: true, machines: specs.map((s, i) => machineFrom(i, s)) };
}

/** Overview hero: three machines like the SPEC §3 sample. */
export const HERO: FleetData = {
  asOf: iso(NOW),
  source: SYNTHETIC_LABEL,
  synthetic: true,
  machines: [
    {
      id: 'den-tower',
      form: 'tower',
      status: 'online',
      lastSeenAt: iso(NOW),
      agents: [
        controller('den-c', 'busy', 'anthropic', {
          task: { id: 't1', ref: 'DEMO-1', status: 'running', leaseExpiresAt: iso(NOW + 8 * 60_000) },
          agents: [{ id: 'den-s1', label: 'sub 1', status: 'busy' }],
          activeSubAgents: 1,
        }),
      ],
    },
    { id: 'shelf-mini', form: 'mini', status: 'online', lastSeenAt: iso(NOW), agents: [controller('shelf-c', 'awaiting-approval', 'openai', { activeSubAgents: 0 })] },
    { id: 'attic-laptop', form: 'slab', status: 'online', simulated: true, lastSeenAt: iso(NOW), agents: [controller('attic-c', 'idle', 'google', { activeSubAgents: 0 })] },
  ],
  messages: [{ id: 'msg1', from: 'den-tower', to: 'shelf-mini', kind: 'question', sentAt: iso(NOW - 20_000), acked: false, summary: 'synthetic question' }],
};

/** A single-machine fleet for the state galleries (Machine and Agent pages). */
export function cellFleet(machine: Omit<MachineData, 'id'>): FleetData {
  return { asOf: iso(NOW), source: SYNTHETIC_LABEL, synthetic: true, machines: [{ id: 'cell', ...machine }] };
}

