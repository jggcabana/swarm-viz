import { controllerOf, normalize, pendingFor, reduce, type Diagnostic, type FleetState } from '@swarmviz/core';
import { describe, expect, it } from 'vitest';
import fleetRun from '../../fixtures/recordings/fleet.json';
import recoveryRun from '../../fixtures/recordings/recovery.json';
import { createRelayAdapter } from './adapter.js';
import type { RelayAdapter } from './adapter.js';
import type { RelayDiagnostic } from './types.js';

interface Replayed {
  state: FleetState;
  relay: RelayDiagnostic[];
  reducer: Diagnostic[];
  adapter: RelayAdapter;
}

function replay(run: { events: readonly unknown[] }): Replayed {
  const relay: RelayDiagnostic[] = [];
  const reducer: Diagnostic[] = [];
  const adapter = createRelayAdapter({ onDiagnostic: (d) => relay.push(d) });
  let state = normalize({ machines: [] });
  for (const envelope of run.events) {
    for (const event of adapter.ingest(envelope)) state = reduce(state, event, { onDiagnostic: (d) => reducer.push(d) });
  }
  return { state, relay, reducer, adapter };
}

const chip = (s: FleetState, agentId: string): { id: string; status: string; ref: string | undefined } | undefined => {
  const t = s.agents.get(agentId)?.task;
  return t && { id: t.id, status: t.status, ref: t.ref };
};

describe('recorded run: fleet (REL-018, 146 events)', () => {
  const r = replay(fleetRun);

  it('applies every event: contiguous cursor, no reducer diagnostics, one expected relay diagnostic', () => {
    expect(r.adapter.cursor).toEqual({ streamId: '77a29e110f194ae8a62eb2a2090a318f', sequence: 146 });
    expect(r.reducer).toEqual([]);
    // Seq 75: den-controller's completion of pan-101 after its lease expired (attempt superseded).
    expect(r.relay.map((d) => [d.code, d.sequence])).toEqual([['result-rejected', 75]]);
  });

  it('machines: two workers, both online and flagged simulated; the commander is never a machine', () => {
    expect([...r.state.machines.values()].map((m) => [m.id, m.role, m.status, m.simulated, m.agentIds])).toEqual([
      ['den-tower', 'worker', 'online', true, ['den-controller']],
      ['shelf-mini', 'worker', 'online', true, ['shelf-controller']],
    ]);
  });

  it('controllers: verbatim runtime, identity left unknown, usage from the last report', () => {
    const den = controllerOf(r.state, 'den-tower');
    const shelf = controllerOf(r.state, 'shelf-mini');
    expect(den?.runtimeLabel).toBe('opus-5.5 medium (simulated)');
    expect(den?.roleLabel).toBe('controller');
    expect(den?.provider ?? den?.model ?? den?.harness ?? den?.effort).toBeUndefined();
    expect(den?.usage).toEqual({ windowPercent: 0.055, simulated: true });
    expect(shelf?.usage).toEqual({ windowPercent: 0.058, simulated: true });
  });

  it('task holders: den ran out (exhausted, last chip pan-109 failed); shelf is idle holding pan-110 leased', () => {
    expect(r.state.agents.get('den-controller')?.status).toBe('exhausted');
    expect(chip(r.state, 'den-controller')).toEqual({ id: 'pan-109', status: 'failed', ref: 'PAN-109' });
    expect(r.state.agents.get('shelf-controller')?.status).toBe('idle');
    expect(chip(r.state, 'shelf-controller')).toEqual({ id: 'pan-110', status: 'leased', ref: 'PAN-110' });
    // Seq 137 renewed pan-110 to 11:16:29.2323073Z (assigned until 11:16:28.20); the other two leases sit behind the chip.
    expect(r.state.agents.get('shelf-controller')?.task?.leaseExpiresAt).toBe(1795864589232);
  });

  it('messages: 16 sent to the commander (including its own restart check), all acknowledged', () => {
    expect(r.state.messages.size).toBe(16);
    expect([...r.state.messages.values()].every((m) => m.to === 'commander' && m.acked)).toBe(true);
    expect([...r.state.messages.values()].filter((m) => m.kind === 'question').length).toBe(7);
    expect(pendingFor(r.state, 'commander')).toEqual([]);
    expect(r.state.messages.get('6cff87f8767949b9a70c29d2f85260a9')?.from).toBe('commander');
  });
});

