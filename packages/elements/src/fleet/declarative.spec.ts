import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { defineSwarmVizElements } from './define.js';
import type { SvzFleetElement } from './fleet-element.js';

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

beforeAll(() => defineSwarmVizElements());
afterEach(() => {
  document.body.innerHTML = '';
});

const mount = (html: string): SvzFleetElement => {
  document.body.innerHTML = `<svz-fleet>${html}</svz-fleet>`;
  return document.body.firstElementChild as SvzFleetElement;
};

describe('<svz-fleet> declarative children', () => {
  it('builds state from children and hides the data elements', () => {
    const el = mount('<svz-machine id="m1" label="Alpha"><svz-agent id="a1" status="busy"></svz-agent></svz-machine>');
    expect(el.state.machines.get('m1')?.label).toBe('Alpha');
    expect(el.state.agents.get('a1')?.status).toBe('busy');
    expect(el.querySelector<HTMLElement>('svz-machine')?.hidden).toBe(true);
  });

  it('re-reads on attribute changes, batched into one new state per microtask', async () => {
    const el = mount('<svz-machine id="m1"><svz-agent id="a1" status="idle"></svz-agent></svz-machine>');
    const agent = el.querySelector('svz-agent')!;
    const first = el.state;
    agent.setAttribute('status', 'busy');
    agent.setAttribute('label', 'Ctl');
    expect(el.state).toBe(first); // nothing before the microtask
    await flush();
    const second = el.state;
    expect(second).not.toBe(first);
    expect(second.agents.get('a1')?.status).toBe('busy');
    expect(second.agents.get('a1')?.label).toBe('Ctl');
    await flush();
    expect(el.state).toBe(second); // no further refresh
  });

  it('re-reads when children are added or removed', async () => {
    const el = mount('<svz-machine id="m1"></svz-machine>');
    const m2 = document.createElement('svz-machine');
    m2.setAttribute('id', 'm2');
    el.append(m2);
    await flush();
    expect(el.state.machines.has('m2')).toBe(true);
    const a = document.createElement('svz-agent');
    a.setAttribute('id', 'x');
    m2.append(a);
    await flush();
    expect(el.state.agents.has('x')).toBe(true);
    m2.remove();
    await flush();
    expect(el.state.machines.has('m2')).toBe(false);
  });

  it('ignores children when data is set, and falls back when it is cleared', async () => {
    const el = mount('<svz-machine id="m1"></svz-machine>');
    el.data = { machines: [{ id: 'd1' }] };
    el.querySelector('svz-machine')!.setAttribute('label', 'ignored');
    await flush();
    expect([...el.state.machines.keys()]).toEqual(['d1']);
    el.data = null;
    expect([...el.state.machines.keys()]).toEqual(['m1']);
  });

  it('does not refresh from the scene mutating its own surface', async () => {
    const el = mount('<svz-machine id="m1"></svz-machine>');
    el.push({ type: 'heartbeat', at: '2026-12-06T10:00:00Z', machineId: 'm1' });
    const pushed = el.state;
    await flush();
    expect(el.state).toBe(pushed);
    expect(el.state.machines.get('m1')?.status).toBe('online');
  });
});
