import { COMMANDER_ID, type AgentStatus, type FleetEvent, type MessageKind, type TaskRef } from '@swarmviz/core';
import type { RelayAdapterOptions, RelayCursor, RelayDiagnostic, RelayDiagnosticCode, RelayEnvelope } from './types.js';
import { validateEnvelope } from './validate.js';

export interface RelayAdapter {
  /** Validates, orders and maps one envelope. Unknown input shapes are diagnosed, never thrown. */
  ingest(envelope: unknown): readonly FleetEvent[];
  /** Forgets the cursor, held events and every projection fact. The host resets its own FleetState too. */
  reset(): void;
  readonly cursor: RelayCursor;
}

const AGENT_STATUSES: readonly string[] = ['idle', 'busy', 'awaiting-approval', 'blocked', 'stalled', 'failed', 'exhausted', 'paused', 'offline', 'unknown'];
const KINDS: Readonly<Record<string, MessageKind>> = { WORK: 'work', QUESTION: 'question', STATUS: 'status' };

/** A task an agent holds. An agent shows one chip (AgentState.task); extra holds wait behind it. */
interface Hold {
  taskId: string;
  attemptId?: string;
  ref: string;
  status: 'leased' | 'running';
  expiresAt?: string;
}

interface Remembered {
  status: AgentStatus;
  label?: string;
}

type TaskKind = 'complete' | 'fail' | 'cancel' | 'requeue';

const str = (p: Record<string, unknown>, k: string): string | undefined => (typeof p[k] === 'string' ? (p[k] as string) : undefined);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const IDENTITY_KEYS = ['provider', 'model', 'modelLabel', 'harness', 'effort'] as const;
const id = (v: string | null | undefined): string | undefined => v ?? undefined;