describe('heartbeat renewals in the recordings', () => {
  it('never produce a lease (a renewal is not a new chip)', () => {
    for (const run of [fleetRun, recoveryRun]) {
      const leases = (events: readonly unknown[]): number => {
        const adapter = createRelayAdapter();
        return events.flatMap((e) => [...adapter.ingest(e)]).filter((ev) => ev.type === 'lease').length;
      };
      const stripped = run.events.map((e) => {
        const { renewal: _one, renewals: _many, ...payload } = e.payload as Record<string, unknown>;
        return { ...e, payload };
      });
      const renewing = run.events.filter((e) => e.eventType === 'HeartbeatReceived' && ('renewal' in e.payload || ((e.payload as { renewals?: unknown[] }).renewals ?? []).length > 0));
      expect(renewing.length).toBeGreaterThan(0);
      expect(leases(run.events)).toBe(leases(stripped)); // the renewals add no lease events
    }
  });
});

describe('recorded run: recovery (REL-009, 97 events)', () => {
  const r = replay(recoveryRun);

  it('applies every event with only the two recorded rejections diagnosed', () => {
    expect(r.adapter.cursor).toEqual({ streamId: '703cdf8d2dd24abe819653ea201ce16b', sequence: 97 });
    expect(r.reducer).toEqual([]);
    expect(r.relay.map((d) => [d.code, d.sequence])).toEqual([
      ['result-rejected', 51], // stale-attempt: worker-1's old attempt on pan-201
      ['result-rejected', 54], // stale-base on pan-203
    ]);
  });

  it('one machine with both workers in registration order; no messages', () => {
    expect([...r.state.machines.values()].map((m) => [m.id, m.status, m.simulated, m.agentIds])).toEqual([['attic-laptop', 'online', true, ['attic-worker-1', 'attic-worker-2']]]);
    expect(r.state.messages.size).toBe(0);
  });

  it('worker-1: exhausted, drained and resumed, finally idle after completing pan-206', () => {
    const a = r.state.agents.get('attic-worker-1');
    expect(a?.status).toBe('idle');
    expect(a?.statusLabel).toBeUndefined();
    expect(chip(r.state, 'attic-worker-1')).toEqual({ id: 'pan-206', status: 'completed', ref: 'PAN-206' });
    expect(a?.usage).toEqual({ windowPercent: 12, simulated: true });
  });

  it('worker-1 seq 73-81: drain wins over a heartbeat exhaustion; an explicit exhausted then online clears it', () => {
    const at = (n: number): { status: string; label: string | undefined } | undefined => {
      const a = replay({ events: recoveryRun.events.filter((e) => e.sequence <= n) }).state.agents.get('attic-worker-1');
      return a && { status: a.status, label: a.statusLabel };
    };
    expect(at(73)).toEqual({ status: 'paused', label: 'draining' });
    expect(at(77)).toEqual({ status: 'paused', label: 'draining' }); // heartbeat exhausted:true does not override operator drain
    expect(at(79)).toEqual({ status: 'exhausted', label: undefined });
    expect(at(80)).toEqual({ status: 'exhausted', label: undefined });
    expect(at(81)).toEqual({ status: 'idle', label: undefined });
  });

  it('worker-2: paused by the operator after completing pan-201 on its second attempt', () => {
    const a = r.state.agents.get('attic-worker-2');
    expect(a?.status).toBe('paused');
    expect(chip(r.state, 'attic-worker-2')).toEqual({ id: 'pan-201', status: 'completed', ref: 'PAN-201' });
    expect(a?.usage).toEqual({ windowPercent: 22.4, simulated: true });
  });
});
