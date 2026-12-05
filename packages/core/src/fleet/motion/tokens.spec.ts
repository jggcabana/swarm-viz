import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_MOTION_TOKENS, parseMotionTokens } from './tokens.js';

const rel = 'docs/design/swarmviz/tokens.css';
const path = [rel, `../../${rel}`].map((p) => resolve(process.cwd(), p)).find((p) => existsSync(p)) ?? rel;
const css = readFileSync(path, 'utf8');
const read = (name: string): string => {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(css);
  return m?.[1]?.trim() ?? '';
};

describe('motion tokens', () => {
  it('defaults equal tokens.css', () => {
    expect(parseMotionTokens(read)).toEqual(DEFAULT_MOTION_TOKENS);
    expect(read('--svz-dur-xfade')).toBe('160ms');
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
