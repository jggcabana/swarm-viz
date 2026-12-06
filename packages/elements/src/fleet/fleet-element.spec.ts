import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FleetData } from '@swarmviz/core';
import { defineSwarmVizElements } from './define.js';
import { optionsFromAttributes } from './fleet-element.js';
import type { SvzFleetElement } from './fleet-element.js';

const DATA: FleetData = {
  machines: [{ id: 'm1', label: 'Alpha', status: 'online', agents: [{ id: 'a1', label: 'Ctl', status: 'idle' }] }],
};

const flush = () => new Promise<void>((r) => queueMicrotask(r));

const make = (html = ''): SvzFleetElement => {
  const el = document.createElement('svz-fleet') as SvzFleetElement;
  el.innerHTML = html;
  return el;
};

beforeAll(() => defineSwarmVizElements());
afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('defineSwarmVizElements', () => {
  it('is idempotent', () => {
    expect(() => {
      defineSwarmVizElements();
      defineSwarmVizElements();
    }).not.toThrow();
    expect(customElements.get('svz-fleet')).toBeDefined();
    expect(customElements.get('svz-machine')).toBeDefined();
    expect(customElements.get('svz-agent')).toBeDefined();
  });
});

describe('<svz-fleet> lifecycle', () => {
  it('creates the scene on connect and removes its surface on disconnect', () => {
    const el = make();
    el.data = DATA;
    document.body.append(el);
    expect(el.querySelector('svg')).not.toBeNull();
    expect(el.classList.contains('svz')).toBe(true);
    expect(el.getAttribute('aria-label')).toBeTruthy();
    expect(el.state.machines.has('m1')).toBe(true);
    el.remove();
    expect(el.querySelector('svg')).toBeNull();
    expect(el.classList.contains('svz')).toBe(false);
    expect(el.hasAttribute('aria-label')).toBe(false);
  });

  it('keeps a host-supplied svz class', () => {
    const el = make();
    el.className = 'svz';
    document.body.append(el);
    el.remove();
    expect(el.classList.contains('svz')).toBe(true);
  });

  it('disconnects its observer on disconnect and releases document listeners', () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');
    const el = make();
    document.body.append(el);
    const before = disconnect.mock.calls.length;
    el.remove();
    expect(disconnect.mock.calls.length).toBeGreaterThan(before);
    for (const [type, fn] of added.mock.calls) {
      expect(removed.mock.calls.some(([t, f]) => t === type && f === fn)).toBe(true);
    }
  });

  it('survives reconnecting with a fresh scene', () => {
    const el = make();
    el.data = DATA;
    document.body.append(el);
    el.remove();
    document.body.append(el);
    expect(el.querySelectorAll('svg')).toHaveLength(1);
    expect(el.state.machines.has('m1')).toBe(true);
  });

  it('does not refresh declarative data after disconnect', async () => {
    const el = make('<svz-machine id="m1"></svz-machine>');
    document.body.append(el);
    el.append(document.createElement('svz-machine'));
    el.remove();
    await flush();
    expect(el.querySelector('svg')).toBeNull();
  });
});

describe('<svz-fleet> options', () => {
  it('maps attributes into options', () => {
    const el = make();
    el.setAttribute('motion', 'off');
    el.setAttribute('max-fps', '12');
    el.setAttribute('labels', 'false');
    el.setAttribute('stale-after-ms', '5000');
    el.setAttribute('marks', 'ascii');
    expect(optionsFromAttributes(el)).toEqual({
      motion: 'off',
      maxFps: 12,
      labels: false,
      staleAfterMs: 5000,
      marks: 'ascii',
    });
    el.setAttribute('labels', '');
    expect(optionsFromAttributes(el).labels).toBe(true);
    el.setAttribute('hub', 'hide');
    expect(optionsFromAttributes(el).hub).toBe('hide');
    el.setAttribute('hub', 'gone');
    expect(optionsFromAttributes(el).hub).toBeUndefined();
    el.removeAttribute('hub');
    document.body.append(el);
    expect(el.getAttribute('data-motion')).toBe('off');
  });

  it('contributes nothing for absent or invalid attributes', () => {
    const el = make();
    expect(optionsFromAttributes(el)).toEqual({});
    el.setAttribute('motion', 'sideways');
    el.setAttribute('max-fps', '0');
    el.setAttribute('stale-after-ms', 'soon');
    el.setAttribute('marks', 'emoji');
    expect(optionsFromAttributes(el)).toEqual({});
  });

  it('applies later attribute changes and reverts removed ones', () => {
    const el = make();
    document.body.append(el);
    el.setAttribute('motion', 'off');
    expect(el.getAttribute('data-motion')).toBe('off');
    el.removeAttribute('motion');
    expect(el.getAttribute('data-motion')).not.toBe('off');
  });

  it('lets attributes override the options property for the same key', () => {
    const el = make();
    el.options = { motion: 'full' };
    el.setAttribute('motion', 'off');
    document.body.append(el);
    expect(el.getAttribute('data-motion')).toBe('off');
    el.removeAttribute('motion');
    expect(el.getAttribute('data-motion')).toBe('full');
  });
});

describe('<svz-fleet> data and events', () => {
  it('setting data replaces state without events', () => {
    const el = make();
    document.body.append(el);
    expect(el.state.machines.size).toBe(0);
    el.data = DATA;
    expect(el.state.machines.has('m1')).toBe(true);
  });

  it('push reduces events; events pushed before connect apply after the initial data', () => {
    const el = make();
    el.data = DATA;
    el.push({ type: 'agent-status', at: '2026-12-06T10:00:00Z', agentId: 'a1', status: 'busy' });
    document.body.append(el);
    expect(el.state.agents.get('a1')?.status).toBe('busy');
    el.push({ type: 'agent-status', at: '2026-12-06T10:00:01Z', agentId: 'a1', status: 'failed' });
    expect(el.state.agents.get('a1')?.status).toBe('failed');
  });

  it('dispatches bubbling, composed svz-select and svz-hover with the entity ref, and calls the user callbacks', () => {
    const onSelect = vi.fn();
    const onHover = vi.fn();
    const el = make();
    el.options = { onSelect, onHover };
    el.data = DATA;
    document.body.append(el);
    const seen: CustomEvent[] = [];
    document.body.addEventListener('svz-select', (e) => seen.push(e as CustomEvent));
    document.body.addEventListener('svz-hover', (e) => seen.push(e as CustomEvent));
    const agent = el.querySelector('[data-key="agent:a1"]');
    expect(agent).not.toBeNull();
    agent?.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    agent?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const ref = { kind: 'agent', id: 'a1' };
    expect(seen.map((e) => e.type)).toEqual(['svz-hover', 'svz-select']);
    for (const e of seen) {
      expect(e.detail).toEqual(ref);
      expect(e.bubbles).toBe(true);
      expect(e.composed).toBe(true);
    }
    expect(onHover).toHaveBeenCalledWith(ref);
    expect(onSelect).toHaveBeenCalledWith(ref);
  });
});
