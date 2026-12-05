/**
 * `<SwarmFleet>`: React wrapper over core `createViz` (not over the custom element), ADR 0001.
 * Written with createElement so the package needs no JSX compiler option.
 */
import { createElement, forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { createFleetScene, createViz, normalize } from '@swarmviz/core';
import type {
  EntityRef,
  FleetData,
  FleetOptions,
  FleetState,
  VizHandle,
  VizOptions,
} from '@swarmviz/core';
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

const shallowEqual = (a: object | undefined, b: object | undefined): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k]);
};

export const SwarmFleet = forwardRef<VizHandle<FleetOptions>, SwarmFleetProps>(function SwarmFleet(props, ref) {
  const { data, options, className, style, children } = props;

  const composed = composeFleetData(children);
  const key = composed ? JSON.stringify(composed) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the content identity of `composed`
  const stable = useMemo(() => composed, [key]);
  const resolved = data ?? stable;
  const resolvedRef = useRef(resolved);
  resolvedRef.current = resolved;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const vizRef = useRef<VizHandle<FleetOptions> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const appliedData = useRef<FleetData | undefined>(undefined);
  const appliedOptions = useRef<SwarmFleetOptions | undefined>(undefined);

  // Stable callbacks read the latest props, so changing a handler never reconfigures the viz.
  const callbacks = useRef({
    onSelect: (r: EntityRef | null) => (latest.current.onSelect ?? latest.current.options?.onSelect)?.(r),
    onHover: (r: EntityRef | null) => (latest.current.onHover ?? latest.current.options?.onHover)?.(r),
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const o = latest.current.options;
    const initial = resolvedRef.current;
    const viz = createViz<FleetOptions>(host, createFleetScene(), { ...o, ...callbacks.current });
    vizRef.current = viz;
    appliedOptions.current = o;
    appliedData.current = initial;
    viz.setData(initial ?? EMPTY);
    return () => {
      // Already disposed through the handle: nothing to do (no double dispose).
      if (vizRef.current !== viz) return;
      vizRef.current = null;
      viz.dispose();
    };
  }, []);

  useEffect(() => {
    if (resolved === appliedData.current) return;
    appliedData.current = resolved;
    vizRef.current?.setData(resolved ?? EMPTY);
  }, [resolved]);

  useEffect(() => {
    if (shallowEqual(options, appliedOptions.current)) return;
    const previous = appliedOptions.current;
    appliedOptions.current = options;
    const patch: Record<string, unknown> = { ...options, ...callbacks.current };
    // A key that was applied and is now gone reverts to its default (same as the element).
    for (const k of Object.keys(previous ?? {})) if (!(k in patch)) patch[k] = undefined;
    vizRef.current?.setOptions(patch as Partial<SwarmFleetOptions>);
  }, [options]);

  useImperativeHandle(
    ref,
    (): VizHandle<FleetOptions> => ({
      setData: (d) => vizRef.current?.setData(d),
      push: (...events) => vizRef.current?.push(...events),
      setOptions: (o) => vizRef.current?.setOptions(o),
      refreshTheme: () => vizRef.current?.refreshTheme(),
      focus: (r) => vizRef.current?.focus(r),
      get state(): FleetState {
        return vizRef.current?.state ?? normalize(EMPTY);
      },
      dispose: () => {
        const viz = vizRef.current;
        vizRef.current = null;
        viz?.dispose();
      },
    }),
    [],
  );

  // No window (SSR): an empty sized host whose accessible name is the describe() text. On the client the
  // runtime owns aria-label, so React does not render it there.
  const ssrLabel =
    typeof window === 'undefined' ? createFleetScene()().describe(normalize(resolved ?? EMPTY)) : undefined;

  return createElement('div', {
    ref: hostRef,
    className: className ? `svz ${className}` : 'svz',
    style: { position: 'relative', width: '100%', height: '100%', ...style },
    role: ssrLabel === undefined ? undefined : 'group',
    'aria-label': ssrLabel,
    suppressHydrationWarning: true,
  });
});
