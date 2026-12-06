import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FleetData, FleetEvent, MachineData } from '../../model/types.js';
import { createViz } from '../../runtime/create-viz.js';
import type { MotionTokens, VizHandle, VizOptions } from '../../runtime/types.js';
import type { PlanMotion, Timeline } from '../motion/types.js';
import type { FleetOptions } from '../types.js';
import { planMotion as realPlan } from '../motion/plan.js';
import { DEFAULT_MOTION_TOKENS } from '../motion/tokens.js';
import { agent, machine, state } from '../fixtures/sample.js';
import { layoutFleet } from '../layout.js';
import { drawLabels } from './draw.js';
import { leaseText } from './card.js';
import { createFleetScene } from './scene.js';

const NOW = Date.parse('2026-12-06T10:00:00Z');
const deps = { readMotionTokens: (): MotionTokens => ({}) as MotionTokens };

let rafs: Map<number, FrameRequestCallback>;
let id = 0;
const runRaf = (ts: number): void => {
  const q = [...rafs.values()];
  rafs.clear();
  q.forEach((cb) => cb(ts));
};

const fleet = (): FleetData => ({
  machines: [
    {
      id: 'den',
      label: 'den-tower',
      form: 'tower',
      status: 'online',
      lastSeenAt: '2026-12-06T09:59:50Z',
      agents: [
        {
          id: 'den-ctl',
          label: 'ctl',
          roleLabel: 'controller',
          status: 'busy',
          provider: 'anthropic',
          modelLabel: 'Opus 5.5',
          runtimeLabel: 'opus-5.5 medium (simulated)',
          usage: { windowPercent: 42 },
          task: { id: 't1', ref: 'PAN-101', status: 'running', leaseExpiresAt: '2026-12-06T10:12:00Z' },
          activeSubAgents: 1,
          agents: [{ id: 'den-s1', label: 's1', status: 'stalled' }],
        },
      ],
    },
    {
      id: 'attic',
      label: 'attic-laptop',
      form: 'slab',
      status: 'online',
      lastSeenAt: '2026-12-06T09:00:00Z',
      agents: [{ id: 'attic-ctl', label: 'actl', status: 'exhausted' }],
    },
  ],
  messages: [{ id: 'm1', from: 'commander', to: 'den', kind: 'work', sentAt: '2026-12-06T09:59:00Z', acked: false }],
});

const timeline = (target: string, hide: string[], duration = 1000): Timeline => ({
  target,
  duration,
  sample: (elapsed) => ({
    sprites: [{ kind: 'token', messageId: 'm1', msgKind: 'work', at: { sx: 10 + elapsed / 10, sy: 20 }, opacity: 1 }],
    hide: hide as never,
  }),
});

let host: HTMLElement;
let viz: VizHandle<FleetOptions>;
const planMotion = vi.fn<PlanMotion>(() => []);
const onSelect = vi.fn();
const onHover = vi.fn();

const start = (extra: Partial<VizOptions & FleetOptions> = {}, data: FleetData = fleet()): void => {
  viz = createViz<FleetOptions>(
    host,
    createFleetScene({ planMotion }),
    { now: () => NOW, onSelect, onHover, ...extra },
    deps,
  );
  viz.setData(data);
};
const g = (key: string): Element | null => host.querySelector(`[data-key="${key}"]`);
const key = (el: Element, k: string, init: KeyboardEventInit = {}): void => {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...init }));
};

