import { forwardRef } from 'react';
import type { ReactNode } from 'react';
import { fleetModel } from '@swarmviz/core';
import type { EntityRef, FleetData, FleetEvent, FleetState, VizHandle, VizOptions } from '@swarmviz/core';
import { SwarmViz } from '@swarmviz/react';
import { createMachineStrip } from './machineStrip';

export interface MachineStripProps {
  /** Honesty label shown on the stage ('synthetic'). */
  label: string;
  data: FleetData;
  options?: VizOptions;
  height?: number;
  caption?: ReactNode;
}

/** The strip mounted with the generic `<SwarmViz>` wrapper: no effect glue of its own (ADR 0006). */
export const MachineStrip = forwardRef<VizHandle | null, MachineStripProps>(function MachineStrip(props, ref) {
  const { label, data, options, height = 220, caption } = props;
  return (
    <figure className="m-0 border border-[var(--svz-edge-2)] bg-[var(--svz-ground)] text-[var(--svz-ink)] rounded-[2px]" data-testid="stage">
      <div className="relative" style={{ height }}>
        <span
          data-testid="stage-label"
          className="mono absolute left-2 top-2 z-10 border border-dashed border-[var(--svz-ink-2)] bg-[var(--svz-ground-2)] px-1.5 py-0.5 text-[11px] text-[var(--svz-ink-2)] rounded-[2px]"
        >
          {label}
        </span>
        <SwarmViz<object, FleetData, FleetState, FleetEvent, EntityRef>
          ref={ref as never}
          scene={createMachineStrip}
          model={fleetModel}
          data={data}
          options={options}
          ssrRole="img"
          className="absolute inset-0"
        />
      </div>
      {caption ? <figcaption className="mono border-t border-[var(--svz-edge)] px-2 py-1 text-[11px] text-[var(--svz-ink-2)]">{caption}</figcaption> : null}
    </figure>
  );
});
