// @vitest-environment jsdom
import { StrictMode, act, createElement, createRef } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FleetData, VizHandle } from '@swarmviz/core';
import { SwarmAgent, SwarmFleet, SwarmMachine, composeFleetData } from './index.js';

// React needs this flag to treat act() as supported outside a test framework integration.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Wrap the real createViz so specs can count instances, setData and setOptions calls and dispose.
const made: { viz: VizHandle<object>; setData: ReturnType<typeof vi.fn>; setOptions: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }[] = [];
vi.mock('@swarmviz/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@swarmviz/core')>();
  return {
    ...actual,
    createViz: ((...args: Parameters<typeof actual.createViz>) => {
      const viz = actual.createViz(...args);
      const rec = {
        viz,
        setData: vi.spyOn(viz, 'setData'),
        setOptions: vi.spyOn(viz, 'setOptions'),
        dispose: vi.spyOn(viz, 'dispose'),
      };
      made.push(rec as never);
      return viz;
    }) as typeof actual.createViz,
  };
});

const DATA: FleetData = {
  machines: [{ id: 'm1', label: 'Alpha', status: 'online', agents: [{ id: 'a1', label: 'Ctl', status: 'idle' }] }],
};

let container: HTMLElement;
let root: Root;

const render = (node: ReactNode) => act(() => root.render(node));

