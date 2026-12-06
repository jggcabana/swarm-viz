import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { ReactNode } from 'react';
import { createViz } from '@swarmviz/core';
import type { FleetData, VizHandle, VizOptions } from '@swarmviz/core';
import { createMachineStrip } from './machineStrip';

export interface MachineStripProps {
  /** Honesty label shown on the stage ('synthetic'). */
  label: string;
  data: FleetData;
  options?: VizOptions;
  height?: number;
  caption?: ReactNode;
}

/**
 * React glue written outside the library: @swarmviz/react only wraps Fleet, so a custom scene mounts
 * itself with createViz in an effect (finding F1).
 */
export const MachineStrip = forwardRef<VizHandle | null, MachineStripProps>(function MachineStrip(props, ref) {
  const { label, data, options, height = 220, caption } = props;
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<VizHandle | null>(null);
  const latest = useRef({ data, options });
  latest.current = { data, options };
  useImperativeHandle(ref, () => handle.current as VizHandle, []);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const h = createViz(el, createMachineStrip, { ...latest.current.options });
    h.setData(latest.current.data);
    handle.current = h;
    return () => {
      h.dispose();
      handle.current = null;
    };
  }, []);
  useEffect(() => {
    handle.current?.setData(data);
  }, [data]);
  useEffect(() => {
    if (options) handle.current?.setOptions(options);
  }, [options]);

  return (
    <figure className="m-0 border border-[var(--svz-edge-2)] bg-[var(--svz-ground)] text-[var(--svz-ink)] rounded-[2px]" data-testid="stage">
      <div className="relative" style={{ height }}>
        <span
          data-testid="stage-label"
          className="mono absolute left-2 top-2 z-10 border border-dashed border-[var(--svz-ink-2)] bg-[var(--svz-ground-2)] px-1.5 py-0.5 text-[10px] text-[var(--svz-ink-2)] rounded-[2px]"
        >
          {label}
        </span>
        <div ref={host} className="absolute inset-0" data-testid="strip-host" />
      </div>
      {caption ? <figcaption className="mono border-t border-[var(--svz-edge)] px-2 py-1 text-[10px] text-[var(--svz-ink-2)]">{caption}</figcaption> : null}
    </figure>
  );
});
