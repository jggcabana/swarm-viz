import { normalize, reduce, type Diagnostic, type FleetEvent, type FleetState } from '@swarmviz/core';
import { describe, expect, it } from 'vitest';
import fleetRun from '../../fixtures/recordings/fleet.json';
import { createRelayAdapter } from './adapter.js';
import type { RelayDiagnostic } from './types.js';

const sub = (machine: string, controller: string, id: string): string => [machine, controller, id].map(encodeURIComponent).join('/');

function rig() {
  const relay: RelayDiagnostic[] = [];
  const reducer: Diagnostic[] = [];
  const adapter = createRelayAdapter({ onDiagnostic: (d) => relay.push(d) });
  let state: FleetState = normalize({ machines: [] });
  let seq = 0;
  const log: FleetEvent[] = [];
  const send = (eventType: string, payload: Record<string, unknown>, ctx: Record<string, string> = {}): void => {
    seq += 1;
    const e = { schemaVersion: 1, streamId: 's', eventId: `e${seq}`, sequence: seq, eventType, timestamp: `2026-11-28T09:00:${String(seq % 60).padStart(2, '0')}Z`, payload, ...ctx };
    for (const ev of adapter.ingest(e)) {
      log.push(ev);
      state = reduce(state, ev, { onDiagnostic: (d) => reducer.push(d) });
    }
  };
  const get = (): FleetState => state;
  return { send, get, log, relay, reducer };
}

const A = { machineId: 'm1', agentId: 'c1' };
const beat = (load?: unknown): Record<string, unknown> => ({ simulated: false, ...(load === undefined ? {} : { load }) });
const entry = (subagentId: string, state: string, taskId = 'nope', runtime = 'sol6.1 (simulated)') => ({ subagentId, runtime, taskId, state });

function setup() {
  const r = rig();
  r.send('MachineRegistered', { name: 'M', capabilities: [] }, { machineId: 'm1' });
  r.send('AgentRegistered', { runtime: 'x', role: 'controller', capabilities: [] }, A);
  return r;
}

