/** The real planner and the real motion-token parser through createViz and the Fleet scene (no stubs). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FleetData } from '../../model/types.js';
import { createViz } from '../../runtime/create-viz.js';
import type { VizHandle } from '../../runtime/types.js';
import type { FleetOptions } from '../types.js';
import { createFleetScene } from './scene.js';

const at = '2026-12-06T10:00:00Z';
const NOW = Date.parse(at);
const data: FleetData = {
  machines: [
    {
      id: 'den',
      status: 'online',
      lastSeenAt: at,
      agents: [
        {
          id: 'ctl',
          status: 'busy',
          task: { id: 't1', ref: 'PAN-1', status: 'running' },
          agents: [{ id: 's1', status: 'busy' }],
        },
      ],
    },
    { id: 'shelf', status: 'online', lastSeenAt: at, agents: [{ id: 'sctl', status: 'idle' }] },
  ],
};

let rafs: Map<number, FrameRequestCallback>;
let n = 0;
let host: HTMLElement;
let viz: VizHandle<FleetOptions>;

beforeEach(() => {
  rafs = new Map();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (rafs.set(++n, cb), n));
  vi.stubGlobal('cancelAnimationFrame', (i: number) => rafs.delete(i));
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  host = document.createElement('div');
  document.body.append(host);
  viz = createViz<FleetOptions>(host, createFleetScene(), { now: () => NOW, motion: 'full' });
  viz.setData(data);
});
afterEach(() => {
  viz.dispose();
  host.remove();
  vi.unstubAllGlobals();
});

describe('Fleet scene with the real planner', () => {
  it('a fenced complete (to a non-holder) plans nothing visible and requests no frames', () => {
    viz.push({ type: 'complete', at, taskId: 't1', agentId: 's1' });
    expect(rafs.size).toBe(0);
    expect(host.querySelector('[data-layer="travellers"] > g[opacity]')).toBeNull();
    expect(host.querySelector('[data-key="chip:t1"]')).not.toBeNull();
  });

  it('a real message plans motion, runs frames, and stops', () => {
    viz.push({ type: 'message', at, message: { id: 'm1', from: 'den', to: 'shelf', kind: 'work', sentAt: at, acked: false } });
    expect(rafs.size).toBe(1);
    let t = 0;
    for (; rafs.size > 0 && t < 20_000; t += 50) {
      const q = [...rafs.values()];
      rafs.clear();
      q.forEach((cb) => cb(t));
    }
    expect(rafs.size).toBe(0);
    expect(t).toBeGreaterThan(500);
    expect(host.querySelector('[data-key="agent:ctl"]')!.children.length).toBeGreaterThan(0);
  });
});
