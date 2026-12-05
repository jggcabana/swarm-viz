import { describe, expect, it } from 'vitest';
import { bezier, linear } from './ease.js';
import { DEFAULT_MOTION_TOKENS as T } from './tokens.js';

const pins: [string, readonly [number, number, number, number], number][] = [
  ['travel', T.easeTravel, 0],
  ['settle', T.easeSettle, 0],
  ['fade', T.easeFade, 0],
  ['breathe', T.easeBreathe, 0.5],
];

// Independent reference: solve x(s)=t by plain bisection, return y(s).
function ref(p: readonly number[], t: number): number {
  const [x1, y1, x2, y2] = p as [number, number, number, number];
  const f = (a: number, b: number, s: number): number => 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s * s * b + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 80; i++) {
    const m = (lo + hi) / 2;
    if (f(x1, x2, m) < t) lo = m;
    else hi = m;
  }
  return f(y1, y2, (lo + hi) / 2);
}

describe('ease', () => {
  it('linear clamps', () => {
    expect(linear(-1)).toBe(0);
    expect(linear(0.3)).toBe(0.3);
    expect(linear(2)).toBe(1);
  });
  it('pins known sample values', () => {
    expect(bezier(T.easeBreathe)(0.5)).toBeCloseTo(0.5, 3);
    expect(bezier(T.easeSettle)(0.25)).toBeGreaterThan(0.5); // fast start
    expect(bezier(T.easeFade)(0.5)).toBeLessThan(0.5); // slow start
  });
  it.each(pins)('%s matches bisection reference within 1e-3', (_n, pts) => {
    const e = bezier(pts);
    for (let i = 0; i <= 20; i++) expect(Math.abs(e(i / 20) - ref(pts, i / 20))).toBeLessThan(1e-3);
  });
  it.each(pins)('%s exact at ends and monotonic', (_n, pts) => {
    const e = bezier(pts);
    expect(e(0)).toBe(0);
    expect(e(1)).toBe(1);
    let prev = 0;
    for (let i = 1; i <= 100; i++) {
      const v = e(i / 100);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = v;
    }
  });
});
