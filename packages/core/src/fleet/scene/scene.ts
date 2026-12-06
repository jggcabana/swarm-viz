/**
 * Fleet SVG scene (SPEC §2, §3, §11, §12; ADR 0005). mount() creates one <svg> plus an HTML overlay in
 * the host. update() lays out and draws in painter's order; cues go through the injected planner and
 * the running set; frame() samples the running set. Agents and machines are focusable <g> with a
 * roving tabindex. The busy loop is CSS (styles.css), not JS.
 */
import { reduce } from '../../model/reduce.js';
import { staleMachineIds } from '../../model/selectors.js';
import type { EntityRef, FleetEvent, FleetState, Millis } from '../../model/types.js';
import type { SceneContext, VizScene, VizSceneFactory } from '../../runtime/types.js';
import { patch } from '../../svg/render.js';
import { createSvgSurface } from '../../svg/surface.js';
import type { SvgSurface } from '../../svg/surface.js';
import { DENSITY_MACHINES, layoutFleet } from '../layout.js';
import type { FleetLayout } from '../layout.js';
import type { MotionFrame, PlanMotion, RunningTimeline } from '../motion/types.js';
import type { FleetOptions } from '../types.js';
import { buildAnchors } from './anchors.js';
import { planCountXfade, plusAt } from '../motion/timelines/ack.js';
import { renderCard } from './card.js';
import { WAITING, agentLabel, describeFleet, machineAriaLabel } from './describe.js';
import { drawGround, drawLabels, drawRoads, drawTravellers, drawWorld } from './draw.js';
import type { DrawInput } from './draw.js';
import { planMotion as realPlanMotion } from '../motion/plan.js';
import { isIdle, sampleAll, startAll } from '../motion/running.js';

export interface FleetSceneDeps {
  /** The motion planner. Default: SVZ-006 `planMotion`; specs inject a stub. */
  planMotion: PlanMotion;
}

/** Used until the host reports a size (e.g. before the first ResizeObserver callback). */
const FALLBACK_SIZE = { width: 640, height: 400 };
const NS = 'http://www.w3.org/2000/svg';
const LAYERS = ['ground', 'roads', 'world', 'travellers', 'labels'] as const;

const keyOf = (r: EntityRef): string => `${r.kind}:${r.id}`;
function refOf(key: string | null): EntityRef | null {
  if (key === null) return null;
  const i = key.indexOf(':');
  const kind = key.slice(0, i);
  return kind === 'agent' || kind === 'machine' ? { kind, id: key.slice(i + 1) } : null;
}
const same = (a: EntityRef | null, b: EntityRef | null): boolean => (a === null || b === null ? a === b : keyOf(a) === keyOf(b));

export function createFleetScene(deps: Partial<FleetSceneDeps> = {}): VizSceneFactory<FleetOptions> {
  return () => new FleetScene({ planMotion: deps.planMotion ?? realPlanMotion });
}

class FleetScene implements VizScene<FleetOptions> {
  private ctx!: SceneContext<FleetOptions>;
  private svg!: SVGSVGElement;
  private overlay!: HTMLElement;
  private layers = {} as Record<(typeof LAYERS)[number], SVGGElement>;
  private state!: FleetState;
  private layout!: FleetLayout;
  private stale = new Set<string>();
  private running: readonly RunningTimeline[] = [];
  private motion: string | undefined;
  private lastT: Millis = 0;
  private sig = '';
  private hide = new Set<string>();
  private fade: Readonly<Record<string, number>> = {};
  private selected: EntityRef | null = null;
  private hovered: EntityRef | null = null;
  private current: string | null = null;
  private order: string[] = [];
  private surface: SvgSurface | undefined;
  private off: (() => void)[] = [];

  constructor(private readonly deps: FleetSceneDeps) {}

