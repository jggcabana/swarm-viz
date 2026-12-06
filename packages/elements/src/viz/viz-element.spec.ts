// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSvgSurface } from '@swarmviz/core';
import type { SceneContext, SvgSurface, VizModel, VizScene } from '@swarmviz/core';
import { defineVizElement } from './viz-element.js';

/** A tiny non-Fleet domain: a number of beats. */
interface Beats {
  n: number;
}
type Opts = { title?: string };
const model: VizModel<number, Beats, 'beat'> = {
  normalize: (n) => ({ n }),
  reduce: (s) => ({ n: s.n + 1 }),
  empty: () => ({ n: 0 }),
  staleDeadlines: (s, staleAfterMs) => [Date.now() + staleAfterMs + s.n],
};

const live = { mounted: 0, disposed: 0, focused: [] as (string | null)[] };
const factory = (): VizScene<Opts, Beats, 'beat', string> => {
  let surface: SvgSurface | undefined;
  return {
    mount(ctx: SceneContext<Opts, string>) {
      live.mounted++;
      surface = createSvgSurface(ctx, { className: 'beats', role: 'img', fallback: { width: 10, height: 10 } });
    },
    update: () => undefined,
    frame: () => false,
    resize: () => undefined,
    restyle: () => undefined,
    focus: (ref) => void live.focused.push(ref),
    describe: (s) => `Beats: ${s.n}.`,
    waiting: () => 'Beats: waiting for data.',
    dispose() {
      live.disposed++;
      surface?.dispose();
    },
  };
};

const TAG = 'svz-test-beats';
const Beats = defineVizElement(TAG, factory, model, { attributes: ['title'], isRef: (v): v is string => typeof v === 'object' && v !== null && 'id' in v });
type BeatsEl = InstanceType<typeof Beats>;

afterEach(() => {
  document.body.innerHTML = '';
  live.mounted = live.disposed = 0;
  live.focused = [];
  vi.useRealTimers();
});

const make = (): BeatsEl => document.createElement(TAG) as BeatsEl;

describe('defineVizElement', () => {
  it('defines the tag once and returns the registered class', () => {
    expect(customElements.get(TAG)).toBe(Beats);
    expect(defineVizElement(TAG, factory, model)).toBe(Beats);
  });

  it('names the host "waiting for data" on connect, then from the data as soon as it is set', () => {
    const el = make();
    document.body.append(el);
    expect(el.getAttribute('aria-label')).toBe('Beats: waiting for data.');
    expect(el.classList.contains('svz')).toBe(true);
    el.data = 3;
    expect(el.getAttribute('aria-label')).toBe('Beats: 3.');
    expect(el.state).toEqual({ n: 3 });
  });

  it('applies events pushed before connect and reflects pushes into state', () => {
    const el = make();
    el.push('beat', 'beat');
    document.body.append(el);
    expect(el.state).toEqual({ n: 2 });
    el.push('beat');
    expect(el.state).toEqual({ n: 3 });
  });

  it('routes focus(ref) to the scene and focus(options) to the element', () => {
    const el = make();
    document.body.append(el);
    el.focus({ id: 'x' } as never);
    el.focus(null);
    expect(live.focused).toEqual([{ id: 'x' }, null]);
    const native = vi.spyOn(HTMLElement.prototype, 'focus');
    el.focus({ preventScroll: true });
    expect(native).toHaveBeenCalledOnce();
    expect(live.focused).toHaveLength(2);
  });

  it('dispose: disconnect releases the scene, its svg, the name, the scope class and every timer', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const el = make();
    document.body.append(el);
    el.data = 1;
    el.push('beat');
    expect(el.querySelector('svg')).not.toBeNull();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    el.remove();
    expect(live.disposed).toBe(1);
    expect(el.querySelector('svg')).toBeNull();
    expect(el.hasAttribute('aria-label')).toBe(false);
    expect(el.hasAttribute('role')).toBe(false);
    expect(el.classList.contains('svz')).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    document.body.append(el); // reconnect builds a fresh scene
    expect(live.mounted).toBe(2);
    el.remove();
    expect(live.disposed).toBe(2);
  });
});