beforeEach(() => {
  made.length = 0;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('<SwarmFleet>', () => {
  it('creates one viz, applies data, scopes the theme and disposes on unmount', () => {
    render(createElement(SwarmFleet, { data: DATA }));
    expect(made).toHaveLength(1);
    const host = container.firstElementChild as HTMLElement;
    expect(host.classList.contains('svz')).toBe(true);
    expect(host.querySelector('svg')).not.toBeNull();
    expect(made[0]!.viz.state.machines.has('m1')).toBe(true);
    act(() => root.unmount());
    expect(made[0]!.dispose).toHaveBeenCalled();
    expect(host.querySelector('svg')).toBeNull();
    root = createRoot(container);
  });

  it('StrictMode double mount disposes the first viz and leaves exactly one surface', () => {
    render(createElement(StrictMode, null, createElement(SwarmFleet, { data: DATA })));
    expect(made.length).toBe(2);
    expect(made[0]!.dispose).toHaveBeenCalledTimes(1);
    expect(made[1]!.dispose).not.toHaveBeenCalled();
    expect(container.querySelectorAll('svg')).toHaveLength(1);
    expect(made[1]!.viz.state.machines.has('m1')).toBe(true);
  });

  it('data changes call setData; identical data does not', () => {
    render(createElement(SwarmFleet, { data: DATA }));
    const calls = made[0]!.setData.mock.calls.length;
    render(createElement(SwarmFleet, { data: DATA }));
    expect(made[0]!.setData.mock.calls.length).toBe(calls);
    const next: FleetData = { machines: [{ id: 'm2' }] };
    render(createElement(SwarmFleet, { data: next }));
    expect(made[0]!.setData).toHaveBeenLastCalledWith(next);
    expect([...made[0]!.viz.state.machines.keys()]).toEqual(['m2']);
  });

  it('options changes call setOptions; equal options do not', () => {
    render(createElement(SwarmFleet, { data: DATA, options: { motion: 'off' } }));
    expect(made[0]!.setOptions).not.toHaveBeenCalled();
    render(createElement(SwarmFleet, { data: DATA, options: { motion: 'off' } })); // new object, same content
    expect(made[0]!.setOptions).not.toHaveBeenCalled();
    render(createElement(SwarmFleet, { data: DATA, options: { motion: 'reduced' } }));
    expect(made[0]!.setOptions).toHaveBeenCalledTimes(1);
    expect((container.firstElementChild as HTMLElement).getAttribute('data-motion')).toBe('reduced');
  });

  it('reverts an option that disappears from options', () => {
    render(createElement(SwarmFleet, { data: DATA, options: { motion: 'off' } }));
    const host = container.firstElementChild as HTMLElement;
    expect(host.getAttribute('data-motion')).toBe('off');
    render(createElement(SwarmFleet, { data: DATA, options: {} }));
    expect(host.getAttribute('data-motion')).not.toBe('off');
    render(createElement(SwarmFleet, { data: DATA, options: { motion: 'off' } }));
    render(createElement(SwarmFleet, { data: DATA }));
    expect(host.getAttribute('data-motion')).not.toBe('off');
  });

  it('handle dispose is idempotent with unmount cleanup', () => {
    const ref = createRef<VizHandle<object>>();
    render(createElement(SwarmFleet, { data: DATA, ref }));
    act(() => ref.current?.dispose());
    act(() => root.unmount());
    expect(made[0]!.dispose).toHaveBeenCalledTimes(1);
    root = createRoot(container);
  });

  it('calls the latest onSelect and onHover from the scene', () => {
    const first = vi.fn();
    const second = vi.fn();
    const hover = vi.fn();
    render(createElement(SwarmFleet, { data: DATA, onSelect: first, onHover: hover }));
    render(createElement(SwarmFleet, { data: DATA, onSelect: second, onHover: hover }));
    const agent = container.querySelector('[data-key="agent:a1"]');
    agent?.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    agent?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith({ kind: 'agent', id: 'a1' });
    expect(hover).toHaveBeenCalledWith({ kind: 'agent', id: 'a1' });
    expect(made[0]!.setOptions).not.toHaveBeenCalled(); // handler changes never reconfigure the viz
  });

  it('exposes the VizHandle through ref', () => {
    const ref = createRef<VizHandle<object>>();
    render(createElement(SwarmFleet, { data: DATA, ref }));
    expect(ref.current?.state.machines.has('m1')).toBe(true);
    act(() => ref.current?.push({ type: 'agent-status', at: '2026-12-06T10:00:00Z', agentId: 'a1', status: 'busy' }));
    expect(ref.current?.state.agents.get('a1')?.status).toBe('busy');
  });

  it('merges className and style over the sized default', () => {
    render(createElement(SwarmFleet, { data: DATA, className: 'x', style: { height: 300 } }));
    const host = container.firstElementChild as HTMLElement;
    expect(host.className).toBe('svz x');
    expect(host.style.height).toBe('300px');
    expect(host.style.width).toBe('100%');
  });
});

describe('declarative children', () => {
  const tree = createElement(
    SwarmFleet,
    null,
    createElement(
      SwarmMachine,
      { id: 'm1', label: 'Alpha', form: 'tower', simulated: true },
      createElement(SwarmAgent, { id: 'a1', status: 'busy', provider: 'anthropic' }, createElement(SwarmAgent, { id: 'a2' })),
    ),
  );

  it('composeFleetData matches the element shape and keeps absent props absent', () => {
    const data = composeFleetData(tree.props.children as ReactNode);
    expect(data).toEqual({
      machines: [
        {
          id: 'm1',
          label: 'Alpha',
          form: 'tower',
          simulated: true,
          agents: [{ id: 'a1', status: 'busy', provider: 'anthropic', agents: [{ id: 'a2' }] }],
        },
      ],
    });
    expect(composeFleetData(null)).toBeUndefined();
    expect(composeFleetData(createElement(SwarmMachine, { id: 'x', label: undefined } as never))).toEqual({ machines: [{ id: 'x' }] });
  });

  it('renders state from children and updates on prop changes without re-applying equal data', () => {
    const build = (status: 'busy' | 'idle') =>
      createElement(
        SwarmFleet,
        null,
        createElement(SwarmMachine, { id: 'm1' }, createElement(SwarmAgent, { id: 'a1', status })),
      );
    render(build('busy'));
    expect(made[0]!.viz.state.agents.get('a1')?.status).toBe('busy');
    const calls = made[0]!.setData.mock.calls.length;
    render(build('busy'));
    expect(made[0]!.setData.mock.calls.length).toBe(calls);
    render(build('idle'));
    expect(made[0]!.viz.state.agents.get('a1')?.status).toBe('idle');
  });

  it('data wins over children', () => {
    render(
      createElement(SwarmFleet, { data: DATA }, createElement(SwarmMachine, { id: 'ignored' })),
    );
    expect([...made[0]!.viz.state.machines.keys()]).toEqual(['m1']);
  });
});

describe('SSR', () => {
  it('renders an empty sized host named by describe() when there is no window', async () => {
    const { renderToString } = await import('react-dom/server');
    vi.stubGlobal('window', undefined);
    try {
      const html = renderToString(createElement(SwarmFleet, { data: DATA }));
      expect(html).toContain('aria-label="');
      expect(html).toContain('role="group"');
      expect(html).toContain('width:100%');
      expect(html).not.toContain('<svg');
      expect(html).toContain('aria-label="Fleet: 1 machine');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