  mount(ctx: SceneContext<FleetOptions>): void {
    this.ctx = ctx;
    const host = ctx.host;
    this.surface = createSvgSurface(ctx, { className: 'svz-fleet', role: 'group', fallback: FALLBACK_SIZE });
    this.svg = this.surface.svg;
    for (const name of LAYERS) {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('data-layer', name);
      this.layers[name] = g;
      this.svg.appendChild(g);
    }
    this.overlay = document.createElement('div');
    this.overlay.className = 'svz-overlay';
    this.overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
    host.append(this.overlay);

    const on = <E extends Event>(type: string, fn: (e: E) => void): void => {
      this.svg.addEventListener(type, fn as EventListener);
      this.off.push(() => this.svg.removeEventListener(type, fn as EventListener));
    };
    const refAt = (e: Event): EntityRef | null =>
      refOf((e.target as Element | null)?.closest?.('[data-key]')?.getAttribute('data-key') ?? null);
    on('click', (e) => this.choose(refAt(e)));
    on('pointerover', (e) => this.setHover(refAt(e)));
    on('pointerleave', () => this.setHover(null));
    on('focusin', (e) => {
      const r = refAt(e);
      if (r) this.setCurrent(keyOf(r), false);
    });
    on<KeyboardEvent>('keydown', (e) => this.onKey(e));
  }

  update(state: FleetState, cues: readonly FleetEvent[], ctx: SceneContext<FleetOptions>): void {
    const prev = this.state;
    this.state = state;
    this.relayout();
    this.motion = ctx.options.motion;
    if (cues.length === 0 || prev === undefined) this.running = [];
    else if (ctx.options.motion !== 'off') {
      const base = buildAnchors(this.layout);
      // The "+N" badge's anchor: controller feet plus the layout offset, drawn or not (scene/anchors.ts is a different brief's file).
      const anchors = { ...base, pendingMore: (id: string) => { const f = base.controllerFeet(id); return f ? plusAt(f, base.agentScale) : null; } };
      let cur = prev;
      for (const cue of cues) {
        const next = reduce(cur, cue);
        // reduce returns the same state for a no-op (fenced, duplicate, unknown target): nothing to animate.
        if (next !== cur) {
          const planned = this.deps.planMotion(cue, cur, next, anchors, ctx.motion, ctx.options.motion);
          // Reduced motion: the "+N" count change is its own xfade (the reduced planner does not carry it).
          const plans = ctx.options.motion === 'reduced' ? [...planned, ...planCountXfade(cue, cur, next, anchors, ctx.motion)] : planned;
          this.running = startAll(this.running, plans, this.lastT);
        }
        cur = next;
      }
    }
    if (!isIdle(this.running)) ctx.requestFrames();
    this.applyHide(this.sampleAt(this.lastT).frame);
    this.renderAll();
  }

  frame(t: Millis): boolean {
    this.lastT = t;
    const { frame } = this.sampleAt(t);
    if (this.applyHide(frame)) this.renderWorld();
    patch(this.layers.travellers, drawTravellers(this.input(), frame.sprites));
    return !isIdle(this.running);
  }

  resize(): void {
    this.stopMotion();
    this.relayout();
    this.renderAll();
  }

  /** Options, theme or motion mode changed: re-layout the last state (stale labels follow staleAfterMs). */
  restyle(): void {
    if (this.ctx.options.motion !== this.motion) {
      this.motion = this.ctx.options.motion;
      this.stopMotion();
    }
    this.relayout();
    this.renderAll();
  }

  private stopMotion(): void {
    this.running = [];
    this.applyHide({ hide: [], fade: undefined });
  }

  private sampleAt(t: Millis): { frame: MotionFrame } {
    const s = sampleAll(this.running, t);
    this.running = s.running;
    return s;
  }

  focus(ref: EntityRef | null): void {
    this.choose(ref);
    if (!ref) return;
    this.setCurrent(keyOf(ref), true);
  }

  describe(state: FleetState, ctx: SceneContext<FleetOptions>): string {
    return describeFleet(state, ctx.options.now(), ctx.options.staleAfterMs);
  }

  waiting(): string {
    return WAITING;
  }

  dispose(): void {
    for (const f of this.off) f();
    this.off = [];
    this.running = [];
    this.overlay?.remove();
    this.surface?.dispose();
  }

  // ---------------------------------------------------------------- internals

  private relayout(): void {
    const o = this.ctx.options;
    const { width, height } = this.surface!.fit();
    this.stale = new Set(staleMachineIds(this.state, o.now(), o.staleAfterMs));
    this.layout = layoutFleet(this.state, { width, height, staleIds: this.stale, ...(o.hub !== undefined ? { hub: o.hub } : {}) });
    this.order = this.layout.order.flatMap((e) =>
      e.kind === 'machine' || e.kind === 'agent' ? [`${e.kind}:${e.id}`] : [],
    );
  }

