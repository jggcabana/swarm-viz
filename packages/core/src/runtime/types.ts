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
 * Motion policy (SPEC §12.6).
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

export interface VizOptions {
  motion?: MotionMode;
  /** Upper bound for the event-motion loop. Default 30. */
  maxFps?: number;
  /** Optional decorative ground drift (SPEC §1). Never encodes state. Default false. */
  ambient?: boolean;
  /** Show machine labels and state lines. Default true. */
  labels?: boolean;
  /** Host clock in epoch ms. Default Date.now. Replay hosts pass the stream clock. */
  now?: () => Millis;
  /** Default 90000 (ADR 0005). */
  staleAfterMs?: Millis;
  onSelect?: (ref: EntityRef | null) => void;
  onHover?: (ref: EntityRef | null) => void;
}

export interface SceneOptions {
  motion: EffectiveMotion;
  maxFps: number;
  ambient: boolean;
  labels: boolean;
  staleAfterMs: Millis;
  now: () => Millis;
}

export interface SceneContext<O = object> {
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
  select(ref: EntityRef | null): void;
  hover(ref: EntityRef | null): void;
}

export interface VizScene<O = object> {
  mount(ctx: SceneContext<O>): void;
  /**
   * New state. `cues` are the events applied since the last call, oldest
   * first; empty for setData (a jump: no motion, SPEC §12).
   */
  update(state: FleetState, cues: readonly FleetEvent[], ctx: SceneContext<O>): void;
  /** Advance event motion to time `t` (ms, monotonic). Return true while anything is in flight. */
  frame(t: Millis, ctx: SceneContext<O>): boolean;
  resize(ctx: SceneContext<O>): void;
  /** Options or motion tokens changed (e.g. host theme switch). */
  restyle(ctx: SceneContext<O>): void;
  focus(ref: EntityRef | null, ctx: SceneContext<O>): void;
  /** Plain-language summary: the host's accessible name (ADR 0003, SPEC §14). */
  describe(state: FleetState): string;
  dispose(): void;
}

export type VizSceneFactory<O = object> = () => VizScene<O>;

/** Imperative handle returned by createViz and exposed by every wrapper. */
export interface VizHandle<O = object> {
  /** Replace all state (no motion). */
  setData(data: FleetData): void;
  /** Reduce events into state and play them as motion cues. */
  push(...events: FleetEvent[]): void;
  setOptions(options: Partial<VizOptions & O>): void;
  /** Re-read motion tokens from CSS (after a host theme switch). */
  refreshTheme(): void;
  focus(ref: EntityRef | null): void;
  readonly state: FleetState;
  dispose(): void;
}
