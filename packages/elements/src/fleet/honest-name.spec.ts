// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { defineSwarmVizElements } from './define.js';

beforeAll(() => defineSwarmVizElements());
afterEach(() => {
  document.body.innerHTML = '';
});

const settle = () => new Promise<void>((r) => setTimeout(r, 0));

describe('<svz-fleet> honest accessible name', () => {
  it('reads "waiting for data" with no children, then names the fleet once a machine child is added', async () => {
    const el = document.createElement('svz-fleet');
    document.body.append(el);
    expect(el.getAttribute('aria-label')).toBe('Fleet: waiting for data.');
    expect(el.getAttribute('aria-label')).not.toMatch(/no machines/);
    const m = document.createElement('svz-machine');
    m.setAttribute('id', 'den');
    el.append(m);
    await settle();
    expect(el.getAttribute('aria-label')).toMatch(/^Fleet: 1 machine/);
  });
});
