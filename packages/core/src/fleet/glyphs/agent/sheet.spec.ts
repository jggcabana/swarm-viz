// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildSheet } from './sheet.js';

/** tokens.css via Node's fs (the package has no @types/node; the spec runs under Node). */
function tokensCss(): string {
  const proc = (globalThis as unknown as { process: { getBuiltinModule(id: string): { readFileSync(u: URL, enc: string): string } } }).process;
  return proc.getBuiltinModule('node:fs').readFileSync(new URL('../../../../tokens.css', import.meta.url), 'utf8');
}

describe('contact sheet', () => {
  for (const theme of ['dark', 'light'] as const) {
    it(`builds a well-formed ${theme} sheet covering every part`, async () => {
      const svg = buildSheet(theme, tokensCss());
      expect(svg.startsWith('<svg ')).toBe(true);
      expect(svg).toContain(`class="svz svz-${theme}"`);
      for (const word of ['awaiting-approval', 'stalled', 'monogram', 'PAN-101', '+12', '+? (count unknown)', 'class="svz-busy"']) {
        expect(svg).toContain(word);
      }
      expect((svg.match(/<g[ >]/g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length);
      expect(svg.replace(/<style>[\s\S]*?<\/style>/, '')).not.toMatch(/(fill|stroke)="#/);
      // The committed sheet is the file snapshot: `vitest -u` regenerates docs/handoffs/SVZ-003-sheet-*.svg.
      await expect(svg).toMatchFileSnapshot(`../../../../../../docs/handoffs/SVZ-003-sheet-${theme}.svg`);
    });
  }
});
