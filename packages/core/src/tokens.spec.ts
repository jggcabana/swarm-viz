import { describe, expect, it } from 'vitest';

// The package compiles with `types: []`, so Node modules are loaded untyped. CSS `?raw` imports come back empty under vitest.
type Fs = { readFileSync: (path: string) => Uint8Array };
type Path = { resolve: (...parts: string[]) => string; dirname: (p: string) => string };
type Url = { fileURLToPath: (url: string) => string };
// @ts-expect-error no Node typings in this package
const fs = (await import('node:fs')) as Fs;
// @ts-expect-error no Node typings in this package
const path = (await import('node:path')) as Path;
// @ts-expect-error no Node typings in this package
const url = (await import('node:url')) as Url;

describe('tokens.css', () => {
  it('packages/core/tokens.css is byte-identical to the design handoff copy', () => {
    const here = path.dirname(url.fileURLToPath(import.meta.url));
    const packaged = fs.readFileSync(path.resolve(here, '../tokens.css'));
    const source = fs.readFileSync(path.resolve(here, '../../../docs/design/swarmviz/tokens.css'));
    expect(packaged.length).toBeGreaterThan(0);
    expect(packaged.length).toBe(source.length);
    expect(packaged.every((b, i) => b === source[i])).toBe(true);
  });
});
