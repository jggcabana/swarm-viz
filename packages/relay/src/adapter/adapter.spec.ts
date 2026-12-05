import type { FleetEvent } from '@swarmviz/core';
import { describe, expect, it } from 'vitest';
import { createRelayAdapter } from './adapter.js';
import type { RelayAdapterOptions, RelayDiagnostic } from './types.js';

interface Ctx {
  machineId?: string;
  agentId?: string;
  taskId?: string;
  attemptId?: string;
}

let eventCounter = 0;
function env(sequence: number, eventType: string, payload: Record<string, unknown>, ctx: Ctx = {}, extra: Record<string, unknown> = {}): Record<string, unknown> {
  eventCounter += 1;
  return { schemaVersion: 1, streamId: 's1', eventId: `e${eventCounter}`, sequence, eventType, timestamp: `2026-11-28T09:00:${String(sequence % 60).padStart(2, '0')}Z`, payload, ...ctx, ...extra };
}

function harness(options: RelayAdapterOptions = {}) {
  const diagnostics: RelayDiagnostic[] = [];
  const adapter = createRelayAdapter({ ...options, onDiagnostic: (d) => diagnostics.push(d) });
  let seq = 0;
  const send = (eventType: string, payload: Record<string, unknown>, ctx: Ctx = {}): FleetEvent[] => [...adapter.ingest(env(++seq, eventType, payload, ctx))];
  return { adapter, diagnostics, send };
}

const M = { machineId: 'm1' };
const A = { machineId: 'm1', agentId: 'a1' };
const task = (taskId: string, attemptId = `${taskId}-1`, agentId = 'a1'): Ctx => ({ machineId: 'm1', agentId, taskId, attemptId });
const assigned = { leaseId: 'l', expiresAt: '2026-11-28T09:10:00Z' };

describe('replay rules', () => {
  it('ignores a duplicate, holds past a gap (one diagnostic) and drains when the gap fills', () => {
    const { adapter, diagnostics } = harness();
    const reg = (n: number, id: string): Record<string, unknown> => env(n, 'MachineRegistered', { name: id, capabilities: [] }, { machineId: id });
    const first = reg(1, 'a');
    expect(adapter.ingest(first)).toHaveLength(1);
    expect(adapter.ingest(first)).toEqual([]); // same stream, id and sequence is ignored
    const a3 = reg(3, 'c');
    expect(adapter.ingest(a3)).toEqual([]);
    expect(adapter.ingest(reg(4, 'd'))).toEqual([]);
    expect(diagnostics.map((d) => d.code)).toEqual(['gap']);
    expect(adapter.cursor).toEqual({ streamId: 's1', sequence: 1 });
    const filled = adapter.ingest(reg(2, 'b'));
    expect(filled.map((e) => (e.type === 'machine-upsert' ? e.machine.id : ''))).toEqual(['b', 'c', 'd']);
    expect(adapter.cursor.sequence).toBe(4);
  });

  it('diagnoses a conflicting event at an applied sequence', () => {
    const { adapter, diagnostics } = harness();
    adapter.ingest(env(1, 'MachineRegistered', { name: 'a', capabilities: [] }, { machineId: 'a' }));
    adapter.ingest(env(1, 'MachineRegistered', { name: 'b', capabilities: [] }, { machineId: 'b' }));
    expect(diagnostics.map((d) => d.code)).toEqual(['conflict']);
  });

  it('a changed streamId emits stream-replaced and restarts at sequence 1', () => {
    const { adapter, diagnostics } = harness();
    adapter.ingest(env(1, 'MachineRegistered', { name: 'a', capabilities: [] }, { machineId: 'a' }));
    adapter.ingest(env(2, 'MachineRegistered', { name: 'b', capabilities: [] }, { machineId: 'b' }));
    const out = adapter.ingest(env(1, 'MachineRegistered', { name: 'a', capabilities: [] }, { machineId: 'a' }, { streamId: 's2' }));
    expect(diagnostics.map((d) => d.code)).toEqual(['stream-replaced']);
    expect(out).toHaveLength(1);
    expect(adapter.cursor).toEqual({ streamId: 's2', sequence: 1 });
  });

  it('unknown event types advance the cursor with a diagnostic and no event', () => {
    const { adapter, diagnostics } = harness();
    expect(adapter.ingest(env(1, 'FutureEvent', { x: 1 }))).toEqual([]);
    expect(adapter.cursor.sequence).toBe(1);
    expect(diagnostics.map((d) => d.code)).toEqual(['unknown-event']);
  });

  it('malformed events and unsupported versions do not advance the cursor', () => {
    const { adapter, diagnostics } = harness();
    expect(adapter.ingest(env(1, 'MachineRegistered', { capabilities: [] }, { machineId: 'a' }))).toEqual([]);
    expect(adapter.ingest({ nonsense: true })).toEqual([]);
    expect(adapter.ingest(env(1, 'MachineRegistered', {}, {}, { schemaVersion: 2 }))).toEqual([]);
    expect(adapter.cursor).toEqual({ sequence: 0 });
    expect(diagnostics.map((d) => d.code)).toEqual(['invalid-payload', 'invalid-envelope', 'unsupported-version']);
  });

  it('reset forgets the cursor, held events and projection facts', () => {
    const { adapter, send } = harness();
    send('MachineRegistered', { name: 'm1', capabilities: [] }, M);
    adapter.ingest(env(9, 'MachineRegistered', { name: 'x', capabilities: [] }, { machineId: 'x' }));
    adapter.reset();
    expect(adapter.cursor).toEqual({ sequence: 0 });
    expect(adapter.ingest(env(1, 'MachineRegistered', { name: 'y', capabilities: [] }, { machineId: 'y' }))).toHaveLength(1);
  });
});

