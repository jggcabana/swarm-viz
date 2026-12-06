/**
 * Runtime contract (ADR 0003 as amended by ADR 0005). Commander-owned.
 *
 * The runtime is renderer-neutral. It owns a sized host element, the
 * event-motion frame loop, motion policy, visibility pausing, the accessible
 * name and disposal. Each VizScene creates its own rendering surface inside
 * the host: Fleet uses an <svg> plus an HTML overlay (labels, agent card);
 * a future WebGL scene would create its own canvas.
 */
import type { EntityRef, FleetData, FleetEvent, FleetState, Millis } from '../model/types.js';

/**
 * Type parameters (ADR 0006): O = scene options, D = input data, S = scene state, E = event, R = entity
 * ref, always in the order O, D, S, E, R (a list without D is O, S, E, R). All default to the Fleet types,
 * so `VizScene`, `VizHandle<FleetOptions>` and `createViz<FleetOptions>(...)` are unchanged.
 */

/**
 * Motion policy (SPEC ยง12.6).
 * - auto: follows prefers-reduced-motion
 * - full: event motion animates; the busy loop runs
 * - reduced: nothing travels or loops; each event is one --svz-dur-xfade crossfade
 * - off: render once per change, no crossfade
 */
export type MotionMode = 'auto' | 'full' | 'reduced' | 'off';

/** Motion after resolving 'auto'. */
export type EffectiveMotion = 'full' | 'reduced' | 'off';

/** Motion tokens read from the host's computed --svz-dur-* / --svz-ease-* (fallback: tokens.css values). */
export interface MotionTokens {
  xfade: Millis;
  check: Millis;
  hold: Millis;
  fade: Millis;
  hop: Millis;
  leg: Millis;
  legMin: Millis;
  legMax: Millis;
  /** px per second */
  crawlSpeed: number;
  returnRatio: number;
  pause: Millis;
  drop: Millis;
  blip: Millis;
  chip: Millis;
  settle: Millis;
  crack: Millis;
  busy: Millis;
  /** cubic-bezier control points [x1, y1, x2, y2] */
  easeTravel: readonly [number, number, number, number];
  easeSettle: readonly [number, number, number, number];
  easeFade: readonly [number, number, number, number];
  easeBreathe: readonly [number, number, number, number];
}

export interface VizOptions<R = EntityRef> {
  motion?: MotionMode;
  /** Upper bound for the event-motion loop. Default 30. */
  maxFps?: number;
  /** Optional decorative ground drift (SPEC ยง1). Never encodes state. Default false. */
  ambient?: boolean;
  /** Show machine labels and state lines. Default true. */
  labels?: boolean;
  /** Host clock in epoch ms. Default Date.now. Replay hosts pass the stream clock. */
  now?: () => Millis;
  /** Default 90000 (ADR 0005). */
  staleAfterMs?: Millis;
  onSelect?: (ref: R | null) => void;
  onHover?: (ref: R | null) => void;
}

export interface SceneOptions {
  motion: EffectiveMotion;
  maxFps: number;
  ambient: boolean;
  labels: boolean;
  staleAfterMs: Millis;
  now: () => Millis;
}

export interface SceneContext<O = object, R = EntityRef> {
  /**
   * Positioned container the runtime sizes, observes and names (aria-label
   * from describe()). The scene appends its own surface(s) in mount(), sets the
   * role that fits them (Fleet: role="group", because agents are focusable;
   * a non-interactive canvas: role="img"), and removes them in dispose().
   */
  readonly host: HTMLElement;
  readonly options: SceneOptions & O;
  readonly motion: MotionTokens;
  readonly size: { width: number; height: number };
  /** Ask the runtime for frames until frame() returns false. */
  requestFrames(): void;
  /** Report a selection or hover to the host callbacks. */
  select(ref: R | null): void;
  hover(ref: R | null): void;
}

export interface VizScene<O = object, S = FleetState, E = FleetEvent, R = EntityRef> {
  mount(ctx: SceneContext<O, R>): void;
  /**
   * New state. `cues` are the events applied since the last call, oldest
   * first; empty for setData (a jump: no motion, SPEC ง12).
   */
  update(state: S, cues: readonly E[], ctx: SceneContext<O, R>): void;
  /** Advance event motion to time `t` (ms, monotonic). Return true while anything is in flight. */
  frame(t: Millis, ctx: SceneContext<O, R>): boolean;
  resize(ctx: SceneContext<O, R>): void;
  /** Options or motion tokens changed (e.g. host theme switch). */
  restyle(ctx: SceneContext<O, R>): void;
  focus(ref: R | null, ctx: SceneContext<O, R>): void;
  /**
   * Plain-language summary: the host's accessible name (ADR 0003, SPEC ง14). `ctx` carries the options,
   * `now` and `staleAfterMs`, so a scene can apply the stale rule without capturing the mount context.
   */
  describe(state: S, ctx: SceneContext<O, R>): string;
  /**
   * The accessible name before the host has given any data (ADR 0006). It must state no count. When a
   * scene omits it, the runtime names the host from describe() of the empty state.
   */
  waiting?(ctx: SceneContext<O, R>): string;
  dispose(): void;
}

export type VizSceneFactory<O = object, S = FleetState, E = FleetEvent, R = EntityRef> = () => VizScene<O, S, E, R>;

/** The domain, injected into the runtime (ADR 0006). */
export interface VizModel<D = FleetData, S = FleetState, E = FleetEvent> {
  /** Input data to scene state. Used by setData. */
  normalize(data: D): S;
  /** One event into state. Pure. Used by push. */
  reduce(state: S, event: E): S;
  /** The state before any data has been given. */
  empty(): S;
  /**
   * Optional staleness hook (ADR 0002). Epoch-ms instants at which something in `state` turns stale
   * (last seen + staleAfterMs + 1). The runtime arms one timeout at the next instant after `now`.
   */
  staleDeadlines?(state: S, staleAfterMs: Millis): Iterable<Millis>;
}

/** Imperative handle returned by createViz and exposed by every wrapper. */
export interface VizHandle<O = object, D = FleetData, S = FleetState, E = FleetEvent, R = EntityRef> {
  /** Replace all state (no motion). */
  setData(data: D): void;
  /** Reduce events into state and play them as motion cues. */
  push(...events: E[]): void;
  setOptions(options: Partial<VizOptions<R> & O>): void;
  /** Re-read motion tokens from CSS (after a host theme switch). */
  refreshTheme(): void;
  focus(ref: R | null): void;
  readonly state: S;
  dispose(): void;
}
