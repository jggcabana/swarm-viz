import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without declarations
import { PACKAGES, diff, generate, readReport } from './api-report.mjs';

describe('API report gate', () => {
  it.each(PACKAGES as string[])('@swarmviz/%s matches the committed api report', (pkg) => {
    const next: string = generate(pkg);
    const committed: string = readReport(pkg);
    if (next !== committed) {
      throw new Error(`api/${pkg}.api.md is out of date (run: node scripts/api-report.mjs --write)\n${diff(committed, next)}`);
    }
    expect(next).toContain(`# API report: @swarmviz/${pkg}`);
  }, 60_000);

  it('is deterministic and sorted', () => {
    const a: string = generate('relay');
    expect(generate('relay')).toBe(a);
    const names = [...a.matchAll(/^## (.+)$/gm)].map((m) => m[1] as string);
    expect(names.length).toBeGreaterThan(0);
    expect(names).toEqual([...names].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)));
  }, 60_000);

  it('names core symbols by kind and carries no absolute paths', () => {
    const core: string = generate('core');
    expect(core).toMatch(/## createViz\n\n```ts\nfunction createViz</);
    expect(core).toContain('## VizScene');
    expect(core).not.toMatch(/[A-Za-z]:[\\/]|\/Users\//);
  }, 60_000);
});
