/**
 * createViz (ADR 0003 as amended by ADR 0005): the renderer-neutral runtime. It sizes and observes the
 * host, resolves motion policy, normalizes and reduces data, runs the event-motion frame loop (only
 * while a scene reports motion in flight), pauses when hidden, names the host from describe() and
 * disposes everything. The scene owns its own surface inside the host.
 */
import { parseMotionTokens } from '../fleet/motion/tokens.js';
import { normalize } from '../model/normalize.js';
import { reduce } from '../model/reduce.js';
import type { EntityRef, FleetData, FleetEvent, FleetState, Millis } from '../model/types.js';
import type {
  EffectiveMotion,
  MotionTokens,
  SceneContext,
  SceneOptions,
  VizHandle,
  VizOptions,
  VizSceneFactory,
} from './types.js';

/** Injectable seams (specs). */
export interface VizDeps {
  /** Read --svz-dur-* / --svz-ease-* from the host's computed style, with fallbacks. Never reads colour. */
  readMotionTokens(host: HTMLElement): MotionTokens;
}

const defaultDeps: VizDeps = {
  readMotionTokens(host) {
    const cs = getComputedStyle(host);
    return parseMotionTokens((name) => cs.getPropertyValue(name));
  },
};

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const NAME_INTERVAL = 1000;
/** Longest elapsed time one tick may add, so a resumed tab does not jump animations. */
const MAX_STEP = 100;

export function createViz<O extends object = object>(
  host: HTMLElement,
  sceneFactory: VizSceneFactory<O>,
  options: VizOptions & O,
  deps: VizDeps = defaultDeps,
): VizHandle<O> {
  let opts = { ...options } as VizOptions & O;
  const mql = typeof matchMedia === 'function' ? matchMedia(REDUCED_QUERY) : undefined;
  let prefersReduced = mql?.matches ?? false;
  let tokens = deps.readMotionTokens(host);
  let state: FleetState = normalize({ machines: [] });
  let disposed = false;

  const effective = (): EffectiveMotion => {
    const m = opts.motion ?? 'auto';
    return m === 'auto' ? (prefersReduced ? 'reduced' : 'full') : m;
  };
  const sceneOptions = (): SceneOptions & O => {
    const { motion: _m, onSelect: _s, onHover: _h, ...rest } = opts;
    return {
      ...rest,
      motion: effective(),
      maxFps: opts.maxFps ?? 30,
      ambient: opts.ambient ?? false,
      labels: opts.labels ?? true,
      staleAfterMs: opts.staleAfterMs ?? 90000,
      now: opts.now ?? Date.now,
    } as SceneOptions & O;
  };

  const rect = host.getBoundingClientRect();
  const size = { width: rect.width, height: rect.height };
  let ctxOptions = sceneOptions();
  const ctx: SceneContext<O> = {
    host,
    get options() {
      return ctxOptions;
    },
    get motion() {
      return tokens;
    },
    size,
    requestFrames: () => requestFrames(),
    select: (ref: EntityRef | null) => opts.onSelect?.(ref),
    hover: (ref: EntityRef | null) => opts.onHover?.(ref),
  };
  const syncOptions = (): void => {
    ctxOptions = sceneOptions();
    host.setAttribute('data-motion', ctxOptions.motion);
  };
  syncOptions();

  // ---- frame loop
  let wanted = false;
  let raf = 0;
  let lastTs: number | undefined;
  let clock: Millis = 0;
  let intersecting = true;
  let hidden = typeof document !== 'undefined' && document.hidden;

  const paused = (): boolean => !intersecting || hidden;
  function schedule(): void {
    if (disposed || !wanted || raf !== 0 || paused()) return;
    raf = requestAnimationFrame(tick);
  }
  function requestFrames(): void {
    wanted = true;
    schedule();
  }
  function tick(ts: number): void {
    raf = 0;
    if (disposed || !wanted || paused()) return;
    const minGap = 1000 / Math.max(1, ctxOptions.maxFps);
    if (lastTs !== undefined && ts - lastTs < minGap - 1) {
      schedule();
      return;
    }
    clock += lastTs === undefined ? 0 : Math.min(MAX_STEP, ts - lastTs);
    lastTs = ts;
    wanted = scene.frame(clock, ctx);
    if (!wanted) lastTs = undefined; // a restart must not add the idle gap
    schedule();
  }
  const resetClockGap = (): void => {
    lastTs = undefined;
  };

  // ---- accessible name, at most once a second, no live region
  let nameAt = -Infinity;
  let nameTimer: ReturnType<typeof setTimeout> | undefined;
  function writeName(): void {
    nameTimer = undefined;
    nameAt = Date.now();
    host.setAttribute('aria-label', scene.describe(state));
  }
  function updateName(): void {
    if (nameTimer !== undefined) return;
    const wait = NAME_INTERVAL - (Date.now() - nameAt);
    if (wait <= 0) writeName();
    else nameTimer = setTimeout(writeName, wait);
  }

  // ---- observers
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : undefined;
  function onResize(entries: readonly ResizeObserverEntry[]): void {
    const r = entries[entries.length - 1]?.contentRect;
    if (!r || disposed) return;
    size.width = r.width;
    size.height = r.height;
    scene.resize(ctx);
  }
  const io =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => {
          const e = entries[entries.length - 1];
          if (!e) return;
          intersecting = e.isIntersecting;
          resetClockGap();
          schedule();
        })
      : undefined;
  const onVisibility = (): void => {
    hidden = document.hidden;
    resetClockGap();
    schedule();
  };
  const onMotionChange = (e: MediaQueryListEvent): void => {
    prefersReduced = e.matches;
    syncOptions();
    scene.restyle(ctx);
  };
  ro?.observe(host);
  io?.observe(host);
  document.addEventListener('visibilitychange', onVisibility);
  mql?.addEventListener('change', onMotionChange);

  const scene = sceneFactory();
  scene.mount(ctx);
  scene.update(state, [], ctx);
  writeName();

  return {
    setData(data: FleetData): void {
      if (disposed) return;
      state = normalize(data);
      scene.update(state, [], ctx);
      updateName();
    },
    push(...events: FleetEvent[]): void {
      if (disposed || events.length === 0) return;
      for (const e of events) state = reduce(state, e);
      scene.update(state, events, ctx);
      updateName();
    },
    setOptions(next: Partial<VizOptions & O>): void {
      if (disposed) return;
      opts = { ...opts, ...next } as VizOptions & O;
      syncOptions();
      scene.restyle(ctx); // the scene re-renders its last state; running motion is not cancelled
      updateName();
    },
    refreshTheme(): void {
      if (disposed) return;
      tokens = deps.readMotionTokens(host);
      scene.restyle(ctx);
    },
    focus(ref: EntityRef | null): void {
      if (!disposed) scene.focus(ref, ctx);
    },
    get state(): FleetState {
      return state;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
      if (nameTimer !== undefined) clearTimeout(nameTimer);
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      mql?.removeEventListener('change', onMotionChange);
      scene.dispose();
      host.removeAttribute('aria-label');
      host.removeAttribute('data-motion');
    },
  };
}
