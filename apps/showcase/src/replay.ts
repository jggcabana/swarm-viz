/**
 * Replays a recorded Relay run through createRelayAdapter. The replay clock (epoch ms of the recording)
 * is the stage's `options.now`; the adapter and the reducer never see the wall clock.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { FleetData, FleetOptions, VizHandle } from '@swarmviz/core';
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
  const adapterRef = useRef<RelayAdapter | null>(null);\n  const adapter = (): RelayAdapter => (adapterRef.current ??= createRelayAdapter({ onDiagnostic: (d) => diagnostics.current.push(d) }));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [, setTick] = useState(0);

  const empty = useMemo<FleetData>(() => ({ machines: [], source: rec.metadata.label, synthetic: false }), [rec]);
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
        due.push(...adapter().ingest(rec.events[next.current]));
        next.current += 1;
      }
      if (due.length > 0) handle.current?.push(...due);
      if (clock.current >= end && next.current >= rec.events.length) setPlaying(false);
      setTick((n) => n + 1);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [playing, speed, end, rec, times, handle]);

  return {
    label: rec.metadata.label,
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
    toggle: () => {\n      if (next.current >= rec.events.length) {\n        restart();\n        setPlaying(true);\n      } else setPlaying((p) => !p);\n    },
    restart,
  };
}
