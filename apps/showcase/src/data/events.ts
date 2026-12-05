/** Builds one synthetic FleetEvent of each type against the current runtime state (null when it has no valid target). */
import type { AgentStatus, FleetEvent, FleetEventType, FleetState, MessageKind } from '@swarmviz/core';
import { AGENT_STATUSES, iso } from './synthetic';

const KINDS: readonly MessageKind[] = ['work', 'question', 'status'];

export function eventFor(type: FleetEventType, state: FleetState, seq: number, clock: number): FleetEvent | null {
  const at = iso(clock);
  const machines = [...state.machines.values()].filter((m) => m.role === 'worker');
  const agents = [...state.agents.values()];
  const first = machines[0];
  const controllerId = first?.agentIds[0];
  const holder = agents.find((a) => a.task && a.task.status !== 'completed' && a.task.status !== 'failed');
  switch (type) {
    case 'machine-upsert':
      return { type, at, machine: { id: `pushed-${seq}`, label: `pushed-${seq}`, status: 'online', lastSeenAt: at } };
    case 'machine-remove':
      return machines.length > 0 ? { type, at, machineId: machines[machines.length - 1]!.id } : null;
    case 'heartbeat':
      return first ? { type, at, machineId: first.id } : null;
    case 'agent-upsert':
      return first && controllerId ? { type, at, machineId: first.id, parentId: controllerId, agent: { id: `pushed-agent-${seq}`, label: 'pushed sub', status: 'busy' } } : null;
    case 'agent-remove': {
      const sub = agents.filter((a) => a.depth > 0).pop();
      return sub ? { type, at, agentId: sub.id } : null;
    }
    case 'agent-status': {
      const next: AgentStatus = AGENT_STATUSES[seq % AGENT_STATUSES.length] ?? 'idle';
      return controllerId ? { type, at, agentId: controllerId, status: next, statusLabel: `pushed: ${next}` } : null;
    }
    case 'lease': {
      const free = agents.find((a) => !a.task && a.depth === 0);
      return free ? { type, at, agentId: free.id, task: { id: `task-${seq}`, ref: `DEMO-${seq}`, status: 'running', leaseExpiresAt: iso(clock + 10 * 60_000) } } : null;
    }
    case 'complete':
    case 'fail':
    case 'cancel':
    case 'requeue':
      return holder?.task ? { type, at, taskId: holder.task.id, agentId: holder.id } : null;
    case 'message': {
      const to = machines[1];
      const kind = KINDS[seq % KINDS.length] ?? 'status';
      // WORK is never delivered to the Commander (SPEC §1): with one machine, send a question there.
      if (first && to) return { type, at, message: { id: `msg-${seq}`, from: first.id, to: to.id, kind, sentAt: at, acked: false, summary: `synthetic ${kind}` } };
      return first ? { type, at, message: { id: `msg-${seq}`, from: first.id, to: 'commander', kind: 'question', sentAt: at, acked: false, summary: 'synthetic question' } } : null;
    }
    case 'message-ack': {
      const open = [...state.messages.values()].find((m) => !m.acked);
      return open ? { type, at, messageId: open.id } : null;
    }
  }
}
