/**
 * `<SwarmFleet>`: the Fleet scene as a React component (ADR 0001), built on `<SwarmViz>` (ADR 0006) with
 * declarative `<SwarmMachine>` children. Written with createElement so the package needs no JSX compiler option.
 */
import { createElement, forwardRef, useMemo, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { createFleetScene, fleetModel } from '@swarmviz/core';
import type { EntityRef, FleetData, FleetEvent, FleetOptions, FleetState, VizHandle, VizOptions } from '@swarmviz/core';
import { SwarmViz } from '../viz/swarm-viz.js';
import { composeFleetData } from './compose.js';

export type SwarmFleetOptions = VizOptions & FleetOptions;

export interface SwarmFleetProps {
  /** Explicit data. When absent, `<SwarmMachine>` children are used. */
  data?: FleetData | undefined;
  options?: SwarmFleetOptions | undefined;
  /** Takes precedence over `options.onSelect`. */
  onSelect?: ((ref: EntityRef | null) => void) | undefined;
  /** Takes precedence over `options.onHover`. */
  onHover?: ((ref: EntityRef | null) => void) | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  /** `<SwarmMachine>` (and nested `<SwarmAgent>`) declarative children. */
  children?: ReactNode;
}

const EMPTY: FleetData = { machines: [] };
const sceneFactory = createFleetScene();

export const SwarmFleet = forwardRef<VizHandle<FleetOptions>, SwarmFleetProps>(function SwarmFleet(props, ref) {
  const { data, options, className, style, children, onSelect, onHover } = props;

  const composed = composeFleetData(children);
  const key = composed ? JSON.stringify(composed) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the content identity of `composed`
  const stable = useMemo(() => composed, [key]);
  const resolved = data ?? stable;
  // Nothing given yet: stay 'waiting for data'. Once a fleet was shown, removing it leaves an empty fleet.
  const had = useRef(false);
  if (resolved !== undefined) had.current = true;

  return createElement(SwarmViz<FleetOptions, FleetData, FleetState, FleetEvent, EntityRef>, {
    ref: ref as never,
    scene: sceneFactory,
    model: fleetModel,
    data: resolved ?? (had.current ? EMPTY : undefined),
    options,
    onSelect,
    onHover,
    className,
    style,
    ssrRole: 'group',
  });
});