describe('machine and agent mapping', () => {
  it('registers machines (commander role for the reserved id) and agents with the verbatim runtime', () => {
    const { send } = harness();
    expect(send('MachineRegistered', { name: 'Den', capabilities: [] }, M)).toEqual([{ type: 'machine-upsert', at: '2026-11-28T09:00:01Z', machine: { id: 'm1', label: 'Den', role: 'worker' } }]);
    expect(send('MachineRegistered', { name: 'Hub', capabilities: [] }, { machineId: 'commander' })[0]).toMatchObject({ machine: { role: 'commander' } });
    const out = send('AgentRegistered', { role: 'controller', runtime: 'opus-5.5 medium (simulated)', capabilities: [] }, A);
    expect(out).toEqual([{ type: 'agent-upsert', at: '2026-11-28T09:00:03Z', machineId: 'm1', agent: { id: 'a1', runtimeLabel: 'opus-5.5 medium (simulated)', roleLabel: 'controller' } }]);
  });

  it('picks only the five identity keys from identify() and survives a throwing identify()', () => {
    const odd = harness({ identify: () => ({ provider: 'x', secret: 'leak', harness: 7 }) as never });
    const out = odd.send('AgentRegistered', { role: 'r', runtime: 'rt', capabilities: [] }, A);
    expect((out[0] as { agent: object }).agent).toEqual({ id: 'a1', runtimeLabel: 'rt', roleLabel: 'r', provider: 'x' });

    const bad = harness({ identify: () => { throw new Error('boom'); } });
    const res = bad.send('AgentRegistered', { role: 'r', runtime: 'rt', capabilities: [] }, A);
    expect((res[0] as { agent: object }).agent).toEqual({ id: 'a1', runtimeLabel: 'rt', roleLabel: 'r' });
    expect(bad.diagnostics.map((d) => d.code)).toEqual(['identify-failed']);
    expect(bad.adapter.cursor.sequence).toBe(1);
  });

  it('a throwing onDiagnostic callback cannot stop the stream', () => {
    const adapter = createRelayAdapter({ onDiagnostic: () => { throw new Error('host bug'); } });
    expect(adapter.ingest(env(1, 'FutureEvent', {}))).toEqual([]);
    expect(adapter.cursor.sequence).toBe(1);
  });

  it('does not advance the cursor when mapping throws, and the event applies on retry', () => {
    const adapter = createRelayAdapter();
    let reads = 0;
    const payload = { capabilities: [] as string[], get name(): string { reads += 1; if (reads === 2) throw new Error('late failure'); return 'm1'; } };
    const e = env(1, 'MachineRegistered', payload, M);
    expect(() => adapter.ingest(e)).toThrow('late failure');
    expect(adapter.cursor).toEqual({ streamId: 's1', sequence: 0 });
    expect(adapter.ingest(e)).toHaveLength(1);
    expect(adapter.cursor.sequence).toBe(1);
  });

  it('merges identify() output only when the host supplies it', () => {
    const seen: string[] = [];
    const { send } = harness({ identify: (r) => (seen.push(r), { provider: 'anthropic', model: 'claude-opus-5-5' }) });
    const out = send('AgentRegistered', { role: 'controller', runtime: 'rt', capabilities: [] }, A);
    expect(seen).toEqual(['rt']);
    expect(out[0]).toMatchObject({ agent: { runtimeLabel: 'rt', provider: 'anthropic', model: 'claude-opus-5-5' } });
    expect(Object.keys((out[0] as { agent: object }).agent)).not.toContain('effort');
  });

  it('heartbeat carries simulated; a disconnect marks the machine offline', () => {
    const { send } = harness();
    expect(send('HeartbeatReceived', { simulated: false, cpuPercent: null }, M)).toEqual([{ type: 'heartbeat', at: '2026-11-28T09:00:01Z', machineId: 'm1', simulated: false }]);
    expect(send('MachineDisconnected', { reason: 'heartbeat-timeout' }, M)[0]).toMatchObject({ type: 'machine-upsert', machine: { id: 'm1', status: 'offline' } });
  });

  it('exhausted true sets exhausted; false restores the prior status, or does nothing when none was known', () => {
    const { send } = harness();
    send('AgentStatusChanged', { status: 'stalled' }, A);
    expect(send('HeartbeatReceived', { simulated: true, exhausted: true }, A).at(-1)).toMatchObject({ type: 'agent-status', agentId: 'a1', status: 'exhausted' });
    expect(send('HeartbeatReceived', { simulated: true, exhausted: true }, A)).toHaveLength(1); // already exhausted: only the heartbeat
    expect(send('HeartbeatReceived', { simulated: true, exhausted: false }, A).at(-1)).toMatchObject({ type: 'agent-status', status: 'stalled' });
    expect(send('HeartbeatReceived', { simulated: true, exhausted: false }, A)).toHaveLength(1);

    const fresh = harness();
    fresh.send('HeartbeatReceived', { simulated: true, exhausted: true }, { machineId: 'm1', agentId: 'b' });
    expect(fresh.send('HeartbeatReceived', { simulated: true, exhausted: false }, { machineId: 'm1', agentId: 'b' })).toHaveLength(1);
  });

  it('maps worker states: draining is paused with a label; online is idle, or busy while a task runs', () => {
    const { send } = harness();
    expect(send('WorkerStateChanged', { state: 'draining' }, A)).toMatchObject([{ status: 'paused', statusLabel: 'draining' }]);
    expect(send('WorkerStateChanged', { state: 'online' }, A)).toMatchObject([{ status: 'idle' }]);
    send('TaskAssigned', assigned, task('t1'));
    send('TaskStarted', { leaseId: 'l' }, task('t1'));
    expect(send('WorkerStateChanged', { state: 'online' }, A)).toMatchObject([{ status: 'busy' }]);
    expect(send('WorkerStateChanged', { state: 'exhausted', reason: 'budget' }, A)).toMatchObject([{ status: 'exhausted', statusLabel: 'budget' }]);
  });

  it('maps AgentStatusChanged directly and shows an unrecognized status as unknown with its raw text', () => {
    const { send, diagnostics } = harness();
    expect(send('AgentStatusChanged', { status: 'stalled', reason: 'progress-quiet' }, A)).toMatchObject([{ status: 'stalled', statusLabel: 'progress-quiet' }]);
    expect(send('AgentStatusChanged', { status: 'napping' }, A)).toMatchObject([{ status: 'unknown', statusLabel: 'napping' }]);
    expect(diagnostics.map((d) => d.code)).toEqual(['unknown-status']);
  });
});

