import type { FleetData } from '@swarmviz/core';
import { Stage } from '../Stage';
import { NOW } from '../data/synthetic';

const OPTIONS = { now: () => NOW, motion: 'off' as const, hub: 'hide' as const };

/** One state shown on a small stage in both themes, with its text label and description. */
export function StateCell({ name, text, data }: { name: string; text: string; data: FleetData }) {
  return (
    <section className="space-y-2" data-testid="state-cell">
      <h3 className="mono text-[12px] text-[var(--svz-ink)]">
        {name} <span className="text-[var(--svz-ink-2)]">· {text}</span>
      </h3>
      <div className="grid grid-cols-2 gap-2">
        {(['dark', 'light'] as const).map((theme) => (
          <Stage key={theme} theme={theme} label="demo" data={data} options={OPTIONS} height={200} />
        ))}
      </div>
    </section>
  );
}
