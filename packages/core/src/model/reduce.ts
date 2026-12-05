import {
  AGENT_PASSTHROUGH,
  machineToState,
  messageToState,
  parseTime,
  taskToState,
  usageToState,
  type OnDiagnostic,
} from './normalize.js';
import {
  COMMANDER_ID,
  type AgentPatch,
  type AgentState,
  type EntityId,
  type FleetEvent,
  type FleetState,
  type MachineState,
  type MessageState,
  type TaskStatus,
} from './types.js';

type Maps = Pick<FleetState, 'machines' | 'agents' | 'messages'>;

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

function commit(state: FleetState, at: number, changes: Partial<Maps>): FleetState {
  return { ...state, ...changes, asOf: Math.max(state.asOf, at) };
}

function sortedMachines(entries: Iterable<MachineState>): Map<EntityId, MachineState> {
  return new Map([...entries].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((m) => [m.id, m]));
}

function patchAgent(a: AgentState, p: AgentPatch, diag?: OnDiagnostic): AgentState {
  const out: AgentState = { ...a };
  if (p.label !== undefined) out.label = p.label;
  if (p.status !== undefined) out.status = p.status;
  for (const k of AGENT_PASSTHROUGH) {
    if (p[k] !== undefined) (out as unknown as Record<string, unknown>)[k] = p[k];
  }
  if (p.usage !== undefined) out.usage = usageToState(p.usage, a.id, diag);
  if (p.task !== undefined) out.task = taskToState(p.task, diag);
  return same(out, a) ? a : out;
}

export interface ReduceOptions {
  onDiagnostic?: OnDiagnostic | undefined;
}

/**
 * The agent holding a task. null = nobody holds it (unknown task). undefined = the event is
 * fenced to a different agent: already diagnosed, the caller returns the state unchanged.
 */
function holderOf(
  state: FleetState,
  taskId: EntityId,
  fence: EntityId | undefined,
  eventType: string,
  onDiagnostic?: OnDiagnostic,
): AgentState | null | undefined {
  for (const a of state.agents.values()) {
    if (a.task?.id !== taskId) continue;
    if (fence !== undefined && fence !== a.id) {
      onDiagnostic?.({ code: 'fenced', id: taskId, message: `${eventType}: task ${taskId} is held by ${a.id}, not ${fence}; ignored` });
      return undefined;
    }
    return a;
  }
  return null;
}

/**
 * Pure, immutable event application. Unchanged maps are shared by reference. An event that
 * references an unknown entity (or changes nothing) returns the same state object;
 * unknown references are reported through onDiagnostic and never create entities.
 */
