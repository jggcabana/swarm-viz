import type {
  AgentData,
  AgentState,
  FleetData,
  FleetState,
  MachineData,
  MachineState,
  MessageData,
  MessageState,
  TaskRef,
  UsageWindow,
} from './types.js';

export type DiagnosticCode =
  | 'duplicate-id'
  | 'invalid-time'
  | 'unknown-machine'
  | 'unknown-agent'
  | 'unknown-task'
  | 'unknown-message'
  | 'invalid-parent'
  /** A task event named an agent that is not the current holder (superseded attempt). */
  | 'fenced';

/** Reported through an optional callback; the model layer never throws on bad data. */
export interface Diagnostic {
  code: DiagnosticCode;
  message: string;
  id?: string;
}

export type OnDiagnostic = (diagnostic: Diagnostic) => void;

export interface NormalizeOptions {
  onDiagnostic?: OnDiagnostic;
}

/** ISO 8601 to epoch ms; undefined when it does not parse. */
export function parseTime(iso: string | undefined): number | undefined {
  if (iso === undefined) return undefined;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? undefined : ms;
}

export function formatTime(ms: number): string {
  return new Date(ms).toISOString();
}

/** Optional fields copied verbatim between data, patches and state. */
export const AGENT_PASSTHROUGH = [
  'statusLabel',
  'provider',
  'model',
  'modelLabel',
  'harness',
  'effort',
  'runtimeLabel',
  'roleLabel',
  'activeSubAgents',
] as const;

export function taskToState(task: TaskRef, onDiagnostic?: OnDiagnostic): NonNullable<AgentState['task']> {
  const out: NonNullable<AgentState['task']> = { id: task.id, status: task.status };
  if (task.ref !== undefined) out.ref = task.ref;
  if (task.label !== undefined) out.label = task.label;
  if (task.leaseExpiresAt !== undefined) {
    const ms = parseTime(task.leaseExpiresAt);
    if (ms === undefined) {
      onDiagnostic?.({ code: 'invalid-time', id: task.id, message: `task ${task.id}: leaseExpiresAt is not ISO 8601` });
    } else out.leaseExpiresAt = ms;
  }
  return out;
}

export function usageToState(
  usage: UsageWindow,
  id: string,
  onDiagnostic?: OnDiagnostic,
): NonNullable<AgentState['usage']> {
  const out: NonNullable<AgentState['usage']> = {};
  if (usage.windowPercent !== undefined) out.windowPercent = usage.windowPercent;
  if (usage.simulated !== undefined) out.simulated = usage.simulated;
  if (usage.resetsAt !== undefined) {
    const ms = parseTime(usage.resetsAt);
    if (ms === undefined) {
      onDiagnostic?.({ code: 'invalid-time', id, message: `agent ${id}: usage.resetsAt is not ISO 8601` });
    } else out.resetsAt = ms;
  }
  return out;
}

export function machineToState(
  m: Omit<MachineData, 'agents'>,
  agentIds: readonly string[],
  onDiagnostic?: OnDiagnostic,
): MachineState {
  const out: MachineState = {
    id: m.id,
    label: m.label ?? m.id,
    role: m.role ?? 'worker',
    form: m.form ?? 'box',
    status: m.status ?? 'unknown',
    simulated: m.simulated ?? false,
    agentIds,
  };
  if (m.lastSeenAt !== undefined) {
    const ms = parseTime(m.lastSeenAt);
    if (ms === undefined) {
      onDiagnostic?.({ code: 'invalid-time', id: m.id, message: `machine ${m.id}: lastSeenAt is not ISO 8601` });
    } else out.lastSeenAt = ms;
  }
  return out;
}

export function messageToState(m: MessageData, onDiagnostic?: OnDiagnostic): MessageState | undefined {
  const sentAt = parseTime(m.sentAt);
  if (sentAt === undefined) {
    onDiagnostic?.({ code: 'invalid-time', id: m.id, message: `message ${m.id}: sentAt is not ISO 8601` });
    return undefined;
  }
  return { ...m, sentAt };
}