beforeEach(() => {
  rafs = new Map();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (rafs.set(++id, cb), id));
  vi.stubGlobal('cancelAnimationFrame', (n: number) => rafs.delete(n));
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  host = document.createElement('div');
  document.body.append(host);
  planMotion.mockReset();
  planMotion.mockReturnValue([]);
  onSelect.mockReset();
  onHover.mockReset();
});
afterEach(() => {
  deps.readMotionTokens = () => ({}) as MotionTokens;
  viz?.dispose();
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Fleet scene: static draw', () => {
  it('mounts one svg and one overlay, role group, with layers in order', () => {
    start();
    expect(host.getAttribute('role')).toBe('group');
    expect(host.querySelectorAll('svg.svz-fleet')).toHaveLength(1);
    expect(host.querySelectorAll('.svz-overlay')).toHaveLength(1);
    expect(Array.from(host.querySelectorAll('svg > g')).map((l) => l.getAttribute('data-layer'))).toEqual([
      'ground',
      'roads',
      'world',
      'travellers',
      'labels',
    ]);
  });

  it('draws machines, agents, pending and chips from the glyph builders, paint as var(--svz-*)', () => {
    start();
    for (const k of ['hub', 'machine:den', 'machine:attic', 'agent:den-ctl', 'agent:den-s1', 'agent:attic-ctl', 'pending:m1'])
      expect(g(k), k).not.toBeNull();
    expect(host.querySelector('[data-layer="travellers"] [data-key="chip:t1"]')).not.toBeNull();
    expect(host.innerHTML).toContain('var(--svz-state-running)');
    expect(host.innerHTML).not.toMatch(/#[0-9a-f]{6}/i);
    // labels are last and name the machines; stale shows its age
    const labels = host.querySelector('[data-layer="labels"]')!.textContent;
    expect(labels).toContain('den-tower');
    expect(labels).toContain('stale · 1h');
    expect(host.querySelector('.svz-busy')).not.toBeNull();
  });

  it('draws world entries far to near (painter order)', () => {
    start();
    const keys = Array.from(host.querySelectorAll('[data-layer="world"] > [data-key]')).map((e) => e.getAttribute('data-key'));
    expect(keys.indexOf('hub')).toBeGreaterThanOrEqual(0);
    expect(keys.indexOf('machine:den')).toBeLessThan(keys.indexOf('agent:den-ctl'));
  });

  it('labels:false drops the label layer content', () => {
    start({ labels: false });
    expect(host.querySelector('[data-layer="labels"]')!.children).toHaveLength(0);
  });

  it('names the host in plain language; unknown statuses are counted as unknown, not 0', () => {
    start();
    vi.advanceTimersByTime(1000);
    const name = host.getAttribute('aria-label')!;
    expect(name).toContain('2 machines (1 online, 1 stale)');
    expect(name).toContain('3 agents (1 busy, 1 stalled, 1 exhausted)');
    expect(name).toContain('1 running task');
    expect(name).toContain('1 pending message');
    expect(name).not.toMatch(/\b0 /);
    viz.setData({ machines: [{ id: 'x', agents: [{ id: 'xa' }] }] });
    vi.advanceTimersByTime(1000);
    const scene = host.getAttribute('aria-label')!;
    expect(scene).toContain('1 unknown');
  });

  it('keeps keyed groups across updates', () => {
    start();
    const den = g('machine:den');
    viz.push({ type: 'heartbeat', at: '2026-12-06T10:00:00Z', machineId: 'den' });
    expect(g('machine:den')).toBe(den);
  });
});

describe('Fleet scene: focus and selection', () => {
  it('has one tab stop and per-entity labels naming machine, role, status, task and stale', () => {
    start();
    const stops = host.querySelectorAll('[data-layer="world"] [tabindex="0"]');
    expect(stops).toHaveLength(1);
    expect(g('agent:den-ctl')!.getAttribute('aria-label')).toBe('ctl, controller on den-tower: busy, task PAN-101');
    expect(g('agent:den-s1')!.getAttribute('aria-label')).toContain('sub-agent on den-tower: stalled');
    expect(g('agent:attic-ctl')!.getAttribute('aria-label')).toContain('exhausted, stale');
    expect(g('machine:attic')!.getAttribute('aria-label')).toBe('attic-laptop, machine: stale');
  });

  it('arrow keys rove in painter order; Enter selects; Escape clears', () => {
    start();
    const svg = host.querySelector('svg')!;
    const first = host.querySelector('[tabindex="0"]')!;
    key(first, 'ArrowRight');
    const second = host.querySelector('[tabindex="0"]')!;
    expect(second).not.toBe(first);
    expect(host.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    key(second, 'Enter');
    expect(onSelect).toHaveBeenCalledTimes(1);
    key(second, 'ArrowLeft');
    expect(host.querySelector('[tabindex="0"]')).toBe(first);
    key(svg, 'Escape');
    expect(onSelect).toHaveBeenLastCalledWith(null);
    key(first, ' ');
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it('clicks select, pointer over hovers, focus(ref) selects', () => {
    start();
    g('agent:den-ctl')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'agent', id: 'den-ctl' });
    g('agent:den-s1')!.dispatchEvent(new Event('pointerover', { bubbles: true }));
    expect(onHover).toHaveBeenLastCalledWith({ kind: 'agent', id: 'den-s1' });
    viz.focus({ kind: 'machine', id: 'attic' });
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'machine', id: 'attic' });
    expect(g('machine:attic')!.getAttribute('tabindex')).toBe('0');
  });
});

