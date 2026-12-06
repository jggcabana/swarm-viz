/**
 * The renderer- and domain-neutral runtime (ADR 0003 as amended by ADR 0005 and ADR 0006). It sizes and observes the
 * host, resolves motion policy, normalizes and reduces data, runs the event-motion frame loop (only
 * while a scene reports motion in flight), pauses when hidden, names the host from describe() and
 * disposes everything. The scene owns its own surface inside the host.
 */
import type { Millis } from '../model/types.js';
import type {
  EffectiveMotion,
  MotionTokens,
  SceneContext,
  SceneOptions,
  VizHandle,
  VizModel,
  VizOptions,
  VizSceneFactory,
} from './types.js';

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const NAME_INTERVAL = 1000;
/** setTimeout stores its delay in 32 bits; a longer wait re-arms from the timer. */
const MAX_TIMEOUT = 2 ** 31 - 1;
/** Longest elapsed time one tick may add, so a resumed tab does not jump animations. */
const MAX_STEP = 100;

/** The generic runtime: no domain knowledge. `createViz` (create-viz.ts) supplies the Fleet default. */
export function createVizEngine<O extends object, D, S, E, R>(
  host: HTMLElement,
  sceneFactory: VizSceneFactory<O, S, E, R>,
  options: VizOptions<R> & O,
  model: VizModel<D, S, E>,
  readMotionTokens: (host: HTMLElement) => MotionTokens,
): VizHandle<O, D, E, R, S> {
  let opts = { ...options } as VizOptions<R> & O;
  const mql = typeof matchMedia === 'function' ? matchMedia(REDUCED_QUERY) : undefined;
  let prefersReduced = mql?.matches ?? false;
  let tokens = readMotionTokens(host);
  let state: S = model.empty();
  /** False until setData or push: the name then comes from the scene's waiting text (ADR 0006). */
  let hasData = false;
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
  const ctx: SceneContext<O, R> = {
    host,
    get options() {
      return ctxOptions;
    },
    get motion() {
      return tokens;
    },
    size,
    requestFrames: () => requestFrames(),
    select: (ref: R | null) => opts.onSelect?.(ref),
    hover: (ref: R | null) => opts.onHover?.(ref),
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
    if (nameTimer !== undefined) clearTimeout(nameTimer);
    nameTimer = undefined;
    nameAt = Date.now();
    const text = !hasData && scene.waiting ? scene.waiting(ctx) : scene.describe(state, ctx);
    host.setAttribute('aria-label', text);
  }
  function updateName(): void {
    if (nameTimer !== undefined) return;
    const wait = NAME_INTERVAL - (Date.now() - nameAt);
    if (wait <= 0) writeName();
    else nameTimer = setTimeout(writeName, wait);
  }

  // ---- staleness is computed at render time (ADR 0002): one timeout at the next deadline, never a poll
  let staleTimer: ReturnType<typeof setTimeout> | undefined;
  function armStale(): void {
    if (staleTimer !== undefined) clearTimeout(staleTimer);
    staleTimer = undefined;
    if (disposed) return;
    const now = ctxOptions.now();
    let next = Infinity;
    for (const deadline of model.staleDeadlines?.(state, ctxOptions.staleAfterMs) ?? []) {
      if (deadline > now && deadline < next) next = deadline;
    }
    if (next === Infinity) return;
    staleTimer = setTimeout(onStaleDeadline, Math.min(MAX_TIMEOUT, next - now));
  }
  function onStaleDeadline(): void {
    staleTimer = undefined;
    if (disposed) return;
    scene.restyle(ctx);
    updateName();
    armStale();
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
    setData(data: D): void {
      if (disposed) return;
      state = model.normalize(data);
      hasData = true;
      scene.update(state, [], ctx);
      writeName(); // synchronous: a jump to new data is never described by the old state
      armStale();
    },
    push(...events: E[]): void {
      if (disposed || events.length === 0) return;
      for (const e of events) state = model.reduce(state, e);
      scene.update(state, events, ctx);
      hasData = true;
      updateName();
      armStale();
    },
    setOptions(next: Partial<VizOptions<R> & O>): void {
      if (disposed) return;
      opts = { ...opts, ...next } as VizOptions<R> & O;
      syncOptions();
      scene.restyle(ctx); // re-renders the last state; running motion stops only if the effective motion mode changed
      updateName();
      armStale();
    },
    refreshTheme(): void {
      if (disposed) return;
      tokens = readMotionTokens(host);
      scene.restyle(ctx);
    },
    focus(ref: R | null): void {
      if (!disposed) scene.focus(ref, ctx);
    },
    get state(): S {
      return state;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
      if (nameTimer !== undefined) clearTimeout(nameTimer);
      if (staleTimer !== undefined) clearTimeout(staleTimer);
      staleTimer = undefined;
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
