import { Page } from '../ui';
import { StateCell } from './gallery';
import { FORMS, MACHINE_STATES, NOW, cellFleet, controller, iso } from '../data/synthetic';
import type { MachineState } from '../data/synthetic';
import { MACHINE_TEXT } from '../data/states';
import type { MachineForm } from '@swarmviz/core';

const machine = (state: MachineState, form: MachineForm = 'box', simulated = false) =>
  cellFleet({
    label: 'demo',
    form,
    status: state === 'stale' ? 'online' : state,
    lastSeenAt: iso(state === 'stale' ? NOW - 6 * 60_000 : NOW),
    simulated,
    agents: [controller('c', 'idle', 'anthropic', { activeSubAgents: 0 })],
  });

export function MachinePage() {
  return (
    <Page title="Machine" lead="Machine states (SPEC §5): status plus staleness at render time. State never changes the silhouette; the form is identity. Every cell is synthetic and shown in both themes.">
      <div className="grid gap-6 lg:grid-cols-2">
        {MACHINE_STATES.map((s) => (
          <StateCell key={s} name={s} text={MACHINE_TEXT[s]} data={machine(s)} />
        ))}
        <StateCell name="simulated" text={MACHINE_TEXT.simulated} data={machine('online', 'box', true)} />
        <StateCell name="simulated + stale" text="orthogonal: simulated combines with stale" data={machine('stale', 'box', true)} />
      </div>
      <h2 className="text-lg text-[var(--svz-ink)]">Forms</h2>
      <div className="grid gap-6 lg:grid-cols-2">
        {FORMS.map((f) => (
          <StateCell key={f} name={f} text="identity only" data={machine('online', f)} />
        ))}
      </div>
    </Page>
  );
}
