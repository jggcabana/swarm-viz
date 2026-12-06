import { useMemo, useRef, useState } from 'react';
import type { FleetOptions, VizHandle } from '@swarmviz/core';
import { Stage } from './Stage';
import { Button, Field, Select } from './ui';
import { RECORDINGS, SPEEDS, fmtClock, useReplay } from './replay';

/** A stage fed only by a recorded Relay run, with a visible replay clock, pause and speed. */
export function ReplayStage({ initial = 'fleet', height = 440 }: { initial?: string; height?: number }) {
  const [key, setKey] = useState(initial);
  const handle = useRef<VizHandle<FleetOptions> | null>(null);
  const r = useReplay(key, handle);
  const options = useMemo(() => ({ now: r.now, motion: 'auto' as const }), [r.now]);
  const elapsed = (r.clockMs - r.startMs) / 1000;
  return (
    <div className="space-y-2">
      <div className="mono flex flex-wrap items-center gap-3 text-[12px] text-[var(--svz-ink-2)]">
        <Button className="min-w-[13ch]" onClick={r.toggle} aria-pressed={r.playing}>
          {r.playing ? 'Pause' : r.done ? 'Play again' : 'Play recording'}
        </Button>
        <Button onClick={r.restart}>Restart</Button>
        <Field label="speed">
          <Select value={r.speed} onChange={(e) => r.setSpeed(Number(e.target.value))}>
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}x
              </option>
            ))}
          </Select>
        </Field>
        <Field label="recording">
          <Select value={key} onChange={(e) => setKey(e.target.value)}>
            {Object.keys(RECORDINGS).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Select>
        </Field>
        <span data-testid="replay-clock">
          replay clock {fmtClock(r.clockMs)} UTC (+{elapsed.toFixed(1)} s) · event {r.applied}/{r.total} · cursor {r.cursor}
        </span>
      </div>
      <Stage
        ref={handle}
        label={r.label}
        data={r.empty}
        options={options}
        height={height}
        overlay={
          r.applied === 0 && !r.playing ? (
            <button
              type="button"
              onClick={r.toggle}
              className="mono rounded-[2px] border border-[var(--svz-state-running)] bg-[var(--svz-ground-2)] px-4 py-2 text-[13px] text-[var(--svz-ink)] hover:bg-[var(--svz-edge)] focus-visible:outline-2 focus-visible:outline-[var(--svz-ink)]"
            >
              Play the recorded run · {r.total} events
            </button>
          ) : null
        }
        caption={`${r.source}. Replayed through createRelayAdapter; the stage clock is the replay clock, not wall time. Relay diagnostics: ${r.diagnostics.length}.`}
      />
    </div>
  );
}
