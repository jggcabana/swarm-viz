/**
 * Replays a recorded Relay run through createRelayAdapter. The replay clock (epoch ms of the recording)
 * is the stage's `options.now`; the adapter and the reducer never see the wall clock.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { FleetData, FleetEvent, FleetOptions, VizHandle } from '@swarmviz/core';
import { createRelayAdapter } from '@swarmviz/relay';
import type { RelayAdapter, RelayDiagnostic } from '@swarmviz/relay';
import fleetRun from '../../../packages/relay/fixtures/recordings/fleet.json';
import recoveryRun from '../../../packages/relay/fixtures/recordings/recovery.json';

export interface Recording {
  metadata: { label: string };
  events: readonly { timestamp: string; sequence: number }[];
}

export const RECORDINGS: Record<string, Recording> = {
  fleet: fleetRun as unknown as Recording,
  recovery: recoveryRun as unknown as Recording,
};

/**
 * Owner direction (2026-12-06): the site says once that every fleet on it is a demo, so no 'simulated'
 * concept appears on it. The recordings themselves are read-only upstream copies and flag their
 * simulated telemetry, so the showcase drops that flag here, after the relay adapter and before the
 * viz: the machine and heartbeat flags, the usage flag, and the "(simulated)" note in a verbatim
 * runtime label or message summary. Nothing else is changed. The library keeps its SIMULATED tag for real hosts.
 */
export function dropSimulated(events: readonly FleetEvent[]): FleetEvent[] {
  return events.map((e): FleetEvent => {
    if (e.type === 'heartbeat') {
      const { simulated: _s, ...rest } = e;
      return rest;
    }
    if (e.type === 'machine-upsert') {
      const { simulated: _s, ...machine } = e.machine;
      return { ...e, machine };
    }
    if (e.type === 'agent-upsert') {
      const agent = { ...e.agent };
      if (agent.usage !== undefined) {
        const { simulated: _s, ...u } = agent.usage;
        agent.usage = u;
      }
      if (agent.runtimeLabel !== undefined) agent.runtimeLabel = agent.runtimeLabel.replace(/\s*\(simulated\)$/i, '');
      return { ...e, agent };
    }
    if (e.type === 'message' && e.message.summary !== undefined) {
      return { ...e, message: { ...e.message, summary: e.message.summary.replace(/\s*\(simulated\)/gi, '') } };
    }
    return e;
  });
}

/**
 * The recordings' own label ends with a provenance note such as "(REL-018 fleet; simulated workers)".
 * Same owner direction as dropSimulated: the site-wide disclosure already says every fleet is a demo, so
 * the shown source drops the "; simulated …" clause and keeps the run, commit and scenario verbatim.
 */
export const siteSource = (label: string): string => label.replace(/;\s*simulated[^;)]*/gi, '');

export const SPEEDS = [0.5, 1, 2, 4] as const;
const TICK_MS = 50;

export const fmtClock = (ms: number): string => new Date(ms).toISOString().slice(11, 23);

export function useReplay(key: string, handle: RefObject<VizHandle<FleetOptions> | null>) {
  const rec = RECORDINGS[key] as Recording;
  const times = useMemo(() => rec.events.map((e) => Date.parse(e.timestamp)), [rec]);
  const start = (times[0] ?? 0) - 1;
  const end = times[times.length - 1] ?? 0;

  const clock = useRef(start);
  const next = useRef(0);
  const diagnostics = useRef<RelayDiagnostic[]>([]);
  const adapterRef = useRef<RelayAdapter | null>(null);
  const adapter = (): RelayAdapter => (adapterRef.current ??= createRelayAdapter({ onDiagnostic: (d) => diagnostics.current.push(d) }));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [, setTick] = useState(0);

  const source = siteSource(rec.metadata.label);
  const empty = useMemo<FleetData>(() => ({ machines: [], source, synthetic: false }), [source]);
  const now = useCallback(() => clock.current, []);

  const restart = useCallback(() => {
    clock.current = start;
    next.current = 0;
    diagnostics.current = [];
    adapter().reset();
    handle.current?.setData(empty);
    setPlaying(false);
    setTick((n) => n + 1);
  }, [start, empty, handle]);

  // A different recording starts from its own beginning.
  useEffect(() => {
    restart();
  }, [restart]);

  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    const id = setInterval(() => {
      const t = performance.now();
      const dt = Math.min(t - last, 250) * speed;
      last = t;
      clock.current = Math.min(clock.current + dt, end);
      const due = [];
      while (next.current < rec.events.length && (times[next.current] ?? Infinity) <= clock.current) {
        due.push(...dropSimulated(adapter().ingest(rec.events[next.current])));
        next.current += 1;
      }
      if (due.length > 0) handle.current?.push(...due);
      if (clock.current >= end && next.current >= rec.events.length) setPlaying(false);
      setTick((n) => n + 1);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [playing, speed, end, rec, times, handle]);

  return {
    label: 'demo · recorded run' as const,
    source,
    empty,
    now,
    clockMs: clock.current,
    startMs: start,
    done: next.current >= rec.events.length,
    applied: next.current,
    total: rec.events.length,
    cursor: adapter().cursor.sequence,
    diagnostics: diagnostics.current,
    playing,
    speed,
    setSpeed,
    toggle: () => {
      if (next.current >= rec.events.length) {
        restart();
        setPlaying(true);
      } else setPlaying((p) => !p);
    },
    restart,
  };
}