describe('heartbeat load', () => {
  it('nests sub-agents under the controller with verbatim runtime and state text', () => {
    const r = setup();
    r.send('HeartbeatReceived', beat({ activeSubagents: 5, assignedTasks: 0, subagents: [entry('s1', 'Stalled'), entry('s2', 'working hard')] }), A);
    const c = r.get().agents.get('c1');
    expect(c?.activeSubAgents).toBe(5);
    expect(c?.childIds).toEqual([sub('m1', 'c1', 's1'), sub('m1', 'c1', 's2')]);
    const s1 = r.get().agents.get(sub('m1', 'c1', 's1'));
    expect([s1?.parentId, s1?.label, s1?.runtimeLabel, s1?.status, s1?.statusLabel]).toEqual(['c1', 's1', 'sol6.1 (simulated)', 'stalled', 'Stalled']);
    const s2 = r.get().agents.get(sub('m1', 'c1', 's2'));
    expect([s2?.status, s2?.statusLabel]).toEqual(['unknown', 'working hard']);
    expect(r.reducer).toEqual([]);
  });

  it('ids do not collide across machines or controllers', () => {
    expect(sub('a', 'b/c', 's')).not.toBe(sub('a/b', 'c', 's'));
    expect(sub('m1', 'c', 's')).not.toBe(sub('m2', 'c', 's'));
  });

  it('a chip appears only for a live known task not shown elsewhere; a repeat is an upsert, never a lease', () => {
    const r = setup();
    r.send('TaskCreated', { title: 't', dependsOn: [], requiredCapabilities: [], boardRef: 'PAN-1' }, { taskId: 't1' });
    r.send('TaskCreated', { title: 't', dependsOn: [], requiredCapabilities: [], boardRef: 'PAN-2' }, { taskId: 't2' });
    r.send('TaskAssigned', { leaseId: 'l', expiresAt: '2026-11-28T09:10:00Z' }, { ...A, taskId: 't1', attemptId: 'a1' });
    r.send('TaskAssigned', { leaseId: 'l', expiresAt: '2026-11-28T09:10:00Z' }, { ...A, taskId: 't2', attemptId: 'a2' });
    const leases = (): number => r.log.filter((e) => e.type === 'lease').length;
    const before = leases();
    const load = { activeSubagents: 3, assignedTasks: 2, subagents: [entry('s1', 'busy', 't1'), entry('s2', 'busy', 't2'), entry('s3', 'busy', 'unknown-task')] };
    r.send('HeartbeatReceived', beat(load), A);
    expect(r.get().agents.get('c1')?.task?.id).toBe('t1'); // the controller's lease stays on the controller
    expect(r.get().agents.get(sub('m1', 'c1', 's1'))?.task).toBeUndefined(); // already shown on the controller
    expect(r.get().agents.get(sub('m1', 'c1', 's2'))?.task).toMatchObject({ id: 't2', ref: 'PAN-2', status: 'leased' });
    expect(r.get().agents.get(sub('m1', 'c1', 's3'))?.task).toBeUndefined();
    expect(leases() - before).toBe(1);
    r.send('HeartbeatReceived', beat(load), A);
    expect(leases() - before).toBe(1);
    r.send('TaskCompleted', { summary: 's', verification: [] }, { ...A, taskId: 't2', attemptId: 'a2' });
    expect(r.get().agents.get(sub('m1', 'c1', 's2'))?.task?.status).toBe('completed');
    expect(r.reducer).toEqual([]);
  });

  it('a sub-agent switching to a different live task arrives as a lease; a repeat stays an upsert', () => {
    const r = setup();
    for (const [t, ref] of [['t1', 'PAN-1'], ['t2', 'PAN-2']] as const) {
      r.send('TaskCreated', { title: 't', dependsOn: [], requiredCapabilities: [], boardRef: ref }, { taskId: t });
    }
    r.send('TaskAssigned', { leaseId: 'l', expiresAt: '2026-11-28T09:10:00Z' }, { ...A, taskId: 't1', attemptId: 'a1' });
    r.send('TaskAssigned', { leaseId: 'l', expiresAt: '2026-11-28T09:10:00Z' }, { ...A, taskId: 't2', attemptId: 'a2' });
    const s = sub('m1', 'c1', 's1');
    const leases = (): number => r.log.filter((e) => e.type === 'lease' && e.agentId === s).length;
    const ups = (): number => r.log.filter((e) => e.type === 'agent-upsert' && e.agent.id === s && e.agent.task !== undefined).length;
    const beatFor = (taskId: string): void => r.send('HeartbeatReceived', beat({ activeSubagents: 1, assignedTasks: 1, subagents: [entry('s1', 'busy', taskId)] }), A);
    beatFor('t2'); // controller chip shows t1 (first assigned); t2 is free
    expect(leases()).toBe(1);
    beatFor('t2');
    expect([leases(), ups()]).toEqual([1, 1]);
    // switch to a task another chip already shows: no chip change, no lease
    beatFor('t1');
    expect([leases(), r.get().agents.get(s)?.task?.id]).toEqual([1, 't2']);
    // switch to a different live task that no chip shows
    r.send('TaskCompleted', { summary: 's', verification: [] }, { ...A, taskId: 't1', attemptId: 'a1' });
    r.send('TaskCreated', { title: 't', dependsOn: [], requiredCapabilities: [], boardRef: 'PAN-3' }, { taskId: 't3' });
    r.send('TaskAssigned', { leaseId: 'l', expiresAt: '2026-11-28T09:10:00Z' }, { ...A, taskId: 't3', attemptId: 'a3' });
    beatFor('t3');
    expect(leases()).toBe(2);
    expect(r.get().agents.get(s)?.task).toMatchObject({ id: 't3', ref: 'PAN-3', status: 'leased' });
    expect(r.reducer).toEqual([]);
  });

  it('removes sub-agents missing from the next load; no load changes nothing; an empty list keeps the count', () => {
    const r = setup();
    r.send('HeartbeatReceived', beat({ activeSubagents: 2, assignedTasks: 0, subagents: [entry('s1', 'idle'), entry('s2', 'idle')] }), A);
    r.send('HeartbeatReceived', beat(), A);
    expect(r.get().agents.get('c1')?.childIds).toHaveLength(2);
    expect(r.get().agents.get('c1')?.activeSubAgents).toBe(2);
    r.send('HeartbeatReceived', beat({ activeSubagents: 1, assignedTasks: 0, subagents: [entry('s2', 'idle')] }), A);
    expect(r.get().agents.get('c1')?.childIds).toEqual([sub('m1', 'c1', 's2')]);
    expect(r.get().agents.has(sub('m1', 'c1', 's1'))).toBe(false);
    r.send('HeartbeatReceived', beat({ activeSubagents: 4, assignedTasks: 0, subagents: [] }), A);
    expect(r.get().agents.get('c1')?.childIds).toEqual([]);
    expect(r.get().agents.get('c1')?.activeSubAgents).toBe(4);
    expect(r.reducer).toEqual([]);
  });
});

