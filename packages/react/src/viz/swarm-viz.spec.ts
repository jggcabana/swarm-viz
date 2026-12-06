// @vitest-environment jsdom
import { StrictMode, act, createElement, createRef } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSvgSurface } from '@swarmviz/core';
import type { SvgSurface, VizHandle, VizModel, VizScene } from '@swarmviz/core';
import { SwarmViz } from './swarm-viz.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Beats {
  n: number;
}
type Opts = { title?: string };
const model: VizModel<number, Beats, 'beat'> = {
  normalize: (n) => ({ n }),
  reduce: (s) => ({ n: s.n + 1 }),
  empty: () => ({ n: 0 }),
};
const live = { mounted: 0, disposed: 0, selects: [] as (string | null)[] };
const scene = (): VizScene<Opts, Beats, 'beat', string> => {
  let surface: SvgSurface | undefined;
  return {
    mount: (ctx) => {
      live.mounted++;
      surface = createSvgSurface(ctx, { className: 'beats', role: 'img', fallback: { width: 10, height: 10 } });
      surface.svg.addEventListener('click', () => ctx.select('picked'));
    },
    update: () => undefined,
    frame: () => false,
    resize: () => undefined,
    restyle: () => undefined,
    focus: () => undefined,
    describe: (s) => `Beats: ${s.n}.`,
    waiting: () => 'Beats: waiting for data.',
    dispose: () => {
      live.disposed++;
      surface?.dispose();
    },
  };
};

let container: HTMLElement;
let root: Root;
const render = (node: ReactNode) => act(() => root.render(node));
const host = () => container.firstElementChild as HTMLElement;

beforeEach(() => {
  live.mounted = live.disposed = 0;
  live.selects = [];
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe('<SwarmViz>', () => {
  it('names the host "waiting for data" until data arrives, then at once on every change', () => {
    render(createElement(SwarmViz<Opts, number, Beats, 'beat', string>, { scene, model }));
    expect(host().getAttribute('aria-label')).toBe('Beats: waiting for data.');
    expect(host().querySelector('svg')).not.toBeNull();
    render(createElement(SwarmViz<Opts, number, Beats, 'beat', string>, { scene, model, data: 4 }));
    expect(host().getAttribute('aria-label')).toBe('Beats: 4.');
    render(createElement(SwarmViz<Opts, number, Beats, 'beat', string>, { scene, model, data: 5 }));
    expect(host().getAttribute('aria-label')).toBe('Beats: 5.');
  });

  it('exposes the handle and routes selection to the latest onSelect', () => {
    const ref = createRef<VizHandle<Opts, number, Beats, 'beat', string>>();
    const first = vi.fn();
    const second = vi.fn();
    render(createElement(SwarmViz<Opts, number, Beats, 'beat', string>, { scene, model, data: 1, ref, onSelect: first }));
    ref.current!.push('beat');
    expect(ref.current!.state).toEqual({ n: 2 });
    render(createElement(SwarmViz<Opts, number, Beats, 'beat', string>, { scene, model, data: 1, ref, onSelect: second }));
    act(() => host().querySelector('svg')!.dispatchEvent(new Event('click')));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('picked');
    expect(live.mounted).toBe(1);
  });

  it('dispose: unmount releases the scene and its surface; handle dispose is not repeated by unmount', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');
    const ref = createRef<VizHandle<Opts, number, Beats, 'beat', string>>();
    render(createElement(SwarmViz<Opts, number, Beats, 'beat', string>, { scene, model, data: 1, ref }));
    const el = host();
    ref.current!.push('beat');
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    act(() => ref.current!.dispose());
    expect(vi.getTimerCount()).toBe(0);
    expect(removed.mock.calls.filter((c) => c[0] === 'visibilitychange')).toHaveLength(
      added.mock.calls.filter((c) => c[0] === 'visibilitychange').length,
    );
    added.mockRestore();
    removed.mockRestore();
    expect(live.disposed).toBe(1);
    expect(el.querySelector('svg')).toBeNull();
    act(() => root.unmount());
    expect(live.disposed).toBe(1);
    expect(el.hasAttribute('aria-label')).toBe(false);
    root = createRoot(container);
    render(createElement(SwarmViz<Opts, number, Beats, 'beat', string>, { scene, model, data: 1 }));
    act(() => root.unmount());
    expect(live.disposed).toBe(2);
    root = createRoot(container);
  });

  it('StrictMode double mount disposes the first scene and leaves one surface', () => {
    render(createElement(StrictMode, null, createElement(SwarmViz<Opts, number, Beats, 'beat', string>, { scene, model, data: 1 })));
    expect(live.mounted).toBe(2);
    expect(live.disposed).toBe(1);
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });

  it('SSR: an empty sized host named from the scene (waiting text, or the data given)', async () => {
    const { renderToString } = await import('react-dom/server');
    vi.stubGlobal('window', undefined);
    try {
      const props = { scene, model } as const;
      const bare = renderToString(createElement(SwarmViz<Opts, number, Beats, 'beat', string>, props));
      expect(bare).toContain('aria-label="Beats: waiting for data."');
      expect(bare).toContain('role="img"');
      const withData = renderToString(createElement(SwarmViz<Opts, number, Beats, 'beat', string>, { ...props, data: 7, ssrRole: 'group' }));
      expect(withData).toContain('aria-label="Beats: 7."');
      expect(withData).toContain('role="group"');
      expect(withData).not.toContain('<svg');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
