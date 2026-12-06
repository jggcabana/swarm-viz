import { forwardRef } from 'react';
import type { ReactNode } from 'react';
import { SwarmFleet } from '@swarmviz/react';
import type { SwarmFleetOptions } from '@swarmviz/react';
import type { FleetData, FleetOptions, VizHandle } from '@swarmviz/core';

export type StageLabel = 'demo' | 'demo · recorded run';

export interface StageProps {
  /** Required stage label: 'demo' or 'demo · recorded run'. Shown on the stage. */
  label: StageLabel;
  data: FleetData;
  options?: SwarmFleetOptions;
  height?: number;
  /** Pin a theme for this stage (galleries show both). Default: inherit the page theme. */
  theme?: 'dark' | 'light';
  caption?: ReactNode;
  /** Drawn centred over the stage, above the drawing (e.g. a call to play a recording). */
  overlay?: ReactNode;
}

export const Stage = forwardRef<VizHandle<FleetOptions>, StageProps>(function Stage(props, ref) {
  const { label, data, options, height = 360, theme, caption, overlay } = props;
  const recorded = label === 'demo · recorded run';
  const scope = theme ? `svz svz-${theme}` : '';
  return (
    <figure
      className={`${scope} m-0 border border-[var(--svz-edge-2)] bg-[var(--svz-ground)] text-[var(--svz-ink)] rounded-[2px]`}
      data-testid="stage"
    >
      <div className="relative" style={{ height }}>
        <span
          data-testid="stage-label"
          className={`mono absolute left-2 top-2 z-10 border px-1.5 py-0.5 text-[11px] ${
            recorded ? 'border-[var(--svz-state-running)] text-[var(--svz-state-running)]' : 'border-dashed border-[var(--svz-ink-2)] text-[var(--svz-ink-2)]'
          } bg-[var(--svz-ground-2)] rounded-[2px]`}
        >
          {label}
        </span>
        <SwarmFleet ref={ref} data={data} options={options} />
        {overlay ? <div className="absolute inset-0 z-10 flex items-center justify-center">{overlay}</div> : null}
      </div>
      {caption ? <figcaption className="mono border-t border-[var(--svz-edge)] px-2 py-1 text-[11px] text-[var(--svz-ink-2)]">{caption}</figcaption> : null}
    </figure>
  );
});
