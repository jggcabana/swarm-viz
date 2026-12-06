/**
 * SwarmViz data model (ADR 0002, ADR 0005). Commander-owned contract.
 *
 * Public input is the nested FleetData: machines -> agents -> sub-agents.
 * Internally the runtime normalizes it to a flat FleetState and applies
 * FleetEvents with a pure reduce(). State comes from data; motion cues come
 * from events. A component never invents activity, and absent values are
 * unknown (never 0, never idle).
 */

export type EntityId = string;

/** ISO 8601 date-time in UTC, e.g. "2026-12-05T09:14:30Z". Public model times. */
export type Iso8601 = string;

/** Epoch milliseconds. Internal state times. */
export type Millis = number;

/** Reserved id of the Commander hub. Messages may target it without a registered machine. */
export const COMMANDER_ID = 'commander';

// ---------------------------------------------------------------- vocabularies

export type MachineRole = 'commander' | 'worker';

/** Identity only; state never changes the silhouette (SPEC §5). */
export type MachineForm = 'box' | 'tower' | 'mini' | 'slab';

/** As last reported. Stale is derived at render time: now - lastSeenAt > staleAfterMs. */
export type MachineStatus = 'online' | 'offline' | 'unknown';

/** SPEC §7. */
export type AgentStatus =
  | 'idle'
  | 'busy'
  | 'awaiting-approval'
  | 'blocked'
  | 'stalled'
  | 'failed'
  | 'exhausted'
  | 'paused'
  | 'offline'
  | 'unknown';

/** SPEC §10. 'queued' is not drawn on the Fleet stage. */
export type TaskStatus = 'queued' | 'leased' | 'running' | 'completed' | 'failed' | 'cancelled';

/** SPEC §9 and ADR 0005 (other = hollow circle). */
export type MessageKind = 'work' | 'question' | 'status' | 'other';

/** SPEC §8 placeholder marks exist for these; any other string renders the unknown mark. */
export type KnownProvider = 'anthropic' | 'openai' | 'deepseek' | 'qwen' | 'google';

// ---------------------------------------------------------------- public (nested) data

export interface TaskRef {
  id: EntityId;
  /** Board reference shown on the chip, e.g. "PAN-101". Falls back to id. */
  ref?: string;
  label?: string;
  status: TaskStatus;
  leaseExpiresAt?: Iso8601;
}

export interface UsageWindow {
  /** 0..100; absent = unknown. */
  windowPercent?: number;
  resetsAt?: Iso8601;
  /** True when the source labels this reading simulated; shown as such. Absent = not stated. */
  simulated?: boolean;
}

export interface AgentData {
  id: EntityId;
  label?: string;
  status?: AgentStatus;
  /** Raw status text from the source, shown in the card. */
  statusLabel?: string;
  /** Who serves the model (KnownProvider or any string). */
  provider?: string;
  /** Model id, e.g. "claude-opus-5-5". */
  model?: string;
  /** Display name, e.g. "Opus 5.5". */
  modelLabel?: string;
  /** Program running the agent loop, e.g. "claude-code", "codex-cli". */
  harness?: string;
  /** Reasoning level, e.g. "medium". */
  effort?: string;
  /** Raw free-text runtime from the source (e.g. relay "opus-5.5 medium (simulated)"), shown verbatim. Never parsed by the library. */
  runtimeLabel?: string;
  /** Raw role text from the source (e.g. relay "controller", "mock"), shown verbatim in the card. Never parsed. */
  roleLabel?: string;
  usage?: UsageWindow;
  task?: TaskRef;
  /** Sub-agents this agent reports running. May exceed agents.length (drawn as +N); absent = unknown (+?). */
  activeSubAgents?: number;
  /** Sub-agents. Nesting is the hierarchy. */
  agents?: AgentData[];
}

export interface MachineData {
  id: EntityId;
  label?: string;
  /** Default 'worker'. */
  role?: MachineRole;
  /** Default 'box'. */
  form?: MachineForm;
  /** Default 'unknown'. */
  status?: MachineStatus;
  lastSeenAt?: Iso8601;
  /** True when this machine's telemetry is simulated. Drawn with the SIMULATED tag. */
  simulated?: boolean;
  /** The first agent is the machine's controller (stands on the box); the rest join its cluster (ADR 0005). */
  agents?: AgentData[];
}

export interface MessageData {
  id: EntityId;
  /** Machine id or COMMANDER_ID. */
  from: EntityId;
  /** Machine id, COMMANDER_ID, or '*' for broadcast. */
  to: EntityId;
  kind: MessageKind;
  sentAt: Iso8601;
  acked: boolean;
  summary?: string;
  taskId?: EntityId;
}

