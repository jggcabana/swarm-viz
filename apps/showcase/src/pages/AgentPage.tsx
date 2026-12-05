import { Page } from '../ui';
import { StateCell } from './gallery';
import { AGENT_STATUSES, NOW, cellFleet, controller, iso } from '../data/synthetic';
import { AGENT_TEXT } from '../data/states';
import type { AgentData } from '@swarmviz/core';

const agent = (a: AgentData) =>
  cellFleet({ label: 'demo', status: 'online', lastSeenAt: iso(NOW), agents: [a] });

export function AgentPage() {
  const subs: AgentData[] = Array.from({ length: 5 }, (_, k) => ({ id: `s${k}`, label: `sub ${k + 1}`, status: 'busy' }));
  return (
    <Page title="Agent" lead="Agent statuses (SPEC §7). Each status has a colour, a badge glyph, eyes and a pose, so none depends on colour. Every cell is synthetic and shown in both themes.">
      <div className="grid gap-6 lg:grid-cols-2">
        {AGENT_STATUSES.map((s) => (
          <StateCell key={s} name={s} text={AGENT_TEXT[s]} data={agent(controller('c', s, 'anthropic', { activeSubAgents: 0 }))} />
        ))}
      </div>
      <h2 className="text-lg text-[var(--svz-ink)]">Sub-agents and counts</h2>
      <div className="grid gap-6 lg:grid-cols-2">
        <StateCell name="+N" text="5 listed, 7 reported: three drawn, the reported count beyond them as +N" data={agent(controller('c', 'busy', 'openai', { agents: subs, activeSubAgents: 7 }))} />
        <StateCell name="+?" text="count not reported: dashed +?, never +0" data={agent(controller('c', 'busy', 'google'))} />
      </div>
    </Page>
  );
}