export function reduce(state: FleetState, event: FleetEvent, options: ReduceOptions = {}): FleetState {
  const onDiagnostic = options.onDiagnostic;
  const at = parseTime(event.at);
  if (at === undefined) {
    onDiagnostic?.({ code: 'invalid-time', message: `event ${event.type}: "at" is not ISO 8601` });
    return state;
  }
  const unknown = (code: 'unknown-machine' | 'unknown-agent' | 'unknown-task' | 'unknown-message', id: string): FleetState => {
    onDiagnostic?.({ code, id, message: `${event.type}: ${code.replace('unknown-', '')} ${id} is not in the state` });
    return state;
  };

  switch (event.type) {
    case 'machine-upsert': {
      const p = event.machine;
      const existing = state.machines.get(p.id);
      const { id: _id, ...fields } = p;
      const base = existing ?? machineToState({ id: p.id }, [], onDiagnostic);
      const merged: MachineState = { ...base };
      if (fields.label !== undefined) merged.label = fields.label;
      if (fields.role !== undefined) merged.role = fields.role;
      if (fields.form !== undefined) merged.form = fields.form;
      if (fields.status !== undefined) merged.status = fields.status;
      if (fields.simulated !== undefined) merged.simulated = fields.simulated;
      if (fields.lastSeenAt !== undefined) {
        const ms = parseTime(fields.lastSeenAt);
        if (ms === undefined) {
          onDiagnostic?.({ code: 'invalid-time', id: p.id, message: `machine ${p.id}: lastSeenAt is not ISO 8601` });
        } else merged.lastSeenAt = ms;
      }
      if (existing && same(merged, existing)) return state;
      return commit(state, at, { machines: sortedMachines([...state.machines.values()].filter((m) => m.id !== p.id).concat(merged)) });
    }

    case 'machine-remove': {
      if (!state.machines.has(event.machineId)) return unknown('unknown-machine', event.machineId);
      const machines = new Map(state.machines);
      machines.delete(event.machineId);
      const keptAgents = [...state.agents].filter(([, a]) => a.machineId !== event.machineId);
      const keptMessages = [...state.messages].filter(([, m]) => m.from !== event.machineId && m.to !== event.machineId);
      return commit(state, at, {
        machines,
        agents: keptAgents.length === state.agents.size ? state.agents : new Map(keptAgents),
        messages: keptMessages.length === state.messages.size ? state.messages : new Map(keptMessages),
      });
    }

    case 'heartbeat': {
      const m = state.machines.get(event.machineId);
      if (!m) return unknown('unknown-machine', event.machineId);
      const next: MachineState = { ...m, status: 'online', lastSeenAt: Math.max(m.lastSeenAt ?? at, at) };
      if (event.simulated !== undefined) next.simulated = event.simulated;
      const machines = new Map(state.machines);
      machines.set(m.id, next);
      return commit(state, at, { machines });
    }

    case 'agent-upsert': {
      const machine = state.machines.get(event.machineId);
      if (!machine) return unknown('unknown-machine', event.machineId);
      let parent: AgentState | undefined;
      if (event.parentId !== undefined) {
        parent = state.agents.get(event.parentId);
        if (!parent) return unknown('unknown-agent', event.parentId);
        if (parent.machineId !== event.machineId) {
          onDiagnostic?.({ code: 'invalid-parent', id: event.parentId, message: `agent-upsert: parent ${event.parentId} is on another machine` });
          return state;
        }
      }
      const p = event.agent;
      const existing = state.agents.get(p.id);
      const agents = new Map(state.agents);
      if (existing) {
        if (existing.machineId !== event.machineId || existing.parentId !== event.parentId) {
          onDiagnostic?.({ code: 'invalid-parent', id: p.id, message: `agent-upsert: agent ${p.id} already exists under a different parent or machine` });
          return state;
        }
        const next = patchAgent(existing, p, onDiagnostic);
        if (next === existing) return state;
        agents.set(p.id, next);
        return commit(state, at, { agents });
      }
      const created = patchAgent(
        {
          id: p.id,
          label: p.id,
          status: 'unknown',
          machineId: event.machineId,
          ...(parent ? { parentId: parent.id } : {}),
          depth: parent ? parent.depth + 1 : 0,
          childIds: [],
        },
        p,
        onDiagnostic,
      );
      agents.set(p.id, created);
      if (parent) {
        agents.set(parent.id, { ...parent, childIds: [...parent.childIds, p.id] });
        return commit(state, at, { agents });
      }
      const machines = new Map(state.machines);
      machines.set(machine.id, { ...machine, agentIds: [...machine.agentIds, p.id] });
      return commit(state, at, { agents, machines });
    }

    case 'agent-remove': {
      const target = state.agents.get(event.agentId);
      if (!target) return unknown('unknown-agent', event.agentId);
      const agents = new Map(state.agents);
      const drop = (id: EntityId): void => {
        const a = agents.get(id);
        if (!a) return;
        agents.delete(id);
        a.childIds.forEach(drop);
      };
      drop(target.id);
      if (target.parentId !== undefined) {
        const parent = agents.get(target.parentId);
        if (parent) agents.set(parent.id, { ...parent, childIds: parent.childIds.filter((c) => c !== target.id) });
        return commit(state, at, { agents });
      }
      const machine = state.machines.get(target.machineId);
      if (!machine) return commit(state, at, { agents });
      const machines = new Map(state.machines);
      machines.set(machine.id, { ...machine, agentIds: machine.agentIds.filter((c) => c !== target.id) });
      return commit(state, at, { agents, machines });
    }

    case 'agent-status': {
      const a = state.agents.get(event.agentId);
      if (!a) return unknown('unknown-agent', event.agentId);
      // The label describes the previous status; a missing label clears it rather than going stale.
      const { statusLabel: _old, ...rest } = a;
      const next: AgentState = event.statusLabel === undefined ? { ...rest, status: event.status } : { ...rest, status: event.status, statusLabel: event.statusLabel };
      if (same(next, a)) return state;
      const agents = new Map(state.agents);
      agents.set(a.id, next);
      return commit(state, at, { agents });
    }

    case 'lease': {
      const a = state.agents.get(event.agentId);
      if (!a) return unknown('unknown-agent', event.agentId);
      const agents = new Map(state.agents);
      // Exclusive: the task leaves any other agent that held it.
      for (const other of state.agents.values()) {
        if (other.id !== a.id && other.task?.id === event.task.id) {
          const { task: _task, ...rest } = other;
          agents.set(other.id, rest);
        }
      }
      agents.set(a.id, { ...a, task: taskToState(event.task, onDiagnostic) });
      return commit(state, at, { agents });
    }

    case 'complete':
    case 'fail':
    case 'cancel': {
      const status: TaskStatus = event.type === 'complete' ? 'completed' : event.type === 'fail' ? 'failed' : 'cancelled';
      const holder = holderOf(state, event.taskId, event.agentId, event.type, onDiagnostic);
      if (holder === undefined) return state;
      if (holder === null) return unknown('unknown-task', event.taskId);
      if (!holder.task || holder.task.status === status) return state;
      const agents = new Map(state.agents);
      agents.set(holder.id, { ...holder, task: { ...holder.task, status } });
      return commit(state, at, { agents });
    }

    case 'requeue': {
      const holder = holderOf(state, event.taskId, event.agentId, event.type, onDiagnostic);
      if (holder === undefined) return state;
      if (holder === null) return unknown('unknown-task', event.taskId);
      const { task: _task, ...rest } = holder;
      const agents = new Map(state.agents);
      agents.set(holder.id, rest);
      return commit(state, at, { agents });
    }

    case 'message': {
      const m = event.message;
      if (state.messages.has(m.id)) return state;
      for (const end of [m.from, m.to]) {
        if (end === COMMANDER_ID || (end === '*' && end === m.to)) continue;
        if (!state.machines.has(end)) return unknown('unknown-machine', end);
      }
      const ms: MessageState | undefined = messageToState(m, onDiagnostic);
      if (!ms) return state;
      const messages = new Map(state.messages);
      messages.set(ms.id, ms);
      return commit(state, at, { messages });
    }

    case 'message-ack': {
      const m = state.messages.get(event.messageId);
      if (!m) return unknown('unknown-message', event.messageId);
      if (m.acked) return state;
      const messages = new Map(state.messages);
      messages.set(m.id, { ...m, acked: true });
      return commit(state, at, { messages });
    }
  }
}