describe('task mapping', () => {
  it('uses the board reference from TaskCreated for the chip, else the task id', () => {
    const { send } = harness();
    send('TaskCreated', { title: 't', dependsOn: [], requiredCapabilities: [], boardRef: 'PAN-1' }, { taskId: 't1' });
    expect(send('TaskAssigned', assigned, task('t1'))).toEqual([
      { type: 'lease', at: '2026-11-28T09:00:02Z', agentId: 'a1', task: { id: 't1', ref: 'PAN-1', status: 'leased', leaseExpiresAt: '2026-11-28T09:10:00Z' } },
    ]);
    expect(send('TaskAssigned', assigned, task('t2', 't2-1', 'a2'))[0]).toMatchObject({ task: { ref: 't2' } });
  });

  it('start updates the chip to running in place and marks the agent busy; completion fences to the agent and goes idle', () => {
    const { send } = harness();
    send('TaskAssigned', assigned, task('t1'));
    expect(send('TaskStarted', { leaseId: 'l' }, task('t1'))).toMatchObject([{ type: 'agent-upsert', agent: { id: 'a1', task: { id: 't1', status: 'running' } } }, { type: 'agent-status', status: 'busy' }]);
    expect(send('TaskCompleted', { summary: 's', verification: [] }, task('t1'))).toMatchObject([{ type: 'complete', taskId: 't1', agentId: 'a1' }, { type: 'agent-status', status: 'idle' }]);
  });

  it('failed, poisoned, cancelled and requeued tasks map to fail, fail, cancel and requeue', () => {
    const types = (eventType: string, payload: Record<string, unknown>, ctx: Ctx): unknown => {
      const h = harness();
      h.send('TaskAssigned', assigned, task('t1'));
      return h.send(eventType, payload, ctx).map((e) => e.type);
    };
    expect(types('TaskFailed', { reason: 'r', retryable: false }, task('t1'))).toEqual(['fail']);
    expect(types('TaskPoisoned', { attempts: 3, lastReason: 'r' }, { taskId: 't1' })).toEqual(['fail']);
    expect(types('TaskCancelled', { reason: 'r' }, { taskId: 't1' })).toEqual(['cancel']);
    expect(types('TaskRequeued', { reason: 'r' }, { taskId: 't1' })).toEqual(['requeue']);
    expect(types('TaskLeaseExpired', { leaseId: 'l', willRetry: true }, task('t1'))).toEqual(['requeue']);
  });

  it('a lease expiry followed by its requeue is one transition; stale attempts are ignored with a diagnostic', () => {
    const { send, diagnostics } = harness();
    send('TaskAssigned', assigned, task('t1', 'old'));
    expect(send('TaskLeaseExpired', { leaseId: 'l', willRetry: true }, task('t1', 'old'))).toHaveLength(1);
    expect(send('TaskRequeued', { reason: 'lease-expired' }, { taskId: 't1' })).toEqual([]);
    send('TaskAssigned', assigned, task('t1', 'new', 'a2'));
    expect(send('TaskCompleted', { summary: 's', verification: [] }, task('t1', 'old'))).toEqual([]);
    expect(diagnostics.map((d) => d.code)).toEqual(['stale-attempt']);
    expect(send('TaskCompleted', { summary: 's', verification: [] }, task('t1', 'new', 'a2'))[0]).toMatchObject({ type: 'complete', agentId: 'a2' });
  });

  it('a task from another agent is fenced out even with a fresh attempt id', () => {
    const { send, diagnostics } = harness();
    send('TaskAssigned', assigned, task('t1'));
    expect(send('TaskFailed', { reason: 'r', retryable: true }, task('t1', 't1-1', 'a9'))).toEqual([]);
    expect(diagnostics.map((d) => d.code)).toEqual(['stale-attempt']);
  });

  it('shows one chip per agent: extra leases wait behind it and the next is promoted when it ends', () => {
    const { send } = harness();
    expect(send('TaskAssigned', assigned, task('t1'))).toHaveLength(1);
    expect(send('TaskAssigned', assigned, task('t2'))).toEqual([]);
    expect(send('TaskCompleted', { summary: 's', verification: [] }, task('t2'))).toEqual([]); // a task behind the chip finishing changes nothing visible
    send('TaskAssigned', assigned, task('t3'));
    const out = send('TaskFailed', { reason: 'r', retryable: false }, task('t1'));
    expect(out.map((e) => e.type)).toEqual(['fail', 'lease']);
    expect(out[1]).toMatchObject({ task: { id: 't3', status: 'leased' } });
  });

  it('ResultRejected changes no state and TaskExpired is reported as unmapped', () => {
    const { send, diagnostics } = harness();
    expect(send('ResultRejected', { code: 'duplicate', summary: 's' }, task('t1'))).toEqual([]);
    expect(send('TaskExpired', { deadline: '2026-11-28T09:10:00Z' }, { taskId: 't1' })).toEqual([]);
    expect(send('TaskProgressReported', { summary: 's' }, task('t1'))).toEqual([]);
    expect(send('ControlIssued', { action: 'pause', operatorId: 'o' }, M)).toEqual([]);
    expect(diagnostics.map((d) => d.code)).toEqual(['result-rejected', 'unmapped-event']);
  });
});

