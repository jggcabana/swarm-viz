import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createViz } from './create-viz.js';
import { createFleetScene } from '../fleet/scene/scene.js';
import type { MotionTokens, SceneContext, VizModel, VizScene } from './types.js';

const TOKENS = { busy: 2400 } as unknown as MotionTokens;
const deps = { readMotionTokens: () => TOKENS };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(Date.parse('2026-12-06T10:00:00Z'));
});
afterEach(() => vi.useRealTimers());

/** A counter domain: nothing to do with Fleet. */
interface Count {
  n: number;
}
const counter: VizModel<number, Count, 'inc' | 'dec'> = {
  normalize: (n) => ({ n }),
  reduce: (s, e) => ({ n: s.n + (e === 'inc' ? 1 : -1) }),
  empty: () => ({ n: 0 }),
  *staleDeadlines(s, staleAfterMs) {
    yield Date.now() + staleAfterMs + s.n;
  },
};

function counterScene(log: string[] = []) {
  let ctx!: SceneContext<{ tag?: string }, string>;
  const scene: VizScene<{ tag?: string }, Count, 'inc' | 'dec', string> = {
    mount: (c) => {
      ctx = c;
      log.push('mount');
    },
    update: (s, cues) => void log.push(`update ${s.n} ${cues.join('')}`),
    frame: () => false,
    resize: () => undefined,
    restyle: () => void log.push('restyle'),
    focus: (r) => void log.push(`focus ${r}`),
    describe: (s, c) => `Counter ${s.n} stale after ${c.options.staleAfterMs}`,
    waiting: () => 'Counter: waiting for data.',
    dispose: () => void log.push('dispose'),
  };
  return { scene, ctx: () => ctx };
}

describe('createViz with an injected model (ADR 0006)', () => {
  it('runs a non-Fleet domain: normalize, reduce, ref type and options pass through', () => {
    const log: string[] = [];
    const { scene, ctx } = counterScene(log);
    const host = document.createElement('div');
    const onSelect = vi.fn();
    const viz = createViz(host, () => scene, { onSelect, tag: 'x' }, { ...deps, model: counter });
    expect(viz.state).toEqual({ n: 0 });
    viz.setData(5);
    viz.push('inc', 'inc');
    expect(viz.state).toEqual({ n: 7 });
    expect(log).toContain('update 7 incinc');
    viz.focus('ref-1');
    expect(log).toContain('focus ref-1');
    ctx().select('ref-2');
    expect(onSelect).toHaveBeenCalledWith('ref-2');
    expect(ctx().options.tag).toBe('x');
    viz.dispose();
    expect(log.at(-1)).toBe('dispose');
  });

  it('arms the stale timer from the model, not from Fleet state', () => {
    const { scene } = counterScene();
    const viz = createViz(document.createElement('div'), () => scene, { staleAfterMs: 1000 }, { ...deps, model: counter });
    viz.setData(0);
    expect(vi.getTimerCount()).toBe(1);
    viz.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('honest accessible name (SPEC §14, ADR 0006)', () => {
  it('before any data the host carries the scene waiting text, synchronously on mount', () => {
    const { scene } = counterScene();
    const host = document.createElement('div');
    const viz = createViz(host, () => scene, {}, { ...deps, model: counter });
    expect(host.getAttribute('aria-label')).toBe('Counter: waiting for data.');
    viz.dispose();
  });

  it('Fleet never reads "no machines" before it is given a fleet', () => {
    const host = document.createElement('div');
    const viz = createViz(host, createFleetScene(), {}, deps);
    expect(host.getAttribute('aria-label')).toBe('Fleet: waiting for data.');
    expect(host.getAttribute('aria-label')).not.toMatch(/no machines|\b0 /);
    viz.setData({ machines: [] });
    expect(host.getAttribute('aria-label')).toBe('Fleet: no machines.');
    viz.dispose();
  });

  it('every setData names the host at once, even inside the push throttle window', () => {
    const { scene } = counterScene();
    const host = document.createElement('div');
    const viz = createViz(host, () => scene, {}, { ...deps, model: counter });
    viz.setData(1);
    expect(host.getAttribute('aria-label')).toBe('Counter 1 stale after 90000');
    viz.setData(2);
    expect(host.getAttribute('aria-label')).toBe('Counter 2 stale after 90000');
    viz.dispose();
  });

  it('push bursts are throttled to one write a second; the last one wins', () => {
    const { scene } = counterScene();
    const host = document.createElement('div');
    const viz = createViz(host, () => scene, {}, { ...deps, model: counter });
    viz.setData(0);
    viz.push('inc');
    viz.push('inc');
    viz.push('inc');
    expect(host.getAttribute('aria-label')).toBe('Counter 0 stale after 90000');
    vi.advanceTimersByTime(999);
    expect(host.getAttribute('aria-label')).toBe('Counter 0 stale after 90000');
    vi.advanceTimersByTime(1);
    expect(host.getAttribute('aria-label')).toBe('Counter 3 stale after 90000');
    viz.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a setData after a push cancels the pending timed write', () => {
    const { scene } = counterScene();
    const host = document.createElement('div');
    const viz = createViz(host, () => scene, {}, { ...deps, model: counter });
    viz.setData(0);
    viz.push('inc');
    viz.setData(9);
    expect(host.getAttribute('aria-label')).toBe('Counter 9 stale after 90000');
    vi.advanceTimersByTime(2000);
    expect(host.getAttribute('aria-label')).toBe('Counter 9 stale after 90000');
    viz.dispose();
  });
});
