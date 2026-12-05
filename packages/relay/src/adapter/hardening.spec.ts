import type { FleetEvent } from '@swarmviz/core';
import { describe, expect, it } from 'vitest';
import { createRelayAdapter } from './adapter.js';
import type { RelayDiagnostic } from './types.js';

interface Ctx {
  machineId?: string;
  agentId?: string;
  taskId?: string;
  attemptId?: string;
}

function harness() {
  const diagnostics: RelayDiagnostic[] = [];
  const adapter = createRelayAdapter({ onDiagnostic: (d) => diagnostics.push(d) });
  let seq = 0;
  const send = (eventType: string, payload: Record<string, unknown>, ctx: Ctx = {}): FleetEvent[] => {
    seq += 1;
    return [...adapter.ingest({ schemaVersion: 1, streamId: 's1', eventId: `e${seq}`, sequence: seq, eventType, timestamp: `2026-11-28T09:00:${String(seq % 60).padStart(2, '0')}Z`, payload, ...ctx })];
  };
  return { adapter, diagnostics, send, seqNow: () => seq };
}

const A = { machineId: 'm1', agentId: 'a1' };
const task = (taskId: string, attemptId: string, agentId = 'a1'): Ctx => ({ machineId: 'm1', agentId, taskId, attemptId });
const lease = (expiresAt = '2026-11-28T09:10:00Z') => ({ leaseId: 'l', expiresAt });
const done = { summary: 's', verification: [] };
const hb = (exhausted: boolean) => ({ simulated: true, exhausted });

describe('exhaustion restore', () => {
  it('restores a busy status recomputed from holds, and the remembered label', () => {
    const h = harness();
    h.send('TaskAssigned', lease(), task('t1', 'x1'));
    h.send('TaskStarted', { leaseId: 'l' }, task('t1', 'x1'));
    h.send('HeartbeatReceived', hb(true), A);
    h.send('TaskCompleted', done, task('t1', 'x1'));
    expect(h.send('HeartbeatReceived', hb(false), A).at(-1)).toMatchObject({ type: 'agent-status', status: 'idle' }); // was busy; nothing runs now

    const l = harness();
    l.send('AgentStatusChanged', { status: 'stalled', reason: 'quiet' }, A);
    l.send('HeartbeatReceived', hb(true), A);
    expect(l.send('HeartbeatReceived', hb(false), A).at(-1)).toMatchObject({ status: 'stalled', statusLabel: 'quiet' });
  });

  it('any explicit status change, including an explicit exhausted, clears the restore point', () => {
    const h = harness();
    h.send('AgentStatusChanged', { status: 'stalled' }, A);
    h.send('HeartbeatReceived', hb(true), A);
    h.send('AgentStatusChanged', { status: 'blocked' }, A);
    h.send('AgentStatusChanged', { status: 'exhausted' }, A); // operator-visible exhaustion: no heartbeat restore point
    expect(h.send('HeartbeatReceived', hb(false), A)).toHaveLength(1); // only the heartbeat

    const e = harness();
    e.send('AgentStatusChanged', { status: 'stalled' }, A);
    e.send('HeartbeatReceived', hb(true), A);
    e.send('WorkerStateChanged', { state: 'exhausted' }, A); // explicit exhausted over a heartbeat exhaustion
    expect(e.send('HeartbeatReceived', hb(false), A)).toHaveLength(1);

    const g = harness();
    g.send('HeartbeatReceived', hb(true), A); // nothing known before: nothing to remember
    g.send('WorkerStateChanged', { state: 'online' }, A);
    expect(g.send('HeartbeatReceived', hb(false), A)).toHaveLength(1); // only the heartbeat
  });

  it('a heartbeat exhaustion does not override an operator pause or drain', () => {
    const h = harness();
    h.send('WorkerStateChanged', { state: 'draining' }, A);
    expect(h.send('HeartbeatReceived', hb(true), A)).toHaveLength(1);
  });
});

