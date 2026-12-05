import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FleetEvent, FleetState } from '../model/types.js';
import { createViz } from './create-viz.js';
import type { MotionTokens, SceneContext, VizScene } from './types.js';

const TOKENS = { busy: 2400 } as unknown as MotionTokens;
const deps = { readMotionTokens: vi.fn(() => TOKENS) };

let rafQueue: Map<number, FrameRequestCallback>;
let rafId: number;
let ros: FakeRO[];
let ios: FakeIO[];
let mqls: FakeMQL[];

class FakeRO {
  observed = 0;
  disconnected = false;
  constructor(public cb: ResizeObserverCallback) {
    ros.push(this);
  }
  observe(): void {
    this.observed++;
  }
  disconnect(): void {
    this.disconnected = true;
  }
}
class FakeIO {
  disconnected = false;
  constructor(public cb: IntersectionObserverCallback) {
    ios.push(this);
  }
  observe(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
}
class FakeMQL {
  listeners = new Set<(e: MediaQueryListEvent) => void>();
  adds = 0;
  removes = 0;
  constructor(public matches: boolean) {
    mqls.push(this);
  }
  addEventListener(_: string, l: (e: MediaQueryListEvent) => void): void {
    this.adds++;
    this.listeners.add(l);
  }
  removeEventListener(_: string, l: (e: MediaQueryListEvent) => void): void {
    this.removes++;
    this.listeners.delete(l);
  }
  fire(matches: boolean): void {
    this.matches = matches;
    for (const l of this.listeners) l({ matches } as MediaQueryListEvent);
  }
}

const runRaf = (ts: number): void => {
  const q = [...rafQueue.values()];
  rafQueue.clear();
  for (const cb of q) cb(ts);
};

function fakeScene(frames: boolean[] = []) {
  const calls: string[] = [];
  let describeText = 'scene';
  let last: { state: FleetState; cues: readonly FleetEvent[] } | undefined;
  let ctx: SceneContext | undefined;
  const times: number[] = [];
  const scene: VizScene = {
    mount: (c) => {
      ctx = c;
      calls.push('mount');
    },
    update: (state, cues) => {
      last = { state, cues };
      calls.push('update');
    },
    frame: (t) => {
      times.push(t);
      calls.push('frame');
      return frames.shift() ?? false;
    },
    resize: () => calls.push('resize'),
    restyle: () => calls.push('restyle'),
    focus: () => calls.push('focus'),
    describe: () => describeText,
    dispose: () => calls.push('dispose'),
  };
  return {
    scene,
    calls,
    times,
    get last() {
      return last;
    },
    get ctx() {
      return ctx!;
    },
    setText: (t: string) => (describeText = t),
  };
}

const beat = (at: string): FleetEvent => ({ type: 'heartbeat', at, machineId: 'm1' });

beforeEach(() => {
  rafQueue = new Map();
  rafId = 0;
  ros = [];
  ios = [];
  mqls = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafQueue.set(++rafId, cb);
    return rafId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => rafQueue.delete(id));
  vi.stubGlobal('ResizeObserver', FakeRO);
  vi.stubGlobal('IntersectionObserver', FakeIO);
  vi.stubGlobal('matchMedia', () => new FakeMQL(false));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  deps.readMotionTokens.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('createViz frame clock', () => {
  it('a restart after the loop stopped does not add the idle gap', () => {
    const f = fakeScene([true, false, false]);
    const viz = createViz(document.createElement('div'), () => f.scene, {}, deps);
    f.ctx.requestFrames();
    runRaf(0);
    runRaf(33);
    expect(rafQueue.size).toBe(0);
    f.ctx.requestFrames();
    runRaf(60_000);
    expect(f.times).toEqual([0, 33, 33]);
    viz.dispose();
  });

  it('works with the default token reader (no deps)', () => {
    const f = fakeScene();
    const viz = createViz(document.createElement('div'), () => f.scene, {});
    expect(f.ctx.motion.busy).toBeGreaterThan(0);
    viz.dispose();
  });
});

describe('createViz', () => {
  it('mounts, names the host from describe() and exposes motion state', () => {
    const f = fakeScene();
    const host = document.createElement('div');
    const viz = createViz(host, () => f.scene, {}, deps);
    expect(f.calls.slice(0, 2)).toEqual(['mount', 'update']);
    expect(host.getAttribute('aria-label')).toBe('scene');
    expect(host.getAttribute('data-motion')).toBe('full');
    expect(host.querySelector('[aria-live]')).toBeNull();
    expect(f.ctx.motion).toBe(TOKENS);
    expect(f.ctx.options.maxFps).toBe(30);
    expect(f.ctx.options.staleAfterMs).toBe(90000);
    viz.dispose();
  });

  it('auto motion follows prefers-reduced-motion; explicit modes win', () => {
    const f = fakeScene();
    const host = document.createElement('div');
    const viz = createViz(host, () => f.scene, { motion: 'auto' }, deps);
    expect(f.ctx.options.motion).toBe('full');
    mqls[0]!.fire(true);
    expect(f.ctx.options.motion).toBe('reduced');
    expect(host.getAttribute('data-motion')).toBe('reduced');
    expect(f.calls).toContain('restyle');
    viz.setOptions({ motion: 'off' });
    expect(host.getAttribute('data-motion')).toBe('off');
    viz.dispose();
  });

  it('setData passes no cues; push reduces events and passes them as cues', () => {
    const f = fakeScene();
    const viz = createViz(document.createElement('div'), () => f.scene, {}, deps);
    viz.setData({ machines: [{ id: 'm1', status: 'online' }] });
    expect(f.last?.cues).toEqual([]);
    expect(viz.state.machines.get('m1')?.status).toBe('online');
    const ev = beat('2026-12-06T10:00:00Z');
    viz.push(ev);
    expect(f.last?.cues).toEqual([ev]);
    expect(viz.state.machines.get('m1')?.lastSeenAt).toBe(Date.parse('2026-12-06T10:00:00Z'));
    viz.dispose();
  });

  it('an idle fleet requests zero frames; a push that asks for frames starts the loop and it stops on false', () => {
    const f = fakeScene([true, true, false]);
    const viz = createViz(document.createElement('div'), () => f.scene, {}, deps);
    viz.setData({ machines: [{ id: 'm1' }] });
    expect(rafQueue.size).toBe(0);
    expect(f.times).toEqual([]);
    viz.push(beat('2026-12-06T10:00:00Z'));
    expect(rafQueue.size).toBe(0); // the scene did not ask
    f.ctx.requestFrames();
    expect(rafQueue.size).toBe(1);
    runRaf(1000);
    runRaf(1040);
    runRaf(1080);
    expect(f.times).toHaveLength(3);
    expect(rafQueue.size).toBe(0);
    viz.dispose();
  });

  it('caps frames at maxFps by skipping ticks and clamps elapsed time', () => {
    const f = fakeScene([true, true, true, true, false]);
    const viz = createViz(document.createElement('div'), () => f.scene, { maxFps: 10 }, deps);
    f.ctx.requestFrames();
    runRaf(0);
    runRaf(40); // skipped: under 100 ms
    runRaf(100);
    expect(f.times).toEqual([0, 100]);
    runRaf(5000); // long gap, clamped
    expect(f.times[2]).toBe(200);
    viz.dispose();
  });

  it('pauses while offscreen or hidden and resumes with a clamped step', () => {
    const f = fakeScene([true, true, true, false]);
    const viz = createViz(document.createElement('div'), () => f.scene, {}, deps);
    f.ctx.requestFrames();
    runRaf(0);
    ios[0]!.cb([{ isIntersecting: false } as IntersectionObserverEntry], ios[0] as unknown as IntersectionObserver);
    runRaf(33); // the already-queued tick finds the host offscreen and does nothing
    expect(f.times).toEqual([0]);
    expect(rafQueue.size).toBe(0);
    ios[0]!.cb([{ isIntersecting: true } as IntersectionObserverEntry], ios[0] as unknown as IntersectionObserver);
    expect(rafQueue.size).toBe(1);
    runRaf(60000);
    expect(f.times[1]).toBe(0); // first tick after resume adds no elapsed time
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    runRaf(60100); // queued tick is a no-op while hidden
    f.ctx.requestFrames();
    expect(rafQueue.size).toBe(0);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(rafQueue.size).toBe(1);
    viz.dispose();
  });

  it('updates the accessible name at most once a second', () => {
    const f = fakeScene();
    vi.setSystemTime(10_000);
    const host = document.createElement('div');
    const viz = createViz(host, () => f.scene, {}, deps);
    f.setText('two');
    viz.push(beat('2026-12-06T10:00:00Z'));
    expect(host.getAttribute('aria-label')).toBe('scene');
    f.setText('three');
    viz.push(beat('2026-12-06T10:00:01Z'));
    vi.advanceTimersByTime(999);
    expect(host.getAttribute('aria-label')).toBe('scene');
    vi.advanceTimersByTime(1);
    expect(host.getAttribute('aria-label')).toBe('three');
    viz.dispose();
  });

  it('reads motion tokens on mount and on refreshTheme, then restyles', () => {
    const f = fakeScene();
    const viz = createViz(document.createElement('div'), () => f.scene, {}, deps);
    expect(deps.readMotionTokens).toHaveBeenCalledTimes(1);
    viz.refreshTheme();
    expect(deps.readMotionTokens).toHaveBeenCalledTimes(2);
    expect(f.calls.at(-1)).toBe('restyle');
    viz.dispose();
  });

  it('routes select and hover to the host callbacks and resize to the scene', () => {
    const f = fakeScene();
    const onSelect = vi.fn();
    const onHover = vi.fn();
    const viz = createViz(document.createElement('div'), () => f.scene, { onSelect, onHover }, deps);
    f.ctx.select({ kind: 'agent', id: 'a' });
    f.ctx.hover(null);
    expect(onSelect).toHaveBeenCalledWith({ kind: 'agent', id: 'a' });
    expect(onHover).toHaveBeenCalledWith(null);
    ros[0]!.cb([{ contentRect: { width: 640, height: 480 } } as ResizeObserverEntry], ros[0] as unknown as ResizeObserver);
    expect(f.ctx.size).toEqual({ width: 640, height: 480 });
    expect(f.calls).toContain('resize');
    viz.dispose();
  });

  it('dispose releases observers, listeners, timers and the pending frame', () => {
    const f = fakeScene([true]);
    const host = document.createElement('div');
    const addDoc = vi.spyOn(document, 'addEventListener');
    const removeDoc = vi.spyOn(document, 'removeEventListener');
    const viz = createViz(host, () => f.scene, {}, deps);
    f.ctx.requestFrames();
    viz.push(beat('2026-12-06T10:00:00Z'));
    viz.dispose();
    expect(rafQueue.size).toBe(0);
    expect(ros[0]!.disconnected).toBe(true);
    expect(ios[0]!.disconnected).toBe(true);
    expect(mqls[0]!.adds).toBe(mqls[0]!.removes);
    expect(mqls[0]!.listeners.size).toBe(0);
    expect(addDoc.mock.calls.filter((c) => c[0] === 'visibilitychange')).toHaveLength(
      removeDoc.mock.calls.filter((c) => c[0] === 'visibilitychange').length,
    );
    expect(vi.getTimerCount()).toBe(0);
    expect(f.calls.at(-1)).toBe('dispose');
    expect(host.hasAttribute('aria-label')).toBe(false);
    viz.setData({ machines: [] }); // inert after dispose
    f.ctx.requestFrames();
    expect(rafQueue.size).toBe(0);
    addDoc.mockRestore();
    removeDoc.mockRestore();
  });
});