describe('Fleet scene: agent card', () => {
  const open = (id: string): void => {
    g(`agent:${id}`)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  };

  it('shows the selected agent: 300 px, key/value grid, lease time, usage bar, runtime verbatim', () => {
    start();
    open('den-ctl');
    const card = host.querySelector<HTMLElement>('.svz-card')!;
    expect(card.style.width).toBe('300px');
    const text = card.textContent!;
    expect(text).toContain('den-tower / controller');
    expect(text).toContain('1 sub-agents · 1 stalled');
    expect(text).toContain('busy');
    expect(text).toContain('anthropic');
    expect(text).toContain('Opus 5.5');
    expect(text).toContain('PAN-101 · lease 12m left');
    expect(text).toContain('opus-5.5 medium (simulated)');
    expect(text).toContain('42%');
    expect(card.querySelector('.svz-bar-fill')).not.toBeNull();
    expect(card.querySelectorAll('svg')).toHaveLength(2); // mark + state badge
  });

  it('unknown values render a dashed ? box and the word unknown; unknown usage is a dashed outline bar', () => {
    start();
    open('attic-ctl');
    const card = host.querySelector('.svz-card')!;
    expect(card.querySelectorAll('.svz-unknown-box').length).toBeGreaterThanOrEqual(4);
    expect(card.querySelector('.svz-bar-unknown')).not.toBeNull();
    expect(card.querySelector('.svz-bar-fill')).toBeNull();
    expect(card.textContent).toContain('unknown');
  });

  it('Escape closes the card', () => {
    start();
    open('den-ctl');
    key(host.querySelector('svg')!, 'Escape');
    expect(host.querySelector('.svz-card')).toBeNull();
  });

  it('density (12+ machines): hover shows the compact 220 px card; click opens the full card', () => {
    const machines: MachineData[] = Array.from({ length: 12 }, (_, i) => ({
      id: `m${String(i).padStart(2, '0')}`,
      status: 'online',
      lastSeenAt: '2026-12-06T09:59:50Z',
      agents: [{ id: `a${i}`, status: 'busy', runtimeLabel: 'rt-label' }],
    }));
    start({}, { machines });
    g('agent:a3')!.dispatchEvent(new Event('pointerover', { bubbles: true }));
    const compact = host.querySelector<HTMLElement>('.svz-card')!;
    expect(compact.style.width).toBe('220px');
    expect(compact.textContent).toContain('rt-label');
    g('agent:a3')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(host.querySelector<HTMLElement>('.svz-card')!.style.width).toBe('300px');
  });
});