export interface FleetData {
  /** Time the data is valid at; defaults to the latest time in the data. */
  asOf?: Iso8601;
  /** Provenance label, e.g. "Recorded Relay run @ 130ce7b" or "synthetic". */
  source?: string;
  /** True when any of this data is synthetic. Hosts must label it. */
  synthetic?: boolean;
  machines: MachineData[];
  messages?: MessageData[];
}

// ---------------------------------------------------------------- events (push)

export interface EventBase {
  at: Iso8601;
}

/** Every field optional and explicitly `undefined`-able (exactOptionalPropertyTypes). */
export type Patch<T> = { [K in keyof T]?: T[K] | undefined };

/** Patch semantics: `id` required, other fields merged; `undefined` leaves a field unchanged. */
export type MachinePatch = Patch<Omit<MachineData, 'agents' | 'id'>> & { id: EntityId };
export type AgentPatch = Patch<Omit<AgentData, 'agents' | 'id'>> & { id: EntityId };

export type FleetEvent =
  | (EventBase & { type: 'machine-upsert'; machine: MachinePatch })
  | (EventBase & { type: 'machine-remove'; machineId: EntityId })
  /** Status online; lastSeenAt = max(lastSeenAt, at), so a late beat never ages a machine. */
  | (EventBase & { type: 'heartbeat'; machineId: EntityId; simulated?: boolean })
  /** parentId absent = top-level agent of the machine. */
  | (EventBase & { type: 'agent-upsert'; machineId: EntityId; parentId?: EntityId; agent: AgentPatch })
  | (EventBase & { type: 'agent-remove'; agentId: EntityId })
  /** Sets status and replaces statusLabel (absent clears it, so a stale label never outlives its status). */
  | (EventBase & { type: 'agent-status'; agentId: EntityId; status: AgentStatus; statusLabel?: string })
  /** Exclusive: the task leaves any other agent that held it. */
  | (EventBase & { type: 'lease'; agentId: EntityId; task: TaskRef })
  /**
   * Task events: `agentId`, when given, fences the event to that holder; reduce
   * ignores and diagnoses it when another agent holds the task (superseded attempt).
   */
  | (EventBase & { type: 'complete'; taskId: EntityId; agentId?: EntityId })
  | (EventBase & { type: 'fail'; taskId: EntityId; agentId?: EntityId })
  | (EventBase & { type: 'cancel'; taskId: EntityId; agentId?: EntityId })
  /** Task returns to the queue; its chip leaves the agent. */
  | (EventBase & { type: 'requeue'; taskId: EntityId; agentId?: EntityId })
  | (EventBase & { type: 'message'; message: MessageData })
  | (EventBase & { type: 'message-ack'; messageId: EntityId });

export type FleetEventType = FleetEvent['type'];

// ---------------------------------------------------------------- internal (flat) state

export interface MachineState {
  id: EntityId;
  label: string;
  role: MachineRole;
  form: MachineForm;
  status: MachineStatus;
  lastSeenAt?: Millis;
  simulated: boolean;
  /** Top-level agent ids in order; [0] is the controller. */
  agentIds: readonly EntityId[];
}

export interface AgentState extends Omit<AgentData, 'agents' | 'task' | 'usage' | 'status' | 'label'> {
  label: string;
  status: AgentStatus;
  machineId: EntityId;
  parentId?: EntityId;
  /** 0 = top-level on its machine. */
  depth: number;
  childIds: readonly EntityId[];
  task?: Omit<TaskRef, 'leaseExpiresAt'> & { leaseExpiresAt?: Millis };
  usage?: { windowPercent?: number; resetsAt?: Millis; simulated?: boolean };
}

export interface MessageState extends Omit<MessageData, 'sentAt'> {
  sentAt: Millis;
}

/** Normalized state. Immutable: reduce() returns a new object and shares unchanged entries. */
export interface FleetState {
  asOf: Millis;
  source?: string;
  synthetic: boolean;
  /** Sorted by id (stable layout, SPEC §3). */
  machines: ReadonlyMap<EntityId, MachineState>;
  agents: ReadonlyMap<EntityId, AgentState>;
  messages: ReadonlyMap<EntityId, MessageState>;
}

/** A reference to one entity, used by selection, hover and focus. */
export type EntityRef =
  | { kind: 'machine'; id: EntityId }
  | { kind: 'agent'; id: EntityId }
  | { kind: 'message'; id: EntityId };