describe('approval restore', () => {
  it('recomputes idle when the task ended while awaiting approval, and restores a label otherwise', () => {
    const h = harness();
    h.send('TaskAssigned', lease(), task('t1', 'x1'));
    h.send('TaskStarted', { leaseId: 'l' }, task('t1', 'x1'));
    const req = { approvalId: 'ap', category: 'c', summary: 's', impact: 'i' };
    h.send('ApprovalRequested', req, { taskId: 't1' });
    expect(h.send('TaskCompleted', done, task('t1', 'x1'))).toMatchObject([{ type: 'complete' }]); // status stays awaiting-approval
    expect(h.send('ApprovalResolved', { approvalId: 'ap', decision: 'approved', operatorId: 'o' }, { taskId: 't1' })).toMatchObject([{ status: 'idle' }]);

    const l = harness();
    l.send('AgentStatusChanged', { status: 'stalled', reason: 'quiet' }, A);
    l.send('TaskAssigned', lease(), task('t2', 'y1'));
    l.send('ApprovalRequested', req, { taskId: 't2' });
    expect(l.send('ApprovalResolved', { approvalId: 'ap', decision: 'denied', operatorId: 'o' }, { taskId: 't2' })).toMatchObject([{ status: 'stalled', statusLabel: 'quiet' }]);
  });
});

describe('same-agent stale attempts', () => {
  it('(a) lease expires, the task returns to the same agent on a new attempt, the old attempt reports', () => {
    const h = harness();
    h.send('TaskAssigned', lease(), task('t1', 'old'));
    h.send('TaskLeaseExpired', { leaseId: 'l', willRetry: true }, task('t1', 'old'));
    h.send('TaskAssigned', lease(), task('t1', 'new'));
    const staleSeq = h.seqNow() + 1;
    expect(h.send('TaskCompleted', done, task('t1', 'old'))).toEqual([]);
    expect(h.send('TaskFailed', { reason: 'r', retryable: true }, task('t1', 'old'))).toEqual([]);
    expect(h.diagnostics.map((d) => [d.code, d.sequence])).toEqual([['stale-attempt', staleSeq], ['stale-attempt', staleSeq + 1]]);
    expect(h.send('TaskStarted', { leaseId: 'l' }, task('t1', 'new'))[0]).toMatchObject({ type: 'agent-upsert', agent: { id: 'a1', task: { id: 't1', status: 'running' } } });
  });

  it('(b) reassigned directly to the same agent with a new attempt: the chip changes in place, the old attempt is ignored', () => {
    const h = harness();
    h.send('TaskAssigned', lease('2026-11-28T09:10:00Z'), task('t1', 'old'));
    expect(h.send('TaskAssigned', lease('2026-11-28T09:20:00Z'), task('t1', 'new'))).toMatchObject([
      { type: 'agent-upsert', agent: { id: 'a1', task: { id: 't1', leaseExpiresAt: '2026-11-28T09:20:00Z' } } },
    ]);
    const staleSeq = h.seqNow() + 1;
    expect(h.send('TaskCompleted', done, task('t1', 'old'))).toEqual([]);
    expect(h.diagnostics).toMatchObject([{ code: 'stale-attempt', sequence: staleSeq }]);
  });
});

describe('cross-agent reassign', () => {
  it('a shown chip reassigned to another agent: requeue fenced to the old holder, lease on the new one, old backlog promoted', () => {
    const h = harness();
    h.send('TaskAssigned', lease(), task('t1', 'x1'));
    h.send('TaskAssigned', lease(), task('t2', 'x2'));
    const out = h.send('TaskAssigned', lease('2026-11-28T09:50:00Z'), task('t1', 'x9', 'a2'));
    expect(out).toMatchObject([
      { type: 'requeue', taskId: 't1', agentId: 'a1' },
      { type: 'lease', agentId: 'a2', task: { id: 't1', leaseExpiresAt: '2026-11-28T09:50:00Z' } },
      { type: 'lease', agentId: 'a1', task: { id: 't2' } },
    ]);
    expect(h.send('TaskCompleted', done, task('t1', 'x1'))).toEqual([]); // the old holder's attempt is superseded
    expect(h.diagnostics.map((d) => d.code)).toEqual(['stale-attempt']);
  });
});

