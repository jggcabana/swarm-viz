// @vitest-environment node
import { describe, expect, it } from 'vitest';

describe('importing without a DOM', () => {
  it('does not throw and registers nothing', async () => {
    expect(typeof HTMLElement).toBe('undefined');
    const mod = await import('./index.js');
    expect(typeof mod.SvzFleetElement).toBe('function');
    expect(typeof mod.defineSwarmVizElements).toBe('function');
  });
});