describe('messages, approvals and usage', () => {
  const fleetSend = (over: Record<string, unknown> = {}): Record<string, unknown> => ({ type: 'QUESTION', recipientType: 'commander', recipientId: 'commander', summary: 'hi', messageId: 'msg1', senderId: 'm1', taskId: 't1', ...over });

  it('maps a fleet message (sender machine, kind, target) and its acknowledgement', () => {
    const { send } = harness();
    expect(send('AgentMessageSent', fleetSend(), A)).toEqual([
      { type: 'message', at: '2026-11-28T09:00:01Z', message: { id: 'msg1', from: 'm1', to: 'commander', kind: 'question', sentAt: '2026-11-28T09:00:01Z', acked: false, summary: 'hi', taskId: 't1' } },
    ]);
    expect(send('MessageAcknowledged', { messageId: 'msg1', recipientId: 'commander' })).toEqual([{ type: 'message-ack', at: '2026-11-28T09:00:02Z', messageId: 'msg1' }]);
  });

  it('prefers senderMachineId, maps broadcast to the model wildcard and commander sends to COMMANDER_ID', () => {
    const { send } = harness();
    expect(send('AgentMessageSent', fleetSend({ type: 'STATUS', recipientType: 'broadcast', recipientId: 'broadcast', senderMachineId: 'm1' }), A)[0]).toMatchObject({ message: { from: 'm1', to: '*', kind: 'status' } });
    expect(send('AgentMessageSent', fleetSend({ messageId: 'msg2', type: 'WORK', recipientType: 'machine', recipientId: 'm1', senderId: 'commander' }), { machineId: 'commander', agentId: 'commander' })[0]).toMatchObject({ message: { from: 'commander', to: 'm1', kind: 'work' } });
  });

  it('a legacy three-field message produces no message, only a diagnostic', () => {
    const { send, diagnostics } = harness();
    expect(send('AgentMessageSent', { recipientType: 'agent', recipientId: 'r', summary: 's' }, A)).toEqual([]);
    expect(diagnostics.map((d) => d.code)).toEqual(['legacy-message']);
  });

  it('approval requests flag the task assignee and resolution restores its prior status', () => {
    const { send, diagnostics } = harness();
    send('TaskAssigned', assigned, task('t1'));
    send('TaskStarted', { leaseId: 'l' }, task('t1'));
    const req = { approvalId: 'ap1', category: 'c', summary: 's', impact: 'i' };
    expect(send('ApprovalRequested', req, { taskId: 't1' })).toMatchObject([{ type: 'agent-status', agentId: 'a1', status: 'awaiting-approval' }]);
    expect(send('ApprovalResolved', { approvalId: 'ap1', decision: 'approved', operatorId: 'o' }, { taskId: 't1' })).toMatchObject([{ agentId: 'a1', status: 'busy' }]);
    expect(send('ApprovalResolved', { approvalId: 'nope', decision: 'approved', operatorId: 'o' }, { taskId: 't1' })).toEqual([]);
    expect(diagnostics.map((d) => d.code)).toEqual(['approval-unmatched']);
  });

  it('usage keeps absent measurements absent; unknown-source usage leaves usage unknown', () => {
    const { send } = harness();
    const base = { intervalStart: '2026-11-28T09:00:00Z', intervalEnd: '2026-11-28T09:01:00Z' };
    expect(send('UsageReported', { ...base, source: 'runner', inputTokens: 5 }, A)).toEqual([]);
    expect(send('UsageReported', { ...base, source: 'unknown', inputTokens: null }, A)).toEqual([]);
    expect(send('UsageReported', { ...base, source: 'runner', windowPercent: 0, resetsAt: '2026-11-28T10:00:00Z' }, A)).toMatchObject([
      { type: 'agent-upsert', machineId: 'm1', agent: { id: 'a1', usage: { windowPercent: 0, resetsAt: '2026-11-28T10:00:00Z' } } },
    ]);
  });

  it('simulated usage marks the usage window simulated; other sources do not', () => {
    const { send } = harness();
    const usage = { intervalStart: '2026-11-28T09:00:00Z', intervalEnd: '2026-11-28T09:01:00Z', windowPercent: 1 };
    expect(send('UsageReported', { ...usage, source: 'simulated' }, A)).toMatchObject([{ agent: { usage: { windowPercent: 1, simulated: true } } }]);
    expect((send('UsageReported', { ...usage, source: 'runner' }, A)[0] as { agent: { usage: object } }).agent.usage).toEqual({ windowPercent: 1 });
  });
});