export function createRelayAdapter(options: RelayAdapterOptions = {}): RelayAdapter {
  let streamId: string | undefined;
  let sequence = 0;
  let lastEventId: string | undefined;
  let gapReportedAt: number | undefined;
  const held = new Map<number, { env: RelayEnvelope; unknown: boolean }>();

  // Projection facts the stream implies. Cleared by reset().
  const boardRefs = new Map<string, string>();
  const holds = new Map<string, Hold[]>(); // agentId -> live holds in assignment order
  const owner = new Map<string, string>(); // taskId -> agentId holding it
  const chip = new Map<string, { taskId: string; terminal: boolean }>(); // what the reducer shows per agent
  const settled = new Set<string>(); // tasks whose last known transition ended them
  const endedAttempts = new Set<string>();
  const statuses = new Map<string, AgentStatus>();
  const labels = new Map<string, string>();
  const machineOf = new Map<string, string>(); // agentId -> machineId, from envelopes
  /** Status and label to restore when exhaustion clears; dropped by any other status change. */
  const beforeExhausted = new Map<string, Remembered>();
  const subsOf = new Map<string, Set<string>>(); // controllerId -> sub-agent ids in the last accepted load
  const subChip = new Map<string, string>(); // sub-agent id -> taskId its chip shows (heartbeat load)
  const approvals = new Map<string, string>(); // approvalId -> agentId
  const beforeApproval = new Map<string, Remembered | undefined>();

  const diag = (code: RelayDiagnosticCode, message: string, env?: Pick<RelayEnvelope, 'streamId' | 'eventId' | 'sequence'>): void => {
    const d: RelayDiagnostic = { code, message };
    if (env) Object.assign(d, { streamId: env.streamId, eventId: env.eventId, sequence: env.sequence });
    try {
      options.onDiagnostic?.(d);
    } catch {
      // A throwing host callback must not corrupt ordering or projection state.
    }
  };

  function reset(): void {
    streamId = undefined;
    sequence = 0;
    lastEventId = undefined;
    gapReportedAt = undefined;
    held.clear();
    for (const m of [boardRefs, holds, owner, chip, statuses, beforeExhausted, approvals, beforeApproval, labels, machineOf, subsOf, subChip] as Map<string, unknown>[]) m.clear();
    for (const s of [settled, endedAttempts]) s.clear();
  }

  // ------------------------------------------------------------ agent status and chips

  function setStatus(out: FleetEvent[], at: string, agentId: string, status: AgentStatus, statusLabel?: string): void {
    beforeExhausted.delete(agentId); // only a heartbeat-driven exhaustion re-records it, after this call
    statuses.set(agentId, status);
    if (statusLabel !== undefined) labels.set(agentId, statusLabel);
    else labels.delete(agentId);
    out.push({ type: 'agent-status', at, agentId, status, ...(statusLabel !== undefined ? { statusLabel } : {}) });
  }

  const labelOf = (agentId: string): { label?: string } => (labels.has(agentId) ? { label: labels.get(agentId) as string } : {});

  /** Puts back a remembered status; idle and busy are recomputed from what the agent holds now. */
  function restore(out: FleetEvent[], at: string, agentId: string, r: Remembered | undefined): void {
    const status: AgentStatus = r === undefined ? 'unknown' : r.status === 'idle' || r.status === 'busy' ? (hasRunning(agentId) ? 'busy' : 'idle') : r.status;
    setStatus(out, at, agentId, status, r?.label);
  }

  const hasRunning = (agentId: string): boolean => (holds.get(agentId) ?? []).some((h) => h.status === 'running');

  const taskRef = (h: Hold): TaskRef => ({ id: h.taskId, ref: h.ref, status: h.status, ...(h.expiresAt !== undefined ? { leaseExpiresAt: h.expiresAt } : {}) });

  /** A genuinely new chip on the agent: a `lease` (the planner animates it from the beacon). */
  const leaseEvent = (at: string, agentId: string, h: Hold): FleetEvent => ({ type: 'lease', at, agentId, task: taskRef(h) });

  /** The chip the agent already shows changes in place (running, renewed expiry): no new motion. */
  const taskUpsert = (at: string, agentId: string, h: Hold, machineId: string = machineOf.get(agentId) as string, parentId?: string): FleetEvent => ({
    type: 'agent-upsert',
    at,
    machineId,
    ...(parentId !== undefined ? { parentId } : {}),
    agent: { id: agentId, task: taskRef(h) },
  });

  /** Fills an empty (or finished) chip with the next live hold: running first, else the earliest assigned. */
  function promote(out: FleetEvent[], at: string, agentId: string): void {
    const shown = chip.get(agentId);
    if (shown && !shown.terminal) return;
    const list = holds.get(agentId) ?? [];
    const next = list.find((h) => h.status === 'running') ?? list[0];
    if (!next) return;
    chip.set(agentId, { taskId: next.taskId, terminal: false });
    for (const [sub, task] of subChip) if (task === next.taskId) subChip.delete(sub); // the lease is exclusive: the reducer moves the chip here
    out.push(leaseEvent(at, agentId, next));
  }

  /** A task ended or moved off its holder: sub-agent chips showing it end with it (fenced to the sub-agent). */
  function endSubChips(out: FleetEvent[], at: string, taskId: string, kind: TaskKind): void {
    for (const [sub, task] of [...subChip]) {
      if (task !== taskId) continue;
      subChip.delete(sub);
      out.push({ type: kind, at, taskId, agentId: sub });
    }
  }

  /** An agent shown busy with nothing running any more is idle; any other status is left alone. */
  function settleBusy(out: FleetEvent[], at: string, agentId: string): void {
    if (statuses.get(agentId) === 'busy' && !hasRunning(agentId)) setStatus(out, at, agentId, 'idle');
  }

  /** Drops a hold and reports whether it was the agent's visible chip. */
  function dropHold(agentId: string, taskId: string): boolean {
    holds.set(agentId, (holds.get(agentId) ?? []).filter((h) => h.taskId !== taskId));
    owner.delete(taskId);
    const shown = chip.get(agentId);
    return shown?.taskId === taskId && !shown.terminal;
  }

  /** True (after a diagnostic) when the event belongs to a superseded attempt or another agent. */
  function stale(env: RelayEnvelope): boolean {
    const task = id(env.taskId);
    const attempt = id(env.attemptId);
    const holder = task !== undefined ? owner.get(task) : undefined;
    const hold = holder !== undefined ? (holds.get(holder) ?? []).find((h) => h.taskId === task) : undefined;
    const why =
      attempt !== undefined && endedAttempts.has(attempt)
        ? `attempt ${attempt} already ended`
        : holder !== undefined && id(env.agentId) !== undefined && id(env.agentId) !== holder
          ? `task ${task} is held by ${holder}, not ${id(env.agentId)}`
          : hold?.attemptId !== undefined && attempt !== undefined && attempt !== hold.attemptId
            ? `task ${task} is on attempt ${hold.attemptId}, not ${attempt}`
            : undefined;
    if (why === undefined) return false;
    diag('stale-attempt', `${env.eventType}: ${why}; ignored`, env);
    return true;
  }

  // ------------------------------------------------------------ mapping

  function assign(env: RelayEnvelope, out: FleetEvent[]): void {
    const taskId = id(env.taskId) as string;
    const agentId = id(env.agentId) as string;
    const previous = owner.get(taskId);
    const hold: Hold = {
      taskId,
      ref: boardRefs.get(taskId) ?? taskId,
      status: 'leased',
      expiresAt: str(env.payload, 'expiresAt') as string,
      ...(id(env.attemptId) !== undefined ? { attemptId: id(env.attemptId) as string } : {}),
    };
    let sameChip = false;
    if (previous !== undefined) {
      // Reassigned without an expiry event: the earlier attempt is superseded.
      const old = (holds.get(previous) ?? []).find((h) => h.taskId === taskId);
      if (old?.attemptId !== undefined && old.attemptId !== hold.attemptId) endedAttempts.add(old.attemptId);
      if (dropHold(previous, taskId)) {
        if (previous === agentId) sameChip = true; // the same agent keeps showing the task: it changes in place
        else {
          out.push({ type: 'requeue', at: env.timestamp, taskId, agentId: previous });
          chip.delete(previous);
        }
      }
      if (previous !== agentId) endSubChips(out, env.timestamp, taskId, 'requeue');
    }
    settled.delete(taskId);
    owner.set(taskId, agentId);
    holds.set(agentId, [...(holds.get(agentId) ?? []).filter((h) => h.taskId !== taskId), hold]);
    if (sameChip) out.push(taskUpsert(env.timestamp, agentId, hold));
    else promote(out, env.timestamp, agentId);
    if (previous !== undefined && previous !== agentId) promote(out, env.timestamp, previous);
  }

  function start(env: RelayEnvelope, out: FleetEvent[]): void {
    const taskId = id(env.taskId) as string;
    const agentId = id(env.agentId) as string;
    if (stale(env)) return;
    let hold = (holds.get(agentId) ?? []).find((h) => h.taskId === taskId);
    if (!hold) {
      hold = { taskId, ref: boardRefs.get(taskId) ?? taskId, status: 'running', ...(id(env.attemptId) !== undefined ? { attemptId: id(env.attemptId) as string } : {}) };
      owner.set(taskId, agentId);
      settled.delete(taskId);
      holds.set(agentId, [...(holds.get(agentId) ?? []), hold]);
    }
    hold.status = 'running';
    const shown = chip.get(agentId);
    if (shown?.taskId === taskId && !shown.terminal) out.push(taskUpsert(env.timestamp, agentId, hold));
    else promote(out, env.timestamp, agentId);
    setStatus(out, env.timestamp, agentId, 'busy');
  }

  function endTask(env: RelayEnvelope, kind: TaskKind, out: FleetEvent[]): void {
    const taskId = id(env.taskId) as string;
    const holder = owner.get(taskId);
    if (stale(env)) return;
    if (holder === undefined) {
      // Already ended (a lease expiry is followed by a requeue for the same transition): nothing to show.
      if (settled.has(taskId)) return;
      const agentId = id(env.agentId);
      out.push({ type: kind, at: env.timestamp, taskId, ...(agentId !== undefined ? { agentId } : {}) });
      return;
    }
    const attempt = (holds.get(holder) ?? []).find((h) => h.taskId === taskId)?.attemptId ?? id(env.attemptId);
    const wasShown = dropHold(holder, taskId);
    settled.add(taskId);
    if (attempt !== undefined) endedAttempts.add(attempt);
    endSubChips(out, env.timestamp, taskId, kind);
    if (wasShown) {
      out.push({ type: kind, at: env.timestamp, taskId, agentId: holder });
      if (kind === 'requeue') chip.delete(holder);
      else chip.set(holder, { taskId, terminal: true });
      promote(out, env.timestamp, holder);
    }
    settleBusy(out, env.timestamp, holder);
  }

  function statusEvent(env: RelayEnvelope, out: FleetEvent[], raw: string, reason: string | undefined): void {
    const agentId = id(env.agentId) as string;
    if (raw === 'draining') return setStatus(out, env.timestamp, agentId, 'paused', 'draining');
    if (raw === 'online') return setStatus(out, env.timestamp, agentId, hasRunning(agentId) ? 'busy' : 'idle', reason);
    if (AGENT_STATUSES.includes(raw)) return setStatus(out, env.timestamp, agentId, raw as AgentStatus, reason);
    diag('unknown-status', `${env.eventType}: status "${raw}" is not a SwarmViz status; shown as unknown`, env);
    setStatus(out, env.timestamp, agentId, 'unknown', raw);
  }

  function exhaustion(env: RelayEnvelope, out: FleetEvent[], exhausted: boolean): void {
    const agentId = id(env.agentId);
    if (agentId === undefined) return diag('unmapped-event', 'HeartbeatReceived: exhausted without an agentId; nothing to apply', env);
    const now = statuses.get(agentId);
    if (exhausted) {
      // Operator control (pause, drain) takes precedence over exhaustion (contract).
      if (now === 'exhausted' || now === 'paused') return;
      const remembered: Remembered | undefined = now === undefined ? undefined : { status: now, ...labelOf(agentId) };
      setStatus(out, env.timestamp, agentId, 'exhausted');
      if (remembered) beforeExhausted.set(agentId, remembered);
      return;
    }
    const prior = beforeExhausted.get(agentId);
    if (now === 'exhausted' && prior !== undefined) restore(out, env.timestamp, agentId, prior);
  }

  function message(env: RelayEnvelope, out: FleetEvent[]): void {
    const p = env.payload;
    if (p.messageId === undefined) return diag('legacy-message', 'AgentMessageSent has no messageId, so it cannot be acknowledged; not shown', env);
    const recipient = p.recipientType === 'broadcast' ? '*' : (p.recipientId as string);
    out.push({
      type: 'message',
      at: env.timestamp,
      message: {
        id: p.messageId as string,
        from: str(p, 'senderMachineId') ?? (id(env.machineId) as string),
        to: recipient,
        kind: KINDS[p.type as string] ?? 'other',
        sentAt: env.timestamp,
        acked: false,
        summary: p.summary as string,
        ...(str(p, 'taskId') !== undefined ? { taskId: str(p, 'taskId') as string } : {}),
      },
    });
  }

  function usage(env: RelayEnvelope, out: FleetEvent[]): void {
    const p = env.payload;
    const machineId = id(env.machineId) as string;
    if (p.source === 'unknown') return;
    const windowPercent = typeof p.windowPercent === 'number' ? p.windowPercent : undefined;
    const resetsAt = str(p, 'resetsAt');
    if (windowPercent === undefined && resetsAt === undefined) return;
    out.push({
      type: 'agent-upsert',
      at: env.timestamp,
      machineId,
      agent: { id: id(env.agentId) as string, usage: { ...(windowPercent !== undefined ? { windowPercent } : {}), ...(resetsAt !== undefined ? { resetsAt } : {}), ...(p.source === 'simulated' ? { simulated: true } : {}) } },
    });
  }

  function approval(env: RelayEnvelope, out: FleetEvent[], requested: boolean): void {
    const approvalId = env.payload.approvalId as string;
    if (requested) {
      const agentId = owner.get(id(env.taskId) as string) ?? id(env.agentId);
      if (agentId === undefined) return diag('approval-unmatched', `ApprovalRequested ${approvalId}: no assignee is known for task ${id(env.taskId)}`, env);
      if (![...approvals.values()].includes(agentId)) {
        const now = statuses.get(agentId);
        beforeApproval.set(agentId, now === undefined ? undefined : { status: now, ...labelOf(agentId) });
      }
      approvals.set(approvalId, agentId);
      if (statuses.get(agentId) !== 'awaiting-approval') setStatus(out, env.timestamp, agentId, 'awaiting-approval');
      return;
    }
    const agentId = approvals.get(approvalId);
    if (agentId === undefined) return diag('approval-unmatched', `ApprovalResolved ${approvalId}: no matching request`, env);
    approvals.delete(approvalId);
    if ([...approvals.values()].includes(agentId) || statuses.get(agentId) !== 'awaiting-approval') return;
    restore(out, env.timestamp, agentId, beforeApproval.get(agentId));
    beforeApproval.delete(agentId);
  }

  /** Heartbeat lease renewals (contract): the live attempt's expiry moves; a shown chip is re-leased with it. */
  function renew(env: RelayEnvelope, out: FleetEvent[]): void {
    const agentId = id(env.agentId);
    if (agentId === undefined) return;
    const p = env.payload;
    const renewals: { taskId?: string; attemptId?: string; expiresAt: string }[] = [];
    if (isRecord(p.renewal)) renewals.push({ ...(id(env.taskId) !== undefined ? { taskId: id(env.taskId) as string } : {}), ...(id(env.attemptId) !== undefined ? { attemptId: id(env.attemptId) as string } : {}), expiresAt: p.renewal.expiresAt as string });
    if (Array.isArray(p.renewals)) for (const r of p.renewals as Record<string, string>[]) renewals.push({ taskId: r.taskId as string, attemptId: r.attemptId as string, expiresAt: r.expiresAt as string });
    for (const r of renewals) {
      const hold = (holds.get(agentId) ?? []).find((h) => h.taskId === r.taskId);
      if (!hold || (hold.attemptId !== undefined && r.attemptId !== undefined && hold.attemptId !== r.attemptId)) continue; // unmatched proof: nothing renews
      hold.expiresAt = r.expiresAt;
      const shown = chip.get(agentId);
      if (shown?.taskId === hold.taskId && !shown.terminal) out.push(taskUpsert(env.timestamp, agentId, hold));
    }
  }

  /** Heartbeat load (contract): the controller's +N count and its reported sub-agents, nested. Absent load changes nothing. */
  function load(env: RelayEnvelope, out: FleetEvent[]): void {
    if (!isRecord(env.payload.load)) return;
    const controllerId = id(env.agentId);
    const machineId = id(env.machineId);
    if (controllerId === undefined || machineId === undefined) return diag('unmapped-event', 'HeartbeatReceived: load without machine and agent ids; nothing to apply', env);
    const l = env.payload.load as { activeSubagents: number; subagents: { subagentId: string; runtime: string; taskId: string; state: string }[] };
    const at = env.timestamp;
    const subId = (raw: string): string => [machineId, controllerId, raw].map(encodeURIComponent).join('/');
    const now = new Set(l.subagents.map((e) => subId(e.subagentId)));
    for (const gone of subsOf.get(controllerId) ?? []) {
      if (now.has(gone)) continue;
      subChip.delete(gone);
      out.push({ type: 'agent-remove', at, agentId: gone });
    }
    subsOf.set(controllerId, now);
    out.push({ type: 'agent-upsert', at, machineId, agent: { id: controllerId, activeSubAgents: l.activeSubagents } });
    for (const e of l.subagents) {
      const agentId = subId(e.subagentId);
      const word = e.state.toLowerCase();
      const status: AgentStatus = AGENT_STATUSES.includes(word) ? (word as AgentStatus) : 'unknown'; // descriptive text: only an exact status word counts
      out.push({ type: 'agent-upsert', at, machineId, parentId: controllerId, agent: { id: agentId, label: e.subagentId, runtimeLabel: e.runtime, status, statusLabel: e.state } });
      // The chip shows a task the adapter knows is live and that no other chip already shows (leases are exclusive).
      const holder = owner.get(e.taskId);
      const hold = holder === undefined ? undefined : (holds.get(holder) ?? []).find((h) => h.taskId === e.taskId);
      if (!hold) continue;
      const shownElsewhere = [...chip].some(([, c]) => c.taskId === e.taskId) || [...subChip].some(([sub, t]) => t === e.taskId && sub !== agentId);
      if (shownElsewhere) continue;
      const before = subChip.get(agentId);
      subChip.set(agentId, e.taskId);
      // A new chip, or a switch to a different live task, is a lease (so the chip arrives); only a repeat of the same task is an upsert.
      out.push(before === e.taskId ? taskUpsert(at, agentId, hold, machineId, controllerId) : leaseEvent(at, agentId, hold));
    }
  }

  function map(env: RelayEnvelope): FleetEvent[] {
    const out: FleetEvent[] = [];
    if (id(env.agentId) !== undefined && id(env.machineId) !== undefined) machineOf.set(id(env.agentId) as string, id(env.machineId) as string);
    const at = env.timestamp;
    const p = env.payload;
    const machineId = id(env.machineId) as string;
    switch (env.eventType) {
      case 'MachineRegistered':
        out.push({ type: 'machine-upsert', at, machine: { id: machineId, label: p.name as string, role: machineId === COMMANDER_ID ? 'commander' : 'worker' } });
        break;
      case 'AgentRegistered': {
        const runtime = p.runtime as string;
        const known: Record<string, string> = {};
        try {
          const identity: unknown = options.identify?.(runtime);
          if (isRecord(identity)) for (const k of IDENTITY_KEYS) if (typeof identity[k] === 'string') known[k] = identity[k] as string;
        } catch (error) {
          for (const k of Object.keys(known)) delete known[k];
          diag('identify-failed', `identify() threw for runtime "${runtime}": ${error instanceof Error ? error.message : 'unknown error'}; identity left unknown`, env);
        }
        out.push({ type: 'agent-upsert', at, machineId, agent: { id: id(env.agentId) as string, runtimeLabel: runtime, roleLabel: p.role as string, ...known } });
        break;
      }
      case 'HeartbeatReceived':
        out.push({ type: 'heartbeat', at, machineId, simulated: p.simulated as boolean });
        if (typeof p.exhausted === 'boolean') exhaustion(env, out, p.exhausted);
        renew(env, out);
        load(env, out);
        break;
      case 'MachineDisconnected':
        out.push({ type: 'machine-upsert', at, machine: { id: machineId, status: 'offline' } });
        break;
      case 'AgentStatusChanged':
        statusEvent(env, out, p.status as string, str(p, 'reason'));
        break;
      case 'WorkerStateChanged':
        statusEvent(env, out, p.state as string, str(p, 'reason'));
        break;
      case 'TaskCreated':
        if (str(p, 'boardRef') !== undefined) boardRefs.set(id(env.taskId) as string, str(p, 'boardRef') as string);
        break;
      case 'TaskAssigned':
        assign(env, out);
        break;
      case 'TaskStarted':
        start(env, out);
        break;
      case 'TaskCompleted':
        endTask(env, 'complete', out);
        break;
      case 'TaskFailed':
      case 'TaskPoisoned':
        endTask(env, 'fail', out);
        break;
      case 'TaskCancelled':
        endTask(env, 'cancel', out);
        break;
      case 'TaskRequeued':
      case 'TaskLeaseExpired':
        endTask(env, 'requeue', out);
        break;
      case 'ResultRejected':
        diag('result-rejected', `ResultRejected (${p.code as string}) for task ${id(env.taskId)}: no state change`, env);
        break;
      case 'AgentMessageSent':
        message(env, out);
        break;
      case 'MessageAcknowledged':
        out.push({ type: 'message-ack', at, messageId: p.messageId as string });
        break;
      case 'ApprovalRequested':
        approval(env, out, true);
        break;
      case 'ApprovalResolved':
        approval(env, out, false);
        break;
      case 'UsageReported':
        usage(env, out);
        break;
      case 'TaskProgressReported':
      case 'ControlIssued':
      case 'PolicyViolationDetected':
        break; // known, and the Fleet model has nothing to show for them
      default:
        diag('unmapped-event', `${env.eventType} has no FleetEvent mapping`, env);
    }
    return out;
  }

  // ------------------------------------------------------------ ordering

  function apply(entry: { env: RelayEnvelope; unknown: boolean }, out: FleetEvent[]): void {
    const { env } = entry;
    // Map first: if mapping throws, the cursor has not moved and the event stays held for a retry.
    const mapped = entry.unknown ? [] : map(env);
    sequence = env.sequence;
    lastEventId = env.eventId;
    gapReportedAt = undefined;
    if (entry.unknown) diag('unknown-event', `unknown event type ${env.eventType}; cursor advanced, no state change`, env);
    else out.push(...mapped);
  }

  function ingest(input: unknown): readonly FleetEvent[] {
    const result = validateEnvelope(input);
    if (!result.envelope) {
      const code = result.outcome === 'unsupported-version' || result.outcome === 'invalid-payload' ? result.outcome : 'invalid-envelope';
      diag(code, result.reason ?? result.outcome);
      return [];
    }
    const env = result.envelope;
    if (streamId !== undefined && env.streamId !== streamId) {
      diag('stream-replaced', `stream ${streamId} was replaced by ${env.streamId}; projection state reset`, env);
      reset();
    }
    streamId ??= env.streamId;
    if (env.sequence <= sequence) {
      if (env.sequence === sequence && env.eventId !== lastEventId) diag('conflict', `sequence ${env.sequence} was already applied as ${lastEventId}; the stream is inconsistent`, env);
      return [];
    }
    held.set(env.sequence, { env, unknown: result.outcome === 'skip-unknown-event' });
    const out: FleetEvent[] = [];
    for (let next = held.get(sequence + 1); next; next = held.get(sequence + 1)) {
      apply(next, out);
      held.delete(sequence);
    }
    if (held.size > 0 && gapReportedAt !== sequence + 1) {
      gapReportedAt = sequence + 1;
      diag('gap', `expected sequence ${sequence + 1}; holding later events until it arrives or the caller resets`, env);
    }
    return out;
  }

  return {
    ingest,
    reset,
    get cursor(): RelayCursor {
      return { ...(streamId !== undefined ? { streamId } : {}), sequence };
    },
  };
}