describe('reset', () => {
  it('forgets held events, board references, holds and the exhausted memory', () => {
    const h = harness();
    h.send('TaskCreated', { title: 't', dependsOn: [], requiredCapabilities: [], boardRef: 'PAN-1' }, { taskId: 't1' });
    h.send('AgentStatusChanged', { status: 'stalled' }, A);
    h.send('HeartbeatReceived', hb(true), A);
    h.send('TaskAssigned', lease(), task('t1', 'x1'));
    h.send('TaskAssigned', lease(), task('tz', 'z1'));
    h.adapter.ingest({ schemaVersion: 1, streamId: 's1', eventId: 'late', sequence: 9, eventType: 'FutureEvent', timestamp: '2026-11-28T09:00:09Z', payload: {} });
    h.adapter.reset();
    const fresh = (n: number, eventType: string, payload: Record<string, unknown>, ctx: Ctx = {}): FleetEvent[] => [
      ...h.adapter.ingest({ schemaVersion: 1, streamId: 's1', eventId: `f${n}`, sequence: n, eventType, timestamp: '2026-11-28T10:00:00Z', payload, ...ctx }),
    ];
    for (let n = 1; n <= 8; n += 1) fresh(n, 'FutureEvent', {});
    expect(h.adapter.cursor.sequence).toBe(8); // the old held seq 9 did not drain
    expect(h.diagnostics.filter((d) => d.code === 'unknown-event')).toHaveLength(8);
    expect(fresh(9, 'TaskAssigned', lease(), task('t1', 'x2'))).toMatchObject([{ task: { ref: 't1' } }]); // PAN-1 forgotten
    expect(fresh(10, 'HeartbeatReceived', hb(false), A)).toHaveLength(1); // exhausted memory forgotten
    // tz was behind t1's chip before the reset; with holds forgotten it is an unknown task and passes through (it would be silent if still a backlog hold).
    expect(fresh(11, 'TaskCompleted', done, task('tz', 'z1'))).toMatchObject([{ type: 'complete', taskId: 'tz' }]);
  });
});

describe('heartbeat lease renewals', () => {
  const beat = { simulated: true };

  it('a singular renewal moves the shown chip expiry', () => {
    const h = harness();
    h.send('TaskAssigned', lease(), task('t1', 'x1'));
    expect(h.send('HeartbeatReceived', { ...beat, renewal: { leaseId: 'l', expiresAt: '2026-11-28T09:30:00Z' } }, task('t1', 'x1'))).toMatchObject([
      { type: 'heartbeat' },
      { type: 'agent-upsert', machineId: 'm1', agent: { id: 'a1', task: { id: 't1', status: 'leased', leaseExpiresAt: '2026-11-28T09:30:00Z' } } },
    ]);
  });

  it('plural renewals update every matching hold; a task behind the chip carries the new expiry when promoted', () => {
    const h = harness();
    h.send('TaskAssigned', lease(), task('t1', 'x1'));
    h.send('TaskAssigned', lease(), task('t2', 'x2'));
    const ex = '2026-11-28T09:40:00Z';
    const out = h.send('HeartbeatReceived', { ...beat, renewals: [{ leaseId: 'l1', taskId: 't1', attemptId: 'x1', expiresAt: ex }, { leaseId: 'l2', taskId: 't2', attemptId: 'x2', expiresAt: ex }] }, A);
    expect(out.map((e) => e.type)).toEqual(['heartbeat', 'agent-upsert']); // only the shown chip changes, and never as a new lease
    expect(h.send('TaskCompleted', done, task('t1', 'x1'))[1]).toMatchObject({ type: 'lease', task: { id: 't2', leaseExpiresAt: ex } });
  });

  it('unmatched or superseded proofs renew nothing', () => {
    const h = harness();
    h.send('TaskAssigned', lease(), task('t1', 'x1'));
    const ex = '2026-11-28T09:40:00Z';
    expect(h.send('HeartbeatReceived', { ...beat, renewals: [{ leaseId: 'l', taskId: 't1', attemptId: 'old', expiresAt: ex }, { leaseId: 'q', taskId: 'nope', attemptId: 'z', expiresAt: ex }] }, A)).toHaveLength(1);
    expect(h.send('HeartbeatReceived', beat, A)).toHaveLength(1);
  });
});
