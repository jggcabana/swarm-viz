/**
 * `useViz` (ADR 0006): mount any scene and model on a host element. Owns the viz lifetime (StrictMode
 * safe: the first viz of a double mount is disposed), data and option sync, and a stable imperative handle.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { createViz } from '@swarmviz/core';
import type { VizHandle, VizModel, VizOptions, VizSceneFactory } from '@swarmviz/core';

const shallowEqual = (a: object | undefined, b: object | undefined): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k]);
};

export interface UseVizOptions<O extends object, D, R> {
  /**
   * Data to show. While it has never been given the host stays named 'waiting for data'. Going back to
   * undefined later is ignored (the last data stays; there is no D to reset to): pass an explicit empty value.
   */
  data?: D | undefined;
  options?: (VizOptions<R> & O) | undefined;
  /** Takes precedence over `options.onSelect`. */
  onSelect?: ((ref: R | null) => void) | undefined;
  /** Takes precedence over `options.onHover`. */
  onHover?: ((ref: R | null) => void) | undefined;
}

/**
 * Returns a stable handle (safe to pass to `useImperativeHandle`) that forwards to the live viz and is a
 * no-op before mount and after dispose. `factory` and `model` are read once, at mount.
 */
export function useViz<O extends object = object, D = never, S = never, E = never, R = never>(
  hostRef: RefObject<HTMLElement | null>,
  factory: VizSceneFactory<O, S, E, R>,
  model: VizModel<D, S, E>,
  props: UseVizOptions<O, D, R> = {},
): VizHandle<O, D, S, E, R> {
  const { data, options } = props;
  const vizRef = useRef<VizHandle<O, D, S, E, R> | null>(null);
  const latest = useRef({ props, factory, model });
  latest.current = { props, factory, model };
  const appliedData = useRef<D | undefined>(undefined);
  const appliedOptions = useRef<(VizOptions<R> & O) | undefined>(undefined);

  // Stable callbacks read the latest props, so changing a handler never reconfigures the viz.
  const callbacks = useRef({
    onSelect: (r: R | null) => (latest.current.props.onSelect ?? latest.current.props.options?.onSelect)?.(r),
    onHover: (r: R | null) => (latest.current.props.onHover ?? latest.current.props.options?.onHover)?.(r),
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const { props: p, factory: f, model: m } = latest.current;
    const viz = createViz<O, D, S, E, R>(host, f, { ...p.options, ...callbacks.current } as VizOptions<R> & O, { model: m });
    vizRef.current = viz;
    appliedOptions.current = p.options;
    appliedData.current = p.data;
    if (p.data !== undefined) viz.setData(p.data);
    return () => {
      // Already disposed through the handle: nothing to do (no double dispose).
      if (vizRef.current !== viz) return;
      vizRef.current = null;
      viz.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once; later props flow through the effects below
  }, []);

  useEffect(() => {
    if (data === appliedData.current) return;
    appliedData.current = data;
    if (data !== undefined) vizRef.current?.setData(data);
  }, [data]);

  useEffect(() => {
    if (shallowEqual(options, appliedOptions.current)) return;
    const previous = appliedOptions.current;
    appliedOptions.current = options;
    const patch: Record<string, unknown> = { ...options, ...callbacks.current };
    // A key that was applied and is now gone reverts to its default (same as the element).
    for (const k of Object.keys(previous ?? {})) if (!(k in patch)) patch[k] = undefined;
    vizRef.current?.setOptions(patch as Partial<VizOptions<R> & O>);
  }, [options]);

  return useMemo(
    (): VizHandle<O, D, S, E, R> => ({
      setData: (d) => vizRef.current?.setData(d),
      push: (...events) => vizRef.current?.push(...events),
      setOptions: (o) => vizRef.current?.setOptions(o),
      refreshTheme: () => vizRef.current?.refreshTheme(),
      focus: (r) => vizRef.current?.focus(r),
      get state(): S {
        return vizRef.current?.state ?? latest.current.model.empty();
      },
      dispose: () => {
        const viz = vizRef.current;
        vizRef.current = null;
        viz?.dispose();
      },
    }),
    [],
  );
}
