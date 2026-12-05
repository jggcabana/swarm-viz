/**
 * Precomputed hatch lines for the stale body fill (SPEC §7: 45 degrees, 3 px
 * pitch, in the agent's own frame like lib.py's `svz-hatch-a` pattern). Display
 * lists have no clip paths, so each line is clipped to the rounded body here.
 */
import { f1 } from './common.js';

type P = readonly [number, number];

function roundedRectPolygon(x: number, y: number, w: number, h: number, r: number, steps = 6): P[] {
  const pts: P[] = [];
  const corners: [number, number, number][] = [
    [x + w - r, y + r, -90],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, 90],
    [x + r, y + r, 180],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = ((a0 + (90 * i) / steps) * Math.PI) / 180;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return pts;
}

/** Path data of the clipped hatch lines inside a rounded rect. */
export function hatchPath(x: number, y: number, w: number, h: number, r: number, pitch = 3): string {
  const poly = roundedRectPolygon(x, y, w, h, r);
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
  const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const edges = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    let nx = -(b[1] - a[1]);
    let ny = b[0] - a[0];
    if (nx * (cx - a[0]) + ny * (cy - a[1]) < 0) {
      nx = -nx;
      ny = -ny;
    }
    return { a, nx, ny };
  });
  const c = Math.SQRT1_2;
  const d: P = [-c, c]; // pattern x-axis (c, c) is the line normal; lines run "/"
  const segs: string[] = [];
  for (let m = -20; m <= 20; m++) {
    const p0: P = [c * pitch * m, c * pitch * m];
    let t0 = -1e3;
    let t1 = 1e3;
    let ok = true;
    for (const e of edges) {
      const num = e.nx * (p0[0] - e.a[0]) + e.ny * (p0[1] - e.a[1]);
      const den = e.nx * d[0] + e.ny * d[1];
      if (Math.abs(den) < 1e-9) {
        if (num < 0) ok = false;
      } else if (den > 0) t0 = Math.max(t0, -num / den);
      else t1 = Math.min(t1, -num / den);
    }
    if (!ok || t1 - t0 < 0.5) continue;
    segs.push(
      `M${f1(p0[0] + t0 * d[0])} ${f1(p0[1] + t0 * d[1])}L${f1(p0[0] + t1 * d[0])} ${f1(p0[1] + t1 * d[1])}`,
    );
  }
  return segs.join('');
}