  private input(): DrawInput {
    return {
      layout: this.layout,
      state: this.state,
      opts: this.ctx.options,
      selected: this.selected,
      hide: this.hide,
      fade: this.fade,
    };
  }

  /** Store the hidden and faded keys; true when they changed. */
  private applyHide(s: { hide: readonly string[]; fade?: Readonly<Record<string, number>> | undefined }): boolean {
    const sig = JSON.stringify([s.hide, s.fade ?? {}]);
    if (sig === this.sig) return false;
    this.sig = sig;
    this.hide = new Set(s.hide);
    this.fade = s.fade ?? {};
    return true;
  }

  private renderWorld(): void {
    patch(this.layers.world, drawWorld(this.input()));
    this.decorate();
  }

  private renderAll(): void {
    const d = this.input();
    patch(this.layers.ground, drawGround(this.layout));
    patch(this.layers.roads, drawRoads(this.layout));
    this.renderWorld();
    patch(this.layers.travellers, drawTravellers(d, []));
    patch(this.layers.labels, drawLabels(d, this.ctx.options.now()));
    this.renderCard();
  }

  /** Roving tabindex, roles and labels on every agent and machine group. */
  private decorate(): void {
    if (!this.current || !this.order.includes(this.current)) this.current = this.order[0] ?? null;
    for (const el of Array.from(this.layers.world.querySelectorAll('[data-key]'))) {
      const key = el.getAttribute('data-key') as string;
      const ref = refOf(key);
      if (!ref) continue;
      const label =
        ref.kind === 'agent'
          ? this.agentName(ref.id)
          : machineAriaLabel(this.state.machines.get(ref.id)!, this.stale.has(ref.id));
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', label);
      el.setAttribute('aria-pressed', String(this.selected !== null && keyOf(this.selected) === key));
      el.setAttribute('tabindex', key === this.current ? '0' : '-1');
      el.setAttribute('focusable', 'true');
    }
  }

  private agentName(id: string): string {
    const a = this.state.agents.get(id);
    return a ? agentLabel(a, this.state.machines.get(a.machineId), this.stale.has(a.machineId)) : id;
  }

  private el(key: string): SVGElement | null {
    for (const el of Array.from(this.layers.world.querySelectorAll('[data-key]'))) {
      if (el.getAttribute('data-key') === key) return el as SVGElement;
    }
    return null;
  }

  private setCurrent(key: string, focus: boolean): void {
    this.current = key;
    this.decorate();
    if (focus) this.el(key)?.focus();
  }

  private choose(ref: EntityRef | null): void {
    this.selected = ref;
    this.ctx.select(ref);
    this.renderWorld();
    this.renderCard();
  }

  private setHover(ref: EntityRef | null): void {
    if (same(ref, this.hovered)) return;
    this.hovered = ref;
    this.ctx.hover(ref);
    this.renderCard();
  }

  private onKey(e: KeyboardEvent): void {
    const i = this.current ? this.order.indexOf(this.current) : -1;
    const go = (n: number): void => {
      const k = this.order[Math.max(0, Math.min(this.order.length - 1, n))];
      if (k) this.setCurrent(k, true);
      e.preventDefault();
    };
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        return go(i + 1);
      case 'ArrowLeft':
      case 'ArrowUp':
        return go(i - 1);
      case 'Home':
        return go(0);
      case 'End':
        return go(this.order.length - 1);
      case 'Enter':
      case ' ':
        e.preventDefault();
        return this.choose(refOf(this.current));
      case 'Escape':
        return this.choose(null);
    }
  }

  private renderCard(): void {
    const dense = this.layout.machines.length >= DENSITY_MACHINES;
    const sel = this.selected?.kind === 'agent' ? this.selected : null;
    const hov = dense && this.hovered?.kind === 'agent' && !sel ? this.hovered : null;
    const ref = sel ?? hov;
    renderCard(this.overlay, ref ? { id: ref.id, compact: !sel } : null, {
      state: this.state,
      layout: this.layout,
      now: this.ctx.options.now(),
      stale: this.stale,
      opts: this.ctx.options,
    });
  }
}
