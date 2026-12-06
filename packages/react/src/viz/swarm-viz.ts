/**
 * `<SwarmViz scene model>` (ADR 0006): any scene on any model. Written with createElement so the package
 * needs no JSX compiler option. StrictMode- and SSR-safe.
 */
import { createElement, forwardRef, useImperativeHandle, useRef } from 'react';
import type { CSSProperties, ForwardedRef, ReactElement } from 'react';
import type { SceneContext, VizHandle, VizModel, VizOptions, VizSceneFactory } from '@swarmviz/core';
import { useViz } from './use-viz.js';

export interface SwarmVizProps<O extends object, D, S, E, R> {
  /** Creates the scene. Read once, at mount. */
  scene: VizSceneFactory<O, S, E, R>;
  /** The domain. Read once, at mount. */
  model: VizModel<D, S, E>;
  /** Data. While absent the host is named 'waiting for data'. */
  data?: D | undefined;
  options?: (VizOptions<R> & O) | undefined;
  /** Takes precedence over `options.onSelect`. */
  onSelect?: ((ref: R | null) => void) | undefined;
  /** Takes precedence over `options.onHover`. */
  onHover?: ((ref: R | null) => void) | undefined;
  /** Role of the server-rendered host, until the scene sets its own on mount. Default 'img'. */
  ssrRole?: string | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
}

/** The accessible name a server render gives the host: the scene's own text, from the data it was given. */
function ssrName<O extends object, D, S, E, R>(p: SwarmVizProps<O, D, S, E, R>): string {
  const scene = p.scene();
  const o = p.options;
  // Only what describe() may read: options, now and staleAfterMs. There is no host, size or motion on a server.
  const ctx = {
    options: { ...o, now: o?.now ?? Date.now, staleAfterMs: o?.staleAfterMs ?? 90000 },
  } as unknown as SceneContext<O, R>;
  return p.data === undefined && scene.waiting
    ? scene.waiting(ctx)
    : scene.describe(p.data === undefined ? p.model.empty() : p.model.normalize(p.data), ctx);
}

function SwarmVizImpl<O extends object, D, S, E, R>(
  props: SwarmVizProps<O, D, S, E, R>,
  ref: ForwardedRef<VizHandle<O, D, E, R, S>>,
): ReactElement {
  const { className, style, ssrRole } = props;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const handle = useViz<O, D, S, E, R>(hostRef, props.scene, props.model, props);
  useImperativeHandle(ref, () => handle, [handle]);

  // No window (SSR): an empty sized host with its accessible name. On the client the runtime owns
  // aria-label (and role), so React does not render them there.
  const server = typeof window === 'undefined';
  return createElement('div', {
    ref: hostRef,
    className: className ? `svz ${className}` : 'svz',
    style: { position: 'relative', width: '100%', height: '100%', ...style },
    role: server ? (ssrRole ?? 'img') : undefined,
    'aria-label': server ? ssrName(props) : undefined,
    suppressHydrationWarning: true,
  });
}

export const SwarmViz = forwardRef(SwarmVizImpl) as <O extends object = object, D = never, S = never, E = never, R = never>(
  props: SwarmVizProps<O, D, S, E, R> & { ref?: ForwardedRef<VizHandle<O, D, E, R, S>> },
) => ReactElement;
