/**
 * Shared helpers for the world glyph builders (SPEC §2, ported from
 * docs/design/swarmviz/geometry/lib.py). Pure: no DOM, no clock, no randomness.
 */

/** A screen point in px. */
export interface Pt {
  sx: number;
  sy: number;
}

/** A point on the ground plane, in iso units (u). */
export interface GroundPt {
  x: number;
  y: number;
}

/**
 * Iso projection (SPEC §2): screenX = ox + (x - y) * S, screenY = oy + (x + y) * S / 2 - z * S.
 * Builders take this as a parameter so they do not depend on the layout code.
 */
export type Project = (x: number, y: number, z?: number) => Pt;

/** lib.py `f`: one decimal place, so coordinates compare byte for byte with the reference. */
export const r1 = (v: number): number => {
  const r = Math.round(v * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
};

/** `M x y L x y ...` with lib.py rounding. */
export function pathOf(points: readonly Pt[], close = false): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${r1(p.sx)} ${r1(p.sy)}`).join(' ') + (close ? ' Z' : '');
}

export const flat = (points: readonly Pt[]): number[] => points.flatMap((p) => [r1(p.sx), r1(p.sy)]);

/** Machine states that change how the world is drawn (SPEC §5). */
export type MachineVisualState = 'online' | 'stale' | 'offline' | 'unknown';
/** Label variants: the four machine states plus the Commander hub. */
export type LabelState = MachineVisualState | 'hub';

function orientation(poly: readonly Pt[]): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    area += a.sx * b.sy - b.sx * a.sy;
  }
  return area >= 0 ? 1 : -1;
}

/**
 * Clip an infinite line (point q, direction d) to a convex polygon.
 * Returns the two end points, or null when the line misses it.
 */
export function clipLineToConvex(q: Pt, d: Pt, poly: readonly Pt[]): [Pt, Pt] | null {
  const sign = orientation(poly);
  let t0 = -Infinity;
  let t1 = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const ex = b.sx - a.sx;
    const ey = b.sy - a.sy;
    const c0 = (ex * (q.sy - a.sy) - ey * (q.sx - a.sx)) * sign;
    const cd = (ex * d.sy - ey * d.sx) * sign;
    if (Math.abs(cd) < 1e-9) {
      if (c0 < 0) return null;
    } else {
      const t = -c0 / cd;
      if (cd > 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
  }
  if (!(t0 < t1)) return null;
  return [
    { sx: q.sx + d.sx * t0, sy: q.sy + d.sy * t0 },
    { sx: q.sx + d.sx * t1, sy: q.sy + d.sy * t1 },
  ];
}

/** True when p lies inside the convex polygon, at least `inset` px from every edge. */
export function insideConvex(p: Pt, poly: readonly Pt[], inset = 0): boolean {
  const sign = orientation(poly);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const len = Math.hypot(b.sx - a.sx, b.sy - a.sy) || 1;
    const dist = (((b.sx - a.sx) * (p.sy - a.sy) - (b.sy - a.sy) * (p.sx - a.sx)) * sign) / len;
    if (dist < inset) return false;
  }
  return true;
}