describe('Fleet scene: event motion through the injected planner', () => {
  const beat: FleetEvent = { type: 'heartbeat', at: '2026-12-06T10:00:00Z', machineId: 'den' };

  it('plans each cue with before/after state, hides draw keys, draws sprites, and ends on the static layout', () => {
    planMotion.mockReturnValue([timeline('machine:den', ['agent:den-ctl'])]);
    start();
    viz.push(beat);
    expect(planMotion).toHaveBeenCalledTimes(1);
    const call = planMotion.mock.calls[0]!;
    expect(call[0]).toBe(beat);
    expect(call[1].machines.get('den')!.lastSeenAt).not.toBe(call[2].machines.get('den')!.lastSeenAt);
    expect(call[3].controllerFeet('den')).not.toBeNull();
    expect(call[3].pendingSlot('den', 0)).not.toBeNull();
    expect(call[5]).toBe('full');
    expect(rafs.size).toBe(1);
    expect(g('agent:den-ctl')!.children).toHaveLength(0); // hidden before the first frame
    runRaf(1000);
    expect(host.querySelectorAll('[data-layer="travellers"] > g').length).toBeGreaterThan(0);
    runRaf(1500);
    expect(rafs.size).toBe(1);
    runRaf(2200); // clamped steps; keep going until the 1000 ms timeline is done
    for (let t = 2300; rafs.size > 0 && t < 4000; t += 100) runRaf(t);
    expect(rafs.size).toBe(0);
    expect(g('agent:den-ctl')!.children.length).toBeGreaterThan(0);
    expect(host.querySelectorAll('[data-layer="travellers"] > g[opacity]')).toHaveLength(0);
  });

  it('a newer timeline on the same target replaces the running one; setData cancels everything', () => {
    planMotion.mockReturnValue([timeline('machine:den', ['agent:den-ctl'])]);
    start();
    viz.push(beat);
    viz.push({ ...beat, at: '2026-12-06T10:00:01Z' });
    runRaf(0);
    expect(host.querySelectorAll('[data-layer="travellers"] > g[opacity]').length).toBe(1);
    viz.setData(fleet());
    runRaf(100);
    expect(host.querySelectorAll('[data-layer="travellers"] > g[opacity]')).toHaveLength(0);
    expect(g('agent:den-ctl')!.children.length).toBeGreaterThan(0);
  });

  it("does not plan motion when motion is 'off', and an idle fleet requests no frames", () => {
    start({ motion: 'off' });
    expect(rafs.size).toBe(0);
    viz.push(beat);
    expect(planMotion).not.toHaveBeenCalled();
    expect(rafs.size).toBe(0);
  });
});

describe('Fleet scene: "+N" count motion (SVZ-022)', () => {
  const pend = (n: number): FleetData => {
    const d = fleet();
    d.messages = Array.from({ length: n }, (_, i) => ({
      id: `p${i}`,
      from: 'commander',
      to: 'den',
      kind: 'work' as const,
      sentAt: `2026-12-06T09:5${i}:00Z`,
      acked: false,
    }));
    return d;
  };
  const ack: FleetEvent = { type: 'message-ack', at: '2026-12-06T10:00:00Z', messageId: 'p0' };

  it('gives the planner a pendingMore anchor next to the controller feet', () => {
    start({}, pend(4));
    viz.push(ack);
    const a = planMotion.mock.calls[0]![3];
    const p = a.pendingMore?.('den');
    expect(p).not.toBeNull();
    expect(p!.sx).toBeGreaterThan(a.controllerFeet('den')!.sx);
    expect(a.pendingMore?.('nowhere')).toBeNull();
  });

  it('reduced motion crossfades the old count out (real planner)', () => {
    planMotion.mockImplementation(realPlan);
    deps.readMotionTokens = () => DEFAULT_MOTION_TOKENS; // the planner stub ignores tokens; the count crossfade needs xfade
    start({ motion: 'reduced' }, pend(4)); // +2
    viz.push(ack); // -> +1
    runRaf(0);
    expect(planMotion).toHaveBeenCalledTimes(1);
    expect(g('pending-more:den')).toBeNull(); // static count hidden until the crossfade starts
    expect(host.querySelector('[data-layer="travellers"]')!.textContent).toContain('+2');
    for (let t = 100; rafs.size > 0 && t < 2000; t += 100) runRaf(t);
    expect(host.querySelector('[data-layer="travellers"]')!.textContent).not.toContain('+2');
    expect(g('pending-more:den')!.textContent).toContain('+1');
  });
});

