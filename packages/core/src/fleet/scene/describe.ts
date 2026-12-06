/** Plain-language fleet summary and per-entity labels (SPEC §14). Unknown counts say "unknown", never 0. */
import { staleMachineIds } from '../../model/selectors.js';
import type { AgentState, AgentStatus, FleetState, MachineState } from '../../model/types.js';

/** The host's name before any fleet has been given (ADR 0006): states no count. */
export const WAITING = 'Fleet: waiting for data.';

export const statusWord = (s: AgentStatus): string => s.replace('-', ' ');

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export function describeFleet(state: FleetState, now: number, staleAfterMs: number): string {
  const machines = [...state.machines.values()].filter((m) => m.role !== 'commander');
  if (machines.length === 0) return 'Fleet: no machines.';
  const stale = new Set(staleMachineIds(state, now, staleAfterMs));
  const by = { online: 0, stale: 0, offline: 0, unknown: 0 };
  for (const m of machines) by[stale.has(m.id) ? 'stale' : m.status]++;
  const mParts = (Object.keys(by) as (keyof typeof by)[]).filter((k) => by[k] > 0).map((k) => `${by[k]} ${k}`);

  const counts = new Map<AgentStatus, number>();
  let running = 0;
  for (const a of state.agents.values()) {
    counts.set(a.status, (counts.get(a.status) ?? 0) + 1);
    if (a.task?.status === 'running') running++;
  }
  const aParts = [...counts].map(([s, n]) => `${n} ${statusWord(s)}`);
  let pending = 0;
  for (const m of state.messages.values()) if (!m.acked) pending++;
  return [
    `Fleet: ${plural(machines.length, 'machine')} (${mParts.join(', ')}).`,
    `${plural(state.agents.size, 'agent')}${aParts.length ? ` (${aParts.join(', ')})` : ''}.`,
    `${plural(running, 'running task')}.`,
    `${plural(pending, 'pending message')}.`,
  ].join(' ');
}

export function agentLabel(a: AgentState, machine: MachineState | undefined, stale: boolean): string {
  const role = a.depth === 0 && machine?.agentIds[0] === a.id ? 'controller' : 'sub-agent';
  const task = a.task ? `, task ${a.task.ref ?? a.task.id}` : '';
  return `${a.label}, ${role} on ${machine?.label ?? a.machineId}: ${statusWord(a.status)}${task}${stale ? ', stale' : ''}`;
}

export function machineAriaLabel(m: MachineState, stale: boolean): string {
  return `${m.label}, machine: ${stale ? 'stale' : m.status}`;
}
