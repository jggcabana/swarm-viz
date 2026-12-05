import type { AgentState, EntityId, FleetState, MachineState, MessageState } from './types.js';

/**
 * Stale = last seen longer ago than staleAfterMs. A machine never seen is unknown, not stale.
 * Exactly staleAfterMs is not stale.
 */
export function isStale(machine: MachineState, now: number, staleAfterMs: number): boolean {
  if (machine.lastSeenAt === undefined) return false;
  return now - machine.lastSeenAt > staleAfterMs;
}

export function staleMachineIds(state: FleetState, now: number, staleAfterMs: number): EntityId[] {
  const out: EntityId[] = [];
  for (const m of state.machines.values()) if (isStale(m, now, staleAfterMs)) out.push(m.id);
  return out;
}

/** The machine's first top-level agent. */
export function controllerOf(state: FleetState, machineId: EntityId): AgentState | undefined {
  const id = state.machines.get(machineId)?.agentIds[0];
  return id === undefined ? undefined : state.agents.get(id);
}

/** Unacked messages addressed to this machine, oldest first (ties keep insertion order). */
export function pendingFor(state: FleetState, machineId: EntityId): MessageState[] {
  const out: MessageState[] = [];
  for (const m of state.messages.values()) if (m.to === machineId && !m.acked) out.push(m);
  return out.sort((a, b) => a.sentAt - b.sentAt);
}

export interface SubAgentOverflow {
  /** Listed sub-agents to draw: the first `shown` of agent.childIds. */
  shown: number;
  /** Count for the +N badge (0 = no badge). */
  extra: number;
  /** True when a dashed +? badge is due: a controller with activeSubAgents absent. */
  unknown: boolean;
}

/**
 * Expects the machine's controller (depth 0): only a controller can show the +? badge, so
 * `unknown` is false for any deeper agent. When the count is absent, `extra` counts only the
 * listed sub-agents hidden by the cap.
 * SPEC §7: +N when activeSubAgents exceeds what is drawn; +? when a controller's count is absent. */
export function subAgentOverflow(agent: AgentState, cap: number): SubAgentOverflow {
  const listed = agent.childIds.length;
  const shown = Math.min(listed, Math.max(0, cap));
  const reported = agent.activeSubAgents;
  const total = reported === undefined ? listed : Math.max(listed, reported);
  return {
    shown,
    extra: total - shown,
    unknown: reported === undefined && agent.depth === 0,
  };
}
