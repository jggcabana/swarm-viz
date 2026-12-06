import { describe, expect, it } from 'vitest';
import { DEFAULT_MOTION_TOKENS, parseMotionTokens } from './motion-tokens.js';

// @types/node is not a dependency of core; reach fs through the runtime instead.
interface NodeProc {
  cwd(): string;
  getBuiltinModule(id: string): unknown;
}
const proc = (globalThis as unknown as { process: NodeProc }).process;
const fs = proc.getBuiltinModule('node:fs') as {
  existsSync(p: string): boolean;
  readFileSync(p: string, enc: string): string;
};
const pathMod = proc.getBuiltinModule('node:path') as { resolve(...p: string[]): string };

const rel = 'docs/design/swarmviz/tokens.css';
const file = [rel, `../../${rel}`].map((p) => pathMod.resolve(proc.cwd(), p)).find((p) => fs.existsSync(p)) ?? rel;
const css = fs.readFileSync(file, 'utf8');
const read = (name: string): string => {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(css);
  return m?.[1]?.trim() ?? '';
};

describe('motion tokens', () => {
  it('defaults equal tokens.css', () => {
    expect(read('--svz-dur-xfade')).toBe('160ms');
    expect(parseMotionTokens(read)).toEqual(DEFAULT_MOTION_TOKENS);
  });
  it('reads units and falls back per field', () => {
    const t = parseMotionTokens((n) =>
      n === '--svz-dur-hop' ? '0.5s' : n === '--svz-dur-fade' ? 'bogus' : n === '--svz-ease-travel' ? 'cubic-bezier(.1,.2,.3,.4)' : '',
    );
    expect(t.hop).toBe(500);
    expect(t.fade).toBe(DEFAULT_MOTION_TOKENS.fade);
    expect(t.easeTravel).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(t.easeSettle).toEqual(DEFAULT_MOTION_TOKENS.easeSettle);
  });
  it('blank reader gives defaults', () => {
    expect(parseMotionTokens(() => '')).toEqual(DEFAULT_MOTION_TOKENS);
  });
});