describe('Fleet scene: dispose', () => {
  it('removes the svg, overlay and role, and every listener it added', () => {
    const add = vi.spyOn(EventTarget.prototype, 'addEventListener');
    const remove = vi.spyOn(EventTarget.prototype, 'removeEventListener');
    start();
    viz.dispose();
    const count = (s: typeof add): number => s.mock.calls.filter((c) => c[0] !== 'abort').length;
    expect(count(add)).toBeGreaterThan(0);
    expect(count(remove)).toBe(count(add));
    expect(host.querySelector('svg')).toBeNull();
    expect(host.querySelector('.svz-overlay')).toBeNull();
    expect(host.hasAttribute('role')).toBe(false);
    expect(host.hasAttribute('data-motion')).toBe(false);
    add.mockRestore();
    remove.mockRestore();
  });
});

describe('Fleet scene: rework regressions', () => {
  const at = '2026-12-06T10:00:00Z';
  const msg = (id: string): FleetEvent => ({
    type: 'message',
    at,
    message: { id, from: 'commander', to: 'den', kind: 'status', sentAt: at, acked: false },
  });

  it('plans nothing for no-op events: fenced complete, a duplicate message, a heartbeat for an unknown machine', () => {
    planMotion.mockReturnValue([timeline('x', [])]);
    start();
    viz.push({ type: 'complete', at, taskId: 't1', agentId: 'den-s1' }); // not the holder
    viz.push({ type: 'heartbeat', at, machineId: 'ghost' });
    expect(planMotion).not.toHaveBeenCalled();
    expect(rafs.size).toBe(0);
    viz.push(msg('m2'));
    expect(planMotion).toHaveBeenCalledTimes(1);
    viz.push(msg('m2'));
    expect(planMotion).toHaveBeenCalledTimes(1);
  });

  it('switching to reduced or off clears running timelines and hides, then re-renders', () => {
    planMotion.mockReturnValue([timeline('machine:den', ['agent:den-ctl'])]);
    start();
    viz.push({ type: 'heartbeat', at, machineId: 'den' });
    expect(g('agent:den-ctl')!.children).toHaveLength(0);
    viz.setOptions({ motion: 'reduced' });
    expect(g('agent:den-ctl')!.children.length).toBeGreaterThan(0);
    runRaf(100);
    expect(host.querySelectorAll('[data-layer="travellers"] > g[opacity]')).toHaveLength(0);
    viz.push({ type: 'heartbeat', at: '2026-12-06T10:00:05Z', machineId: 'den' });
    viz.setOptions({ motion: 'off' });
    expect(g('agent:den-ctl')!.children.length).toBeGreaterThan(0);
  });

  it('restyle re-runs the layout: lowering staleAfterMs shows the stale label', () => {
    start({ staleAfterMs: 4 * 3600_000 });
    const labels = (): string => host.querySelector('[data-layer="labels"]')!.textContent!;
    expect(labels()).not.toContain('stale');
    viz.setOptions({ staleAfterMs: 90_000 });
    expect(labels()).toContain('stale · 1h');
    expect(g('agent:attic-ctl')!.getAttribute('aria-label')).toContain('stale');
  });

  it('full motion with busy agents: zero frames after setData and after a push the planner ignores', () => {
    planMotion.mockReturnValue([]);
    start({ motion: 'full' });
    expect(host.querySelector('.svz-busy')).not.toBeNull();
    expect(rafs.size).toBe(0);
    viz.push({ type: 'heartbeat', at, machineId: 'den' });
    expect(planMotion).toHaveBeenCalledTimes(1);
    expect(rafs.size).toBe(0);
  });

  it('lease text never reads 60m', () => {
    expect(leaseText(NOW + 3541_000, NOW)).toBe('lease 1h 0m left');
    expect(leaseText(NOW + 3000_000, NOW)).toBe('lease 50m left');
    expect(leaseText(NOW + 30_000, NOW)).toBe('lease 30s left');
    expect(leaseText(NOW - 1, NOW)).toBe('lease expired');
  });

  it('card: mark drawn at true 2x with room for wide tiles; absent task and roleLabel', () => {
    start();
    g('agent:den-ctl')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const mark = host.querySelector('.svz-card-head .svz-card-glyph svg')!;
    expect(mark.getAttribute('width')).toBe('26'); // (11 + 2 stroke room) x 2
    expect(host.querySelector('.svz-card-title')!.textContent).toBe('den-tower / controller');
    g('agent:attic-ctl')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(host.querySelector('.svz-card-title')!.textContent).toBe('attic-laptop / controller');
    const task = Array.from(host.querySelectorAll('.svz-card-k')).find((k) => k.textContent === 'task')!;
    expect(task.nextElementSibling!.textContent).toBe('?unknown');
    viz.dispose();
    start({ marks: 'ascii' });
    g('agent:den-ctl')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const wide = Number(host.querySelector('.svz-card-head .svz-card-glyph svg')!.getAttribute('width'));
    expect(wide).toBeGreaterThan(26);
  });
});

