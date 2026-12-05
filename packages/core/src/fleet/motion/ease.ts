/** Pure easing (SPEC §12, tokens.css). No DOM, no clock. */
export type Easing = (t: number) => number;
export type BezierPoints = readonly [number, number, number, number];

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

export const linear: Easing = (t) => clamp01(t);

/** CSS cubic-bezier(x1, y1, x2, y2): Newton steps, bisection fallback; exact at 0 and 1. */
export function bezier([x1, y1, x2, y2]: BezierPoints): Easing {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const X = (s: number): number => ((ax * s + bx) * s + cx) * s;
  const Y = (s: number): number => ((ay * s + by) * s + cy) * s;
  const dX = (s: number): number => (3 * ax * s + 2 * bx) * s + cx;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const err = X(s) - t;
      if (Math.abs(err) < 1e-7) return Y(s);
      const d = dX(s);
      if (Math.abs(d) < 1e-6) break;
      s -= err / d;
    }
    let lo = 0;
    let hi = 1;
    s = t;
    for (let i = 0; i < 60; i++) {
      const x = X(s);
      if (Math.abs(x - t) < 1e-9) break;
      if (x < t) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return Y(s);
  };
}
