// @vitest-environment jsdom
import { act, createElement } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SwarmFleet, SwarmMachine } from './index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;
const render = (node: ReactNode) => act(() => root.render(node));
const name = () => (container.firstElementChild as HTMLElement).getAttribute('aria-label');

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('<SwarmFleet> honest accessible name', () => {
  it('reads "waiting for data" with no data or children; "no machines" only after children existed and were removed', () => {
    render(createElement(SwarmFleet));
    expect(name()).toBe('Fleet: waiting for data.');
    render(createElement(SwarmFleet, null, createElement(SwarmMachine, { id: 'den' })));
    expect(name()).toMatch(/^Fleet: 1 machine/);
    render(createElement(SwarmFleet));
    expect(name()).toBe('Fleet: no machines.');
  });

  it('SSR with no data names the host "waiting for data", never "no machines"', async () => {
    const { renderToString } = await import('react-dom/server');
    vi.stubGlobal('window', undefined);
    try {
      const html = renderToString(createElement(SwarmFleet));
      expect(html).toContain('aria-label="Fleet: waiting for data."');
      expect(html).not.toContain('no machines');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
