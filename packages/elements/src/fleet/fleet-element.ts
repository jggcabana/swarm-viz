/**
 * `<svz-fleet>`: autonomous Custom Element around the Fleet scene (ADR 0001).
 * No shadow DOM, so the host page's tokens.css and styles.css apply (SPEC §13). The element adds the
 * `svz` theme scope class to itself while connected. Rendering belongs to core; this adds none.
 */
import { createFleetScene, createViz, normalize } from '@swarmviz/core';
import type {
  EntityRef,
  FleetData,
  FleetEvent,
  FleetOptions,
  FleetState,
  MarkSet,
  MotionMode,
  VizHandle,
  VizOptions,
} from '@swarmviz/core';
import { ElementBase } from '../declarative/elements.js';
import { MACHINE_ATTRIBUTES, AGENT_ATTRIBUTES, isDeclarativeMutation, readFleetData } from '../declarative/read.js';

export type SvzFleetOptions = VizOptions & FleetOptions;

const MOTIONS: readonly string[] = ['auto', 'full', 'reduced', 'off'] satisfies MotionMode[];
const MARKS: readonly string[] = ['logo', 'ascii', 'monogram'] satisfies MarkSet[];

/** Attributes reflected into options. */
const OPTION_ATTRIBUTES = ['motion', 'max-fps', 'labels', 'stale-after-ms', 'marks'] as const;

const positive = (v: string | null): number | undefined => {
  if (v === null || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** Options carried by attributes. Absent or invalid attributes contribute nothing. */
export function optionsFromAttributes(el: Element): SvzFleetOptions {
  const out: SvzFleetOptions = {};
  const motion = el.getAttribute('motion');
  if (motion !== null && MOTIONS.includes(motion)) out.motion = motion as MotionMode;
  const maxFps = positive(el.getAttribute('max-fps'));
  if (maxFps !== undefined) out.maxFps = maxFps;
  const labels = el.getAttribute('labels');
  if (labels !== null) out.labels = !['false', '0', 'off', 'no'].includes(labels.trim().toLowerCase());
  const stale = positive(el.getAttribute('stale-after-ms'));
  if (stale !== undefined) out.staleAfterMs = stale;
  const marks = el.getAttribute('marks');
  if (marks !== null && MARKS.includes(marks)) out.marks = marks as MarkSet;
  return out;
}

export class SvzFleetElement extends ElementBase {
  static readonly observedAttributes: readonly string[] = OPTION_ATTRIBUTES;

  #data: FleetData | undefined;
  #options: SvzFleetOptions = {};
  #viz: VizHandle<FleetOptions> | undefined;
  #observer: MutationObserver | undefined;
  #refreshQueued = false;
  #addedScope = false;
  #applied: SvzFleetOptions = {};
  #pending: FleetEvent[] = [];

  /** Explicit data. When unset (or set to null) the declarative children are used. */
  get data(): FleetData | undefined {
    return this.#data;
  }
  set data(value: FleetData | null | undefined) {
    this.#data = value ?? undefined;
    this.#syncData();
  }

  /** Options. Attributes that are present override the same keys here. */
  get options(): SvzFleetOptions {
    return this.#options;
  }
  set options(value: SvzFleetOptions | null | undefined) {
    this.#options = value ?? {};
    this.#syncOptions();
  }

  get state(): FleetState {
    return this.#viz?.state ?? normalize(this.#data ?? readFleetData(this));
  }

  connectedCallback(): void {
    if (this.#viz) return;
    if (!this.classList.contains('svz')) {
      this.classList.add('svz');
      this.#addedScope = true;
    }
    if (this.style.display === '') this.style.display = 'block';
    if (this.style.position === '') this.style.position = 'relative';

    this.#applied = this.#effectiveOptions();
    this.#viz = createViz<FleetOptions>(this, createFleetScene(),this.#applied);
    this.#viz.setData(this.#data ?? readFleetData(this));
    if (this.#pending.length > 0) {
      const events = this.#pending;
      this.#pending = [];
      this.#viz.push(...events);
    }

    this.#observer = new MutationObserver((records) => {
      if (this.#data === undefined && records.some((r) => isDeclarativeMutation(this, r))) this.#queueRefresh();
    });
    this.#observer.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [...new Set<string>([...MACHINE_ATTRIBUTES, ...AGENT_ATTRIBUTES])],
    });
  }

  disconnectedCallback(): void {
    this.#observer?.disconnect();
    this.#observer = undefined;
    this.#refreshQueued = false;
    this.#viz?.dispose();
    this.#viz = undefined;
    if (this.#addedScope) this.classList.remove('svz');
    this.#addedScope = false;
  }

  attributeChangedCallback(): void {
    this.#syncOptions();
  }

  /** Reduce events into state and play them as motion. Events pushed while disconnected are applied on connect. */
  push(...events: FleetEvent[]): void {
    if (this.#viz) this.#viz.push(...events);
    else this.#pending.push(...events);
  }

  override focus(ref?: EntityRef | FocusOptions | null): void {
    // HTMLElement.focus() takes FocusOptions; an entity ref (or null to clear) targets the scene.
    if (ref === null) this.#viz?.focus(null);
    else if (ref && 'kind' in ref) this.#viz?.focus(ref);
    else super.focus(ref ?? undefined);
  }

  refreshTheme(): void {
    this.#viz?.refreshTheme();
  }

  #effectiveOptions(): SvzFleetOptions {
    return {
      ...this.#options,
      ...optionsFromAttributes(this),
      onSelect: (ref) => {
        this.dispatchEvent(new CustomEvent('svz-select', { detail: ref, bubbles: true, composed: true }));
        this.#options.onSelect?.(ref);
      },
      onHover: (ref) => {
        this.dispatchEvent(new CustomEvent('svz-hover', { detail: ref, bubbles: true, composed: true }));
        this.#options.onHover?.(ref);
      },
    };
  }

  #syncOptions(): void {
    if (!this.#viz) return;
    const next = this.#effectiveOptions();
    const patch: Record<string, unknown> = { ...next };
    // A key that was applied and is now gone reverts to its default.
    for (const key of Object.keys(this.#applied)) if (!(key in next)) patch[key] = undefined;
    this.#applied = next;
    this.#viz.setOptions(patch as Partial<SvzFleetOptions>);
  }

  #syncData(): void {
    this.#viz?.setData(this.#data ?? readFleetData(this));
  }

  #queueRefresh(): void {
    if (this.#refreshQueued) return;
    this.#refreshQueued = true;
    queueMicrotask(() => {
      if (!this.#refreshQueued) return;
      this.#refreshQueued = false;
      if (this.#data === undefined) this.#syncData();
    });
  }
}