describe('recording fleet.json load samples', () => {
  const upTo = (n: number) => {
    const relay: RelayDiagnostic[] = [];
    const reducer: Diagnostic[] = [];
    const adapter = createRelayAdapter({ onDiagnostic: (d) => relay.push(d) });
    let state: FleetState = normalize({ machines: [] });
    for (const e of fleetRun.events.filter((x) => x.sequence <= n)) for (const ev of adapter.ingest(e)) state = reduce(state, ev, { onDiagnostic: (d) => reducer.push(d) });
    return { state, relay, reducer };
  };
  const kids = (s: FleetState, id: string) => (s.agents.get(id)?.childIds ?? []).map((c) => s.agents.get(c));

  it('seq 9: zero reported; seq 14: den-controller has three stalled sub-agents, pan-101 stays on the controller chip', () => {
    const at9 = upTo(9);
    expect(at9.state.agents.get('den-controller')?.activeSubAgents).toBe(0);
    expect(at9.state.agents.get('den-controller')?.childIds).toEqual([]);
    const at14 = upTo(14);
    const subs = kids(at14.state, 'den-controller');
    expect(at14.state.agents.get('den-controller')?.activeSubAgents).toBe(3);
    expect(subs.map((a) => [a?.status, a?.statusLabel])).toEqual([['stalled', 'stalled'], ['stalled', 'stalled'], ['stalled', 'stalled']]);
    expect(subs.map((a) => a?.task?.id)).toEqual([undefined, 'pan-102', 'pan-103']);
    expect(at14.state.agents.get('den-controller')?.task?.id).toBe('pan-101');
    expect(at14.reducer).toEqual([]);
  });

  it('seq 35: shelf has three sub-agents whose state "running" is not a status word; seq 70: none; whole run clean', () => {
    const at35 = upTo(35);
    expect(at35.state.agents.get('shelf-controller')?.activeSubAgents).toBe(3);
    expect(kids(at35.state, 'shelf-controller').map((a) => [a?.status, a?.statusLabel])).toEqual([['unknown', 'running'], ['unknown', 'running'], ['unknown', 'running']]);
    const at70 = upTo(70);
    expect(at70.state.agents.get('shelf-controller')?.activeSubAgents).toBe(0);
    expect(at70.state.agents.get('shelf-controller')?.childIds).toEqual([]);
    const all = upTo(146);
    expect(all.reducer).toEqual([]);
    expect(all.relay.map((d) => d.code)).toEqual(['result-rejected']);
    expect(all.state.agents.get('shelf-controller')?.activeSubAgents).toBe(0);
  });
});
