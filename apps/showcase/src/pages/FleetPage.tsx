import { useMemo, useRef, useState } from 'react';
import type { FleetOptions, MachineForm, AgentStatus, VizHandle, MotionMode } from '@swarmviz/core';
import type { MarkSet } from '@swarmviz/core';
import { Button, Code, Field, Page, Select } from '../ui';
import { Stage } from '../Stage';
import { ReplayStage } from '../ReplayStage';
import { AGENT_STATUSES, FORMS, MACHINE_STATES, NOW, defaultSpec, fleetFrom } from '../data/synthetic';
import type { MachineSpec, MachineState } from '../data/synthetic';
import { EVENT_TYPES } from '../data/states';
import { eventFor } from '../data/events';

const MOTIONS: readonly MotionMode[] = ['auto', 'full', 'reduced', 'off'];
const MARKS: readonly MarkSet[] = ['logo', 'ascii', 'monogram'];

export interface PlaygroundProps {
  theme: 'dark' | 'light';
  onTheme: (t: 'dark' | 'light') => void;
  /** Hide the machine table (Motion page reuses the stage and buttons). */
  compact?: boolean;
}

export function Playground({ theme, onTheme, compact = false }: PlaygroundProps) {
  const [count, setCount] = useState(compact ? 3 : 4);
  const [specs, setSpecs] = useState<MachineSpec[]>(() => Array.from({ length: 12 }, (_, i) => defaultSpec(i)));
  const [marks, setMarks] = useState<MarkSet>('logo');
  const [motion, setMotion] = useState<MotionMode>('auto');
  const [note, setNote] = useState('');
  const handle = useRef<VizHandle<FleetOptions> | null>(null);
  const clock = useRef(NOW);
  const seq = useRef(0);

  const data = useMemo(() => fleetFrom(specs.slice(0, count)), [specs, count]);
  const options = useMemo(() => ({ marks, motion, now: () => clock.current }), [marks, motion]);
  const patch = (i: number, p: Partial<MachineSpec>) => setSpecs((s) => s.map((m, k) => (k === i ? { ...m, ...p } : m)));

  const push = (type: (typeof EVENT_TYPES)[number]) => {
    const h = handle.current;
    if (!h) return;
    seq.current += 1;
    clock.current += 1000;
    const ev = eventFor(type, h.state, seq.current, clock.current);
    if (!ev) return setNote(`${type}: no valid target right now`);
    h.push(ev);
    setNote(`pushed ${type}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <Field label={`machines ${count}`}>
          <input type="range" min={1} max={12} value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="machine count" />
        </Field>
        <Field label="marks">
          <Select value={marks} onChange={(e) => setMarks(e.target.value as MarkSet)}>
            {MARKS.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </Field>
        <Field label="motion">
          <Select value={motion} onChange={(e) => setMotion(e.target.value as MotionMode)}>
            {MOTIONS.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </Field>
        <Button onClick={() => onTheme(theme === 'dark' ? 'light' : 'dark')}>Theme: {theme}</Button>
      </div>
      <Stage
        ref={handle}
        label="synthetic"
        data={data}
        options={options}
        height={compact ? 360 : 460}
        caption={`Synthetic machines; editing the form resets the stage. Stage clock is frozen and advances 1 s per pushed event. ${count >= 12 ? 'Density scale applies at 12 machines (SPEC §3). ' : ''}${note}`}
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="push events">
        {EVENT_TYPES.map((t) => (
          <Button key={t} onClick={() => push(t)}>{t}</Button>
        ))}
      </div>
      {compact ? null : (
        <table className="mono w-full text-[11px] text-[var(--svz-ink-2)]">
          <thead>
            <tr className="text-left"><th>#</th><th>form</th><th>status</th><th>simulated</th><th>controller</th><th>sub-agents</th></tr>
          </thead>
          <tbody>
            {specs.slice(0, count).map((s, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td><Select aria-label={`form ${i + 1}`} value={s.form} onChange={(e) => patch(i, { form: e.target.value as MachineForm })}>{FORMS.map((f) => <option key={f}>{f}</option>)}</Select></td>
                <td><Select aria-label={`status ${i + 1}`} value={s.state} onChange={(e) => patch(i, { state: e.target.value as MachineState })}>{MACHINE_STATES.map((f) => <option key={f}>{f}</option>)}</Select></td>
                <td><input type="checkbox" aria-label={`simulated ${i + 1}`} checked={s.simulated} onChange={(e) => patch(i, { simulated: e.target.checked })} /></td>
                <td><Select aria-label={`agent status ${i + 1}`} value={s.agent} onChange={(e) => patch(i, { agent: e.target.value as AgentStatus })}>{AGENT_STATUSES.map((f) => <option key={f}>{f}</option>)}</Select></td>
                <td><Select aria-label={`sub-agents ${i + 1}`} value={s.subAgents} onChange={(e) => patch(i, { subAgents: Number(e.target.value) })}>{[0, 1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</Select></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function FleetPage(props: Omit<PlaygroundProps, 'compact'>) {
  return (
    <Page title="Fleet" lead="The Fleet visualization: a Commander hub, worker machines on a ring and a controller agent per machine. Everything below is a playground over synthetic data, then a recorded run.">
      <Playground {...props} />
      <h2 className="text-lg text-[var(--svz-ink)]">Play a recording</h2>
      <ReplayStage />
      <Code>{`import { SwarmFleet } from '@swarmviz/react';
<SwarmFleet data={fleetData} options={{ marks: 'logo', motion: 'auto' }} />`}</Code>
    </Page>
  );
}
