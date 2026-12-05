import type { DisplayItem } from '../../../display/types.js';
import { box } from './box.js';
import { machineLabel } from './label.js';
import { type Project, type Pt, pathOf, r1 } from './shared.js';

/** Stage scale in px per u, recovered from the projection (screenX = ox + (x - y) * S). */
export const scaleOf = (project: Project): number => project(1, 0).sx - project(0, 0).sx;

/** lib.py `dish`: a parabolic dish seen in iso. The rim ellipse's minor axis follows the dish normal (screen degrees). */
export function dish(cx: number, cy: number, r: number, normalDeg: number): DisplayItem[] {
  const rot = normalDeg + 90;
  const nx = Math.cos((normalDeg * Math.PI) / 180);
  const ny = Math.sin((normalDeg * Math.PI) / 180);
  const fx = cx + nx * r * 0.85;
  const fy = cy + ny * r * 0.85;
  return [
    {
      kind: 'group',
      transform: { tx: r1(cx), ty: r1(cy), rotate: r1(rot) },
      items: [
        { kind: 'ellipse', cx: 0, cy: 0, rx: r1(r), ry: r1(r * 0.42), fill: 'face-top', stroke: 'ink-2', width: 1.1 },
        { kind: 'ellipse', cx: 0, cy: r1(r * 0.06), rx: r1(r * 0.62), ry: r1(r * 0.22), fill: 'face-right', stroke: 'edge-2', width: 1 },
      ],
    },
    { kind: 'path', d: `M${r1(cx)} ${r1(cy)} L${r1(fx)} ${r1(fy)}`, stroke: 'ink-2', width: 1, linecap: 'round', linejoin: 'round' },
    { kind: 'circle', cx: r1(fx), cy: r1(fy), r: r1(Math.max(1.2, r * 0.09)), fill: 'ink' },
  ];
}

export interface HubGlyph {
  list: DisplayItem[];
  /** Plinth half-size and total height in u (lib.py returns the same triple). */
  size: { w: number; h: number };
}

/**
 * SPEC §4 Commander hub, lib.py `hub`: two plinth tiers, a 5-section lattice mast, mast tip, static
 * beacon, a big dish on the plinth and a small dish on the mast. `scale` is k (1 on the stage).
 */
export function hub(project: Project, x = 0, y = 0, scale = 1): HubGlyph {
  const k = scale;
  const P = project;
  const S = scaleOf(project);
  const w1 = 1.1 * k;
  const h1 = 0.32 * k;
  const w2 = 0.78 * k;
  const h2 = 0.56 * k;
  const list: DisplayItem[] = [
    ...box(P, x, y, w1, w1, h1, { lid: false }),
    ...box(P, x, y, w2, w2, h2, { lid: false, z0: h1 }),
  ];
  const mast = { stroke: 'ink-2', width: 1, linecap: 'round', linejoin: 'round' } as const;

  // big dish stem on the plinth, front-left
  const dx = x - 0.42 * k;
  const dy = y + 0.3 * k;
  const b0 = P(dx, dy, h2);
  const dc = P(dx, dy, h2 + 0.34 * k);
  list.push({ kind: 'path', d: pathOf([b0, dc]), ...mast });

  // lattice mast
  const z0 = h2;
  const z1 = h2 + 2.2 * k;
  const hb = 0.3 * k;
  const ht = 0.07 * k;
  const n = 5;
  const lv = Array.from({ length: n + 1 }, (_, i) => ({ z: z0 + ((z1 - z0) * i) / n, h: hb + ((ht - hb) * i) / n }));
  const corners = (hh: number): [number, number][] => [
    [x - hh, y - hh],
    [x + hh, y - hh],
    [x + hh, y + hh],
    [x - hh, y + hh],
  ];
  const back: string[] = [];
  const front: string[] = [];
  for (let s = 0; s < n; s++) {
    const a = lv[s]!;
    const b = lv[s + 1]!;
    const ca = corners(a.h);
    const cb = corners(b.h);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      // faces 1->2 (x+) and 2->3 (y+) face the viewer
      const tgt = i === 1 || i === 2 ? front : back;
      const A1 = P(ca[i]![0], ca[i]![1], a.z);
      const A2 = P(ca[j]![0], ca[j]![1], a.z);
      const B1 = P(cb[i]![0], cb[i]![1], b.z);
      const B2 = P(cb[j]![0], cb[j]![1], b.z);
      tgt.push(`${pathOf([A1, B2])} ${pathOf([A2, B1])}`);
    }
  }
  const rings = lv.map((l) => pathOf(corners(l.h).map(([cx, cy]) => P(cx, cy, l.z)), true));
  const legs = [0, 1, 2, 3].map((i) => pathOf([P(corners(hb)[i]![0], corners(hb)[i]![1], z0), P(corners(ht)[i]![0], corners(ht)[i]![1], z1)]));
  list.push({ kind: 'path', d: back.join(' '), ...mast, opacity: 0.38 });
  list.push({ kind: 'path', d: rings.join(' '), ...mast });
  list.push({ kind: 'path', d: legs.join(' '), ...mast, width: 1.4 });
  list.push({ kind: 'path', d: front.join(' '), ...mast });

  // small dish on the mast at 62% height, looking right
  const md = P(x + 0.12 * k, y + 0.05 * k, z0 + (z1 - z0) * 0.62);
  list.push(...dish(md.sx + 0.12 * S * k, md.sy, 0.24 * k * S, -15));

  // mast tip and static beacon
  const t0 = P(x, y, z1);
  const t1 = P(x, y, z1 + 0.3 * k);
  list.push({ kind: 'path', d: pathOf([t0, t1]), ...mast });
  const rr = Math.max(2.2, 0.075 * k * S);
  list.push({ kind: 'circle', cx: r1(t1.sx), cy: r1(t1.sy), r: r1(rr * 2.1), stroke: 'ink-2', width: 1 });
  list.push({ kind: 'circle', cx: r1(t1.sx), cy: r1(t1.sy), r: r1(rr), fill: 'ink' });

  list.push(...dish(dc.sx, dc.sy, 0.5 * k * S, -128));
  return { list, size: { w: w1, h: z1 + 0.3 * k } };
}

/** SPEC §4 label under the plinth's front corner: `commander` and `hub · N roads`. */
export function hubLabel(project: Project, roads: number, x = 0, y = 0, scale = 1): DisplayItem[] {
  const w = 1.1 * scale;
  const anchor: Pt = project(x + w, y + w, 0);
  return machineLabel('commander', 'hub', `hub · ${roads} ${roads === 1 ? 'road' : 'roads'}`, anchor);
}
