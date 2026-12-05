import { describe, expect, it } from 'vitest';

type Fs = { readFileSync: (path: string, enc: string) => string };
type Path = { resolve: (...parts: string[]) => string; dirname: (p: string) => string };
type Url = { fileURLToPath: (url: string) => string };
// @ts-expect-error no Node typings in this package
const fs = (await import('node:fs')) as Fs;
// @ts-expect-error no Node typings in this package
const path = (await import('node:path')) as Path;
// @ts-expect-error no Node typings in this package
const url = (await import('node:url')) as Url;

const css = fs.readFileSync(path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../styles.css'), 'utf8');

describe('styles.css busy loop (SPEC §12.5)', () => {
  it('breathes 0 -> -1.4px -> 0 over --svz-dur-busy with --svz-ease-breathe', () => {
    expect(css).toMatch(/@keyframes svz-breathe[\s\S]*translateY\(0\)[\s\S]*translateY\(-1\.4px\)/);
    expect(css).toMatch(/\.svz-busy\s*\{[^}]*animation:[^;]*var\(--svz-dur-busy[^;]*var\(--svz-ease-breathe[^;]*infinite/);
  });
  it('is disabled under prefers-reduced-motion and data-motion reduced|off', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.svz-busy\s*\{\s*animation: none/);
    expect(css).toMatch(/\[data-motion='reduced'\] \.svz-busy,\s*\[data-motion='off'\] \.svz-busy\s*\{\s*animation: none/);
  });
});