/** Nested public data to flat internal state. Never throws; problems go to onDiagnostic. */
export function normalize(data: FleetData, options: NormalizeOptions = {}): FleetState {
  const diag = options.onDiagnostic;
  const agents = new Map<string, AgentState>();
  const machineList: MachineState[] = [];
  const seenMachines = new Set<string>();
  let latest: number | undefined;
  const bump = (ms: number | undefined): void => {
    if (ms !== undefined && (latest === undefined || ms > latest)) latest = ms;
  };

  const addAgent = (a: AgentData, machineId: string, parentId: string | undefined, depth: number): string | undefined => {
    if (agents.has(a.id)) {
      diag?.({ code: 'duplicate-id', id: a.id, message: `duplicate agent id ${a.id}; first wins` });
      return undefined;
    }
    const state: AgentState = {
      id: a.id,
      label: a.label ?? a.id,
      status: a.status ?? 'unknown',
      machineId,
      depth,
      childIds: [],
    };
    if (parentId !== undefined) state.parentId = parentId;
    for (const k of AGENT_PASSTHROUGH) {
      if (a[k] !== undefined) (state as unknown as Record<string, unknown>)[k] = a[k];
    }
    if (a.usage) state.usage = usageToState(a.usage, a.id, diag);
    if (a.task) state.task = taskToState(a.task, diag);
    agents.set(a.id, state);
    const childIds: string[] = [];
    for (const c of a.agents ?? []) {
      const cid = addAgent(c, machineId, a.id, depth + 1);
      if (cid !== undefined) childIds.push(cid);
    }
    state.childIds = childIds;
    return a.id;
  };

  for (const m of data.machines) {
    if (seenMachines.has(m.id)) {
      diag?.({ code: 'duplicate-id', id: m.id, message: `duplicate machine id ${m.id}; first wins` });
      continue;
    }
    seenMachines.add(m.id);
    const agentIds: string[] = [];
    for (const a of m.agents ?? []) {
      const id = addAgent(a, m.id, undefined, 0);
      if (id !== undefined) agentIds.push(id);
    }
    const ms = machineToState(m, agentIds, diag);
    bump(ms.lastSeenAt);
    machineList.push(ms);
  }
  machineList.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const messages = new Map<string, MessageState>();
  for (const m of data.messages ?? []) {
    if (messages.has(m.id)) {
      diag?.({ code: 'duplicate-id', id: m.id, message: `duplicate message id ${m.id}; first wins` });
      continue;
    }
    const ms = messageToState(m, diag);
    if (!ms) continue;
    bump(ms.sentAt);
    messages.set(m.id, ms);
  }

  let asOf = parseTime(data.asOf);
  if (data.asOf !== undefined && asOf === undefined) {
    diag?.({ code: 'invalid-time', message: 'asOf is not ISO 8601; using the latest time in the data' });
  }
  asOf ??= latest ?? 0;

  const state: FleetState = {
    asOf,
    synthetic: data.synthetic ?? false,
    machines: new Map(machineList.map((m) => [m.id, m])),
    agents,
    messages,
  };
  if (data.source !== undefined) state.source = data.source;
  return state;
}

function agentToData(state: FleetState, id: string): AgentData {
  const a = state.agents.get(id) as AgentState;
  const out: AgentData = { id: a.id, label: a.label, status: a.status };
  for (const k of AGENT_PASSTHROUGH) {
    if (a[k] !== undefined) (out as unknown as Record<string, unknown>)[k] = a[k];
  }
  if (a.usage) {
    const u: UsageWindow = {};
    if (a.usage.windowPercent !== undefined) u.windowPercent = a.usage.windowPercent;
    if (a.usage.simulated !== undefined) u.simulated = a.usage.simulated;
    if (a.usage.resetsAt !== undefined) u.resetsAt = formatTime(a.usage.resetsAt);
    out.usage = u;
  }
  if (a.task) {
    const { leaseExpiresAt, ...rest } = a.task;
    out.task = leaseExpiresAt === undefined ? { ...rest } : { ...rest, leaseExpiresAt: formatTime(leaseExpiresAt) };
  }
  if (a.childIds.length > 0) out.agents = a.childIds.map((c) => agentToData(state, c));
  return out;
}

/**
 * Flat state back to nested data, defaults explicit. Times are written in the canonical
 * millisecond form (YYYY-MM-DDTHH:mm:ss.sssZ). Empty agents/messages arrays are omitted.
 */
export function toFleetData(state: FleetState): FleetData {
  const machines: MachineData[] = [];
  for (const m of state.machines.values()) {
    const out: MachineData = {
      id: m.id,
      label: m.label,
      role: m.role,
      form: m.form,
      status: m.status,
      simulated: m.simulated,
    };
    if (m.lastSeenAt !== undefined) out.lastSeenAt = formatTime(m.lastSeenAt);
    if (m.agentIds.length > 0) out.agents = m.agentIds.map((id) => agentToData(state, id));
    machines.push(out);
  }
  const data: FleetData = { asOf: formatTime(state.asOf), synthetic: state.synthetic, machines };
  if (state.source !== undefined) data.source = state.source;
  if (state.messages.size > 0) {
    data.messages = [...state.messages.values()].map((m) => ({ ...m, sentAt: formatTime(m.sentAt) }));
  }
  return data;
}
