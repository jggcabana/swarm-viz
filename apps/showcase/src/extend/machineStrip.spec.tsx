import { afterEach, describe, expect, it } from 'vitest';
import { createViz } from '@swarmviz/core';
import type { VizHandle, VizScene } from '@swarmviz/core';
import { createMachineStrip } from './machineStrip';
import { HERO, NOW, iso } from '../data/synthetic';

let handle: VizHandle | undefined;
let scene: VizScene | undefined;
let host: HTMLElement | undefined;
afterEach(() => {
  handle?.dispose();
  host?.remove();
  handle = host = undefined;
});

function mount() {
  host = document.createElement('div');
  document.body.append(host);
  handle = createViz(host, () => (scene = createMachineStrip()), { now: () => NOW, motion: 'off' });
  handle.setData(HERO);
  return { host, handle };
}
const texts = (el: Element) => [...el.querySelectorAll('text')].map((t) => t.textContent);

describe('Machine strip (public exports only)', () => {
  it('draws one keyed group per machine with name, state label and controller status', () => {
    const { host } = mount();
    expect(host.querySelectorAll('svg > g[data-key^="machine:"]')).toHaveLength(3);
    const t = texts(host);
    expect(t).toContain('shelf-mini');
    expect(t).toContain('online');
    expect(t).toContain('controller: awaiting approval');
    expect(host.getAttribute('role')).toBe('img');
  });

  it('a pushed machine-upsert status change re-renders the state label', () => {
    const { host, handle } = mount();
    const group = () => host.querySelector('g[data-key="machine:shelf-mini"]') as Element;
    expect(texts(group())).toContain('online');
    handle.push({ type: 'machine-upsert', at: iso(NOW + 1000), machine: { id: 'shelf-mini', status: 'offline' } });
    expect(texts(group())).toContain('offline');
    expect(texts(group())).not.toContain('online');
  });

  it('shows stale with its age and describes itself', () => {
    const { host, handle } = mount();
    handle.push({ type: 'machine-upsert', at: iso(NOW), machine: { id: 'shelf-mini', lastSeenAt: iso(NOW - 6 * 60_000) } });
    expect(texts(host)).toContain('stale · 6m');
    // The host's aria-label is throttled to once a second for push bursts (ADR 0003/0006), so ask the scene
    // directly, with the runtime's defaults (now from options, staleAfterMs 90000).
    const ctx = { options: { now: () => NOW, staleAfterMs: 90_000, labels: true } } as never;
    expect(scene?.describe(handle.state, ctx)).toMatch(/^Machine strip: 3 machines\. .*shelf-mini stale · 6m, controller: awaiting approval/);
  });

  it('writes only token paint and has no motion', () => {
    const { host } = mount();
    expect(host.innerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
    expect(host.innerHTML).toContain('var(--svz-');
    expect(createMachineStrip().frame(0, {} as never)).toBe(false);
  });

  it('focus draws a ring and dispose removes the surface and role', () => {
    const { host, handle } = mount();
    handle.focus({ kind: 'machine', id: 'den-tower' });
    expect(host.querySelectorAll('svg > g > rect')).toHaveLength(1);
    handle.focus(null);
    expect(host.querySelectorAll('svg > g > rect')).toHaveLength(0);
    handle.dispose();
    expect(host.querySelector('svg')).toBeNull();
    expect(host.hasAttribute('role')).toBe(false);
  });
});
