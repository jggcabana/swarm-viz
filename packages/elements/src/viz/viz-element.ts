/**
 * `defineVizElement` (ADR 0006): a Custom Element around any scene and model. `<svz-fleet>` is built on it.
 * No shadow DOM, so the host page's tokens.css and styles.css apply (SPEC §13). The element adds the `svz`
 * theme scope class to itself while connected. Rendering belongs to core; this adds none.
 */
import { createViz } from '@swarmviz/core';
import type { MotionMode, VizHandle, VizModel, VizOptions, VizSceneFactory } from '@swarmviz/core';
import { ElementBase } from '../declarative/elements.js';

const MOTIONS: readonly string[] = ['auto', 'full', 'reduced', 'off'] satisfies MotionMode[];

/** Attributes every viz element reflects into options. */
export const COMMON_OPTION_ATTRIBUTES = ['motion', 'max-fps', 'labels', 'stale-after-ms'] as const;

const positive = (v: string | null): number | undefined => {
  if (v === null || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** The options carried by the common attributes. Absent or invalid attributes contribute nothing. */
export function commonOptionsFromAttributes(el: Element): VizOptions {
  const out: VizOptions = {};
  const motion = el.getAttribute('motion');
  if (motion !== null && MOTIONS.includes(motion)) out.motion = motion as MotionMode;
  const maxFps = positive(el.getAttribute('max-fps'));
  if (maxFps !== undefined) out.maxFps = maxFps;
  const labels = el.getAttribute('labels');
  if (labels !== null) out.labels = !['false', '0', 'off', 'no'].includes(labels.trim().toLowerCase());
  const stale = positive(el.getAttribute('stale-after-ms'));
  if (stale !== undefined) out.staleAfterMs = stale;
  return out;
}

export interface VizElementConfig<O extends object, D, R> {
  /** Attributes beyond the common ones that are reflected into options. */
  attributes?: readonly string[];
  /** Options carried by the element's attributes (common ones are read for you). */
  optionsFromAttributes?(el: Element): Partial<VizOptions<R> & O>;
  /**
   * Data carried by the element's own content (declarative children), used while `data` is unset.
   * `initial` is true on connect: return undefined then to leave the host in its 'waiting for data' name.
   */
  readData?(el: Element, initial: boolean): D | undefined;
  /** Which DOM mutations can change what `readData` returns. Omit when there is no declarative content. */
  content?: {
    attributeFilter: readonly string[];
    changes(el: Element, record: MutationRecord): boolean;
  };
  /** Tells an entity ref from `FocusOptions` in `focus(arg)`. */
  isRef?(value: unknown): value is R;
}

/** The instance side of a viz element. */
export interface VizElement<O extends object, D, S, E, R> extends HTMLElement {
  /** Explicit data. When unset the declarative content (if any) is used. */
  data: D | null | undefined;
  /** Options. Attributes that are present override the same keys here. */
  options: (VizOptions<R> & O) | null | undefined;
  readonly state: S;
  push(...events: E[]): void;
  focus(ref?: R | FocusOptions | null): void;
  refreshTheme(): void;
}

export interface VizElementClass<O extends object, D, S, E, R> {
  new (): VizElement<O, D, S, E, R>;
  readonly observedAttributes: readonly string[];
  prototype: VizElement<O, D, S, E, R>;
}

/** The class `defineVizElement` registers. Exported so a named element can extend it. */
export function createVizElementClass<O extends object, D, S, E, R>(
  factory: VizSceneFactory<O, S, E, R>,
  model: VizModel<D, S, E>,
  config: VizElementConfig<O, D, R> = {},
): VizElementClass<O, D, S, E, R> {
  type Opts = VizOptions<R> & O;
  const defaultIsRef = (v: unknown): v is R =>
    typeof v === 'object' && v !== null && Object.keys(v).length > 0 && !('preventScroll' in v) && !('focusVisible' in v);
  const isRef = config.isRef ?? defaultIsRef;
  const attributes = [...COMMON_OPTION_ATTRIBUTES, ...(config.attributes ?? [])];

  class VizElementImpl extends ElementBase {
    static readonly observedAttributes: readonly string[] = attributes;

    #data: D | undefined;
    #options: Opts = {} as Opts;
    #viz: VizHandle<O, D, E, R, S> | undefined;
    #observer: MutationObserver | undefined;
    #refreshQueued = false;
    #addedScope = false;
    #applied: Opts = {} as Opts;
    #pending: E[] = [];

    get data(): D | undefined {
      return this.#data;
    }
    set data(value: D | null | undefined) {
      this.#data = value ?? undefined;
      this.#syncData(false);
    }

    get options(): Opts {
      return this.#options;
    }
    set options(value: Opts | null | undefined) {
      this.#options = value ?? ({} as Opts);
      this.#syncOptions();
    }

    get state(): S {
      if (this.#viz) return this.#viz.state;
      const d = this.#data ?? config.readData?.(this, false);
      return d === undefined ? model.empty() : model.normalize(d);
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
      this.#viz = createViz<O, D, S, E, R>(this, factory, this.#applied, { model });
      this.#syncData(true);
      if (this.#pending.length > 0) {
        const events = this.#pending;
        this.#pending = [];
        this.#viz.push(...events);
      }

      if (config.content) {
        const content = config.content;
        this.#observer = new MutationObserver((records) => {
          if (this.#data === undefined && records.some((r) => content.changes(this, r))) this.#queueRefresh();
        });
        this.#observer.observe(this, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: [...content.attributeFilter],
        });
      }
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
    push(...events: E[]): void {
      if (this.#viz) this.#viz.push(...events);
      else this.#pending.push(...events);
    }

    override focus(ref?: R | FocusOptions | null): void {
      // HTMLElement.focus() takes FocusOptions; an entity ref (or null to clear) targets the scene.
      if (ref === null) this.#viz?.focus(null);
      else if (isRef(ref)) this.#viz?.focus(ref);
      else super.focus((ref ?? undefined) as FocusOptions | undefined);
    }

    refreshTheme(): void {
      this.#viz?.refreshTheme();
    }

    #effectiveOptions(): Opts {
      return {
        ...this.#options,
        ...commonOptionsFromAttributes(this),
        ...config.optionsFromAttributes?.(this),
        onSelect: (ref: R | null) => {
          this.dispatchEvent(new CustomEvent('svz-select', { detail: ref, bubbles: true, composed: true }));
          this.#options.onSelect?.(ref);
        },
        onHover: (ref: R | null) => {
          this.dispatchEvent(new CustomEvent('svz-hover', { detail: ref, bubbles: true, composed: true }));
          this.#options.onHover?.(ref);
        },
      } as Opts;
    }

    #syncOptions(): void {
      if (!this.#viz) return;
      const next = this.#effectiveOptions();
      const patch: Record<string, unknown> = { ...(next as object) };
      // A key that was applied and is now gone reverts to its default.
      for (const key of Object.keys(this.#applied)) if (!(key in next)) patch[key] = undefined;
      this.#applied = next;
      this.#viz.setOptions(patch as Partial<Opts>);
    }

    #syncData(initial: boolean): void {
      if (!this.#viz) return;
      const d = this.#data ?? config.readData?.(this, initial);
      if (d !== undefined) this.#viz.setData(d);
    }

    #queueRefresh(): void {
      if (this.#refreshQueued) return;
      this.#refreshQueued = true;
      queueMicrotask(() => {
        if (!this.#refreshQueued) return;
        this.#refreshQueued = false;
        if (this.#data === undefined) this.#syncData(false);
      });
    }
  }
  return VizElementImpl as unknown as VizElementClass<O, D, S, E, R>;
}

/**
 * Define `<tag>` for a scene and its model. Idempotent: an already-defined tag is left alone. Returns the
 * class that is registered for the tag (the existing one when the tag was already defined).
 */
export function defineVizElement<O extends object, D, S, E, R>(
  tag: string,
  factory: VizSceneFactory<O, S, E, R>,
  model: VizModel<D, S, E>,
  config?: VizElementConfig<O, D, R>,
  registry: CustomElementRegistry = customElements,
): VizElementClass<O, D, S, E, R> {
  const existing = registry.get(tag) as unknown as VizElementClass<O, D, S, E, R> | undefined;
  if (existing) return existing;
  const cls = createVizElementClass(factory, model, config);
  registry.define(tag, cls as unknown as CustomElementConstructor);
  return cls;
}