describe('Fleet scene: hub label side (SVZ-014)', () => {
  const ring = (n: number) =>
    state(
      Array.from({ length: n }, (_, i) => machine(`m${i}`, (['box', 'tower', 'mini', 'slab'] as const)[i % 4]!, [`c${i}`])),
      Array.from({ length: n }, (_, i) => agent(`c${i}`, `m${i}`, 'busy', { task: { id: `t${i}`, ref: 'PAN-101', status: 'running' } })),
    );
  const labels = (n: number, w: number, h: number) => {
    const fs = ring(n);
    const layout = layoutFleet(fs, { width: w, height: h, staleIds: new Set() });
    return { layout, list: drawLabels({ layout, state: fs, opts: { labels: true } as never, selected: null, hide: new Set(), fade: {} }, NOW) };
  };

  it('SPEC side: the hub label is drawn ungrouped at the front corner', () => {
    const { layout, list } = labels(3, 390, 844);
    expect(layout.hub!.labelSide).toBe('below');
    expect(list.filter((i) => i.kind === 'group' && 'transform' in i)).toHaveLength(0);
    const t = list.find((i) => i.kind === 'text' && i.text === 'commander');
    expect(t).toMatchObject({ x: Math.round(layout.hub!.anchor.sx * 10) / 10, anchor: 'middle' });
  });

  it('moved side: the hub label is shifted by the layout anchor offset, text unchanged', () => {
    // SVZ-019: no phone case needs the 'above' side any more, so the moved layout is built by hand from a 3-machine stage.
    const base = labels(3, 390, 844).layout;
    const at = { sx: base.hub!.nameAnchor.sx, sy: base.hub!.nameAnchor.sy - 90 };
    const layout = { ...base, hub: { ...base.hub!, labelSide: 'above' as const, nameAnchor: at, stateAnchor: { sx: at.sx, sy: at.sy + 14 } } };
    const list = drawLabels({ layout, state: ring(3), opts: { labels: true } as never, selected: null, hide: new Set(), fade: {} }, NOW);
    const hub = layout.hub;
    expect(hub.labelSide).toBe('above');
    const g = list.find((i) => i.kind === 'group' && i.transform) as Extract<(typeof list)[number], { kind: 'group' }>;
    expect(g.transform).toEqual({ tx: hub.nameAnchor.sx - hub.anchor.sx, ty: hub.nameAnchor.sy - hub.anchor.sy - 19 });
    expect(JSON.stringify(g.items)).toContain('"commander"');
  });
});
