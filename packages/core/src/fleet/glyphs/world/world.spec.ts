import { describe, expect, it } from 'vitest';
import { toSvgMarkup } from '../../../display/serialize.js';
import type { DisplayItem } from '../../../display/types.js';
import { buildContactSheet } from './contactSheet.js';
import { box, dotGrid, hatchLines } from './box.js';
import { groundDots } from './ground.js';
import { dish, hub, hubLabel } from './hub.js';
import { machineGlyph, machineLabel } from './label.js';
import { machine } from './machine.js';
import { road, walkerTrail } from './road.js';
import { insideConvex, type Project } from './shared.js';

/** SPEC §2 projection at S = 48, origin (0, 0). Expected numbers below come from lib.py `Iso(0, 0, 48)`. */
const S = 48;
const project: Project = (x, y, z = 0) => ({ sx: (x - y) * S, sy: ((x + y) * S) / 2 - z * S });

const poly = (it: DisplayItem | undefined): readonly number[] => {
  if (!it || (it.kind !== 'polygon' && it.kind !== 'polyline')) throw new Error('expected polygon');
  return it.points;
};

describe('groundDots (SPEC §2)', () => {
  it('draws 1.6 px round dots in edge-2 at 70%, every 2 u', () => {
    const [dots] = groundDots({ x0: -100, y0: -100, x1: 100, y1: 100 }, project);
    expect(dots).toMatchObject({ kind: 'path', stroke: 'edge-2', width: 1.6, linecap: 'round', opacity: 0.7 });
    // lib.py Iso(0,0,48).dots(-100,-100,100,100): only the origin lies inside the 6 px margin, the next
    // dot (2, 0) is at screen (96, 48).
    expect((dots as { d: string }).d).toBe('M0 0h0');
    const wide = groundDots({ x0: -200, y0: -100, x1: 200, y1: 100 }, project)[0] as { d: string };
    expect(wide.d).toContain('M96 48h0');
    expect(wide.d).toContain('M-96 -48h0');
  });
  it('is empty when nothing falls in bounds', () => {
    expect(groundDots({ x0: 0, y0: 0, x1: 10, y1: 10 }, project)).toEqual([]);
  });
});

describe('machine forms (SPEC §5, lib.py FORMS)', () => {
  // lib.py machine(iso, 0, 0, form, 'online') at S = 48
  it('box: faces, lid rule and LED', () => {
    const m = machine(project, 0, 0, { form: 'box' });
    expect(m.size).toEqual({ w: 0.72, d: 0.72, h: 0.95 });
    expect(poly(m.list[0])).toEqual([-69.1, 0, 0, 34.6, 0, -11, -69.1, -45.6]); // left (y+)
    expect(poly(m.list[1])).toEqual([69.1, 0, 0, 34.6, 0, -11, 69.1, -45.6]); // right (x+)
    expect(poly(m.list[2])).toEqual([0, -80.2, 69.1, -45.6, 0, -11, -69.1, -45.6]); // top
    expect(m.list[3]).toMatchObject({ kind: 'path', d: 'M-69.1 -38.9 L0 -4.3 L69.1 -38.9', stroke: 'edge-2', opacity: 0.55 });
    // SPEC §5 LED (x + w - 0.24, y + d, 0.62 h): lib.py (-11.5, 0.5)
    expect(m.list[4]).toMatchObject({ kind: 'circle', cx: -11.5, cy: 0.5, r: 2.3, fill: 'state-success' });
  });
  it('tower: 3 vents on the right face and the tall silhouette', () => {
    const m = machine(project, 0, 0, { form: 'tower' });
    expect(m.size).toEqual({ w: 0.6, d: 0.6, h: 1.75 });
    expect(poly(m.list[2])).toEqual([0, -112.8, 57.6, -84, 0, -55.2, -57.6, -84]);
    const paths = m.list.filter((i) => i.kind === 'path') as { d: string }[];
    expect(paths.map((p) => p.d)).toEqual([
      'M-57.6 -77.3 L0 -48.5 L57.6 -77.3',
      'M44.6 -18.7 L25.9 -9.4',
      'M44.6 -24.5 L25.9 -15.1',
      'M44.6 -30.2 L25.9 -20.9',
    ]);
    expect(m.list.at(-1)).toMatchObject({ kind: 'circle', cx: -11.5, cy: -29 });
  });
  it('mini and slab dimensions and top faces', () => {
    const mini = machine(project, 0, 0, { form: 'mini' });
    expect(mini.size).toEqual({ w: 0.62, d: 0.62, h: 0.55 });
    expect(poly(mini.list[2])).toEqual([0, -56.2, 59.5, -26.4, 0, 3.4, -59.5, -26.4]);
    expect(mini.list[3]).toMatchObject({ d: 'M-59.5 -19.8 L0 10 L59.5 -19.8' });
    const slab = machine(project, 0, 0, { form: 'slab' });
    expect(slab.size).toEqual({ w: 0.86, d: 0.66, h: 0.3 });
    expect(poly(slab.list[2])).toEqual([-9.6, -50.9, 73, -9.6, 9.6, 22.1, -73, -19.2]);
    expect(slab.list[3]).toMatchObject({ d: 'M-73 -15.6 L9.6 25.7 L73 -6' });
    // lib.py puts the slab LED at 0.5 h (y 23.5); SPEC §5 says 0.62 h, which gives (-1.9, 21.8). SPEC wins.
    expect(slab.list[4]).toMatchObject({ kind: 'circle', cx: -1.9, cy: 21.8 });
  });
  it('scale multiplies the dimensions', () => {
    expect(machine(project, 0, 0, { form: 'box', scale: 0.82 }).size.h).toBeCloseTo(0.779, 3);
  });
});

describe('machine states (SPEC §5)', () => {
  const at = (state: 'online' | 'stale' | 'offline' | 'unknown', simulated = false) =>
    machine(project, 0, 0, { form: 'box', state, simulated });

  it('online: solid face tokens, 1 px edge-2 edges', () => {
    const [l, r, t] = at('online').list;
    expect(l).toMatchObject({ fill: 'face-left', stroke: 'edge-2', width: 1 });
    expect(r).toMatchObject({ fill: 'face-right', stroke: 'edge-2', width: 1 });
    expect(t).toMatchObject({ fill: 'face-top', stroke: 'edge-2', width: 1 });
  });
  it('stale: hatch lines at 55%, hollow warning LED', () => {
    const list = at('stale').list;
    const hatch = list.find((i) => i.kind === 'path' && i.stroke === 'state-warning') as { d: string; strokeOpacity: number };
    expect(hatch.strokeOpacity).toBe(0.55);
    expect(list.at(-1)).toMatchObject({ kind: 'circle', r: 2.3, stroke: 'state-warning', width: 1.3 });
    expect((list.at(-1) as { fill?: string }).fill).toBeUndefined();
  });
  it('stale hatch is clipped to the top face, 5 px pitch at -27 degrees', () => {
    const top = [0, -80.2, 69.1, -45.6, 0, -11, -69.1, -45.6];
    const face = [0, 2, 4, 6].map((i) => ({ sx: top[i]!, sy: top[i + 1]! }));
    const d = hatchLines(face);
    const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    expect(nums.length).toBeGreaterThan(40);
    const segs: [number, number, number, number][] = [];
    for (let i = 0; i < nums.length; i += 4) segs.push([nums[i]!, nums[i + 1]!, nums[i + 2]!, nums[i + 3]!]);
    for (const [x0, y0, x1, y1] of segs) {
      // ends sit on the face boundary (0.1 px rounding slack)
      expect(insideConvex({ sx: x0, sy: y0 }, face, -0.2)).toBe(true);
      expect(insideConvex({ sx: x1, sy: y1 }, face, -0.2)).toBe(true);
      // direction is the pattern's rotated vertical: (sin 27, cos 27)
      const len = Math.hypot(x1 - x0, y1 - y0);
      expect(Math.abs((x1 - x0) / len - Math.sin((27 * Math.PI) / 180))).toBeLessThan(0.05);
    }
    // adjacent lines are 5 px apart perpendicular to their direction
    const u = (s: number[]) => s[0]! * Math.cos((-27 * Math.PI) / 180) + s[1]! * Math.sin((-27 * Math.PI) / 180);
    expect(u(segs[1]!) - u(segs[0]!)).toBeCloseTo(5, 0);
  });
  it('offline: ground fill, ink-2 edges at 55%, dimmed lid, no LED', () => {
    const list = at('offline').list;
    for (const f of list.slice(0, 3)) {
      expect(f).toMatchObject({ fill: 'ground', stroke: 'ink-2', strokeOpacity: 0.55 });
    }
    expect(list[3]).toMatchObject({ kind: 'path', opacity: 0.25 });
    expect(list.some((i) => i.kind === 'circle')).toBe(false);
  });
  it('unknown: no fill, dashed 3/3 state-unknown, no lid, no LED', () => {
    const list = at('unknown').list;
    expect(list).toHaveLength(3);
    for (const f of list) {
      expect(f).toMatchObject({ stroke: 'state-unknown', dash: [3, 3] });
      expect((f as { fill?: string }).fill).toBeUndefined();
    }
  });
  it('simulated: dotted side faces and the SIMULATED tag, orthogonal to state', () => {
    for (const st of ['online', 'stale', 'offline', 'unknown'] as const) {
      const sim = at(st, true).list;
      const dots = sim.filter((i) => i.kind === 'path' && i.stroke === 'ink-2' && i.width === 1.4);
      expect(dots).toHaveLength(2);
      const tag = sim.at(-1) as { kind: string; transform: { tx: number; ty: number }; items: DisplayItem[] };
      expect(tag.kind).toBe('group');
      // lib.py: base point (-69.1, 0) shifted by (-4, -6)
      expect(tag.transform).toEqual({ tx: -73.1, ty: -6 });
      expect(tag.items[1]).toMatchObject({ text: 'SIMULATED', size: 7.5, letterSpacing: 0.12, font: 'mono' });
      expect(tag.items[0]).toMatchObject({ dash: [2, 2], rx: 1 });
      expect(at(st, false).list.some((i) => i.kind === 'group')).toBe(false);
    }
  });
  it('dot grid lies on the 4 px grid inside its face', () => {
    const face = [-69.1, 0, 0, 34.6, 0, -11, -69.1, -45.6].reduce<{ sx: number; sy: number }[]>((a, v, i, arr) => {
      if (i % 2 === 0) a.push({ sx: v, sy: arr[i + 1]! });
      return a;
    }, []);
    const pts = [...dotGrid(face).matchAll(/M(-?\d+) (-?\d+)h0/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
    expect(pts.length).toBeGreaterThan(100);
    for (const [x, y] of pts) {
      expect(Math.abs((x - 2) % 4)).toBe(0);
      expect(Math.abs((y - 2) % 4)).toBe(0);
      expect(insideConvex({ sx: x, sy: y }, face)).toBe(true);
    }
  });
  it('snapshots the stale simulated tower', () => {
    expect(toSvgMarkup(machine(project, 0, 0, { form: 'tower', state: 'stale', simulated: true }).list)).toMatchSnapshot();
  });
  it('snapshots every form in every state', () => {
    const out: Record<string, string> = {};
    for (const form of ['box', 'tower', 'mini', 'slab'] as const) {
      for (const state of ['online', 'stale', 'offline', 'unknown'] as const) {
        out[`${form}/${state}`] = toSvgMarkup(machine(project, 0, 0, { form, state }).list);
      }
    }
    expect(out).toMatchSnapshot();
  });
});

describe('box', () => {
  it('skips the lid for thin boxes and when asked', () => {
    expect(box(project, 0, 0, 1, 1, 0.2)).toHaveLength(3);
    expect(box(project, 0, 0, 1, 1, 1, { lid: false })).toHaveLength(3);
  });
});

describe('machine glyph and label (SPEC §5)', () => {
  it('glyph shapes match lib.py machine_glyph', () => {
    const g = (s: Parameters<typeof machineGlyph>[0]) => (machineGlyph(s, 10, 20)[0] as unknown as { items: DisplayItem[]; transform: unknown });
    expect(g('stale').transform).toEqual({ tx: 10, ty: 20 });
    expect(g('stale').items[0]).toMatchObject({ kind: 'circle', r: 3.8, stroke: 'state-warning' });
    expect(g('stale').items[1]).toMatchObject({ d: 'M0 -2 V0 L1.5 1' });
    expect(g('offline').items[0]).toMatchObject({ d: 'M-2.2 -2 A3 3 0 1 0 2.2 -2 M0 -3.8 V-.4', stroke: 'state-error' });
    expect(g('online').items[0]).toMatchObject({ r: 3.2, fill: 'state-success' });
    expect(g('unknown').items[0]).toMatchObject({ r: 3.8, dash: [2, 1.6], stroke: 'state-unknown' });
    expect(g('unknown').items[1]).toMatchObject({ text: '?' });
    expect(g('hub').items).toHaveLength(2);
  });
  it('label: name 19 px below the anchor, state line 14 px lower with its glyph', () => {
    const [name, meta] = machineLabel('den-tower', 'stale', 'stale · 6m', { sx: 100, sy: 50 });
    expect(name).toMatchObject({ kind: 'text', x: 100, y: 69, size: 11, weight: 500, anchor: 'middle', fill: 'ink', font: 'mono' });
    // meta: tw = 10 * 6 = 60; x0 = 100 - 36.5 = 63.5; glyph at (67.5, 79.5); text at (76.5, 83)
    const g = meta as unknown as { items: DisplayItem[] };
    expect(g.items[0]).toMatchObject({ transform: { tx: 67.5, ty: 79.5 } });
    expect(g.items[1]).toMatchObject({ text: 'stale · 6m', x: 76.5, y: 83, size: 10, fill: 'state-warning' });
  });
  it('label drops the state line when meta is empty', () => {
    expect(machineLabel('den', 'online', '', { sx: 0, sy: 0 })).toHaveLength(1);
  });
  it('hub label reads "hub · N roads" in ink-2 under the plinth corner', () => {
    const [name, meta] = hubLabel(project, 3);
    // front corner (1.1, 1.1, 0) -> (0, 52.8)
    expect(name).toMatchObject({ text: 'commander', x: 0, y: 71.8 });
    expect((meta as unknown as { items: DisplayItem[] }).items[1]).toMatchObject({ text: 'hub · 3 roads', fill: 'ink-2' });
  });
});

describe('hub (SPEC §4)', () => {
  const h = hub(project, 0, 0, 1);
  const paths = h.list.filter((i): i is Extract<DisplayItem, { kind: 'path' }> => i.kind === 'path');
  it('plinth tiers', () => {
    expect(poly(h.list[0])).toEqual([-105.6, 0, 0, 52.8, 0, 37.4, -105.6, -15.4]);
    expect(poly(h.list[2])).toEqual([0, -68.2, 105.6, -15.4, 0, 37.4, -105.6, -15.4]);
    expect(poly(h.list[3])).toEqual([-74.9, -15.4, 0, 22.1, 0, 10.6, -74.9, -26.9]);
    expect(h.size.h).toBeCloseTo(0.56 + 2.2 + 0.3, 6);
  });
  it('mast: 6 square rings, legs 1.4 px, back faces at 38%, mast tip', () => {
    const rings = paths.find((p) => p.d.startsWith('M0 -41.3 L28.8 -26.9 L0 -12.5'))!;
    expect(rings.d.match(/Z/g)).toHaveLength(6); // 5 sections
    expect(rings.d).toContain('M0 -135.8 L6.7 -132.5 L0 -129.1 L-6.7 -132.5 Z');
    const legs = paths.find((p) => p.width === 1.4)!;
    expect(legs.d).toBe('M0 -41.3 L0 -135.8 M28.8 -26.9 L6.7 -132.5 M0 -12.5 L0 -129.1 M-28.8 -26.9 L-6.7 -132.5');
    const back = paths.find((p) => p.opacity === 0.38)!;
    expect(back.d.startsWith('M0 -41.3 L24.4 -48 M28.8 -26.9 L0 -60.2')).toBe(true);
    expect(paths.some((p) => p.d === 'M0 -132.5 L0 -146.9')).toBe(true); // tip, z 2.76 -> 3.06
  });
  it('beacon: ink dot r = max(2.2 px, 0.075 u), ring at 2.1x, static', () => {
    expect(h.list).toContainEqual({ kind: 'circle', cx: 0, cy: -146.9, r: 3.6, fill: 'ink' });
    expect(h.list).toContainEqual({ kind: 'circle', cx: 0, cy: -146.9, r: 7.6, stroke: 'ink-2', width: 1 });
    // at k = 0.55 the 0.075 u radius is 1.98 px, so the 2.2 px floor wins
    const k = hub(project, 0, 0, 0.55).list.filter((i) => i.kind === 'circle' && i.fill === 'ink');
    expect(k.map((c) => (c as { r: number }).r)).toContain(2.2);
  });
  it('big dish and small dish', () => {
    const big = h.list.at(-3) as unknown as { transform: unknown; items: DisplayItem[] };
    expect(big.transform).toEqual({ tx: -34.6, ty: -46.1, rotate: -38 });
    expect(big.items[0]).toMatchObject({ rx: 24, ry: 10.1, fill: 'face-top', stroke: 'ink-2' });
    expect(big.items[1]).toMatchObject({ cy: 1.4, rx: 14.9, ry: 5.3, fill: 'face-right' });
    expect(h.list.at(-2)).toMatchObject({ d: 'M-34.6 -46.1 L-47.1 -62.2' });
    expect(h.list.at(-1)).toMatchObject({ kind: 'circle', cx: -47.1, cy: -62.2, r: 2.2, fill: 'ink' });
    const small = h.list.find((i) => i.kind === 'group' && i.transform?.tx === 9.1) as unknown as { transform: unknown; items: DisplayItem[] };
    expect(small.transform).toEqual({ tx: 9.1, ty: -88.3, rotate: 75 });
    expect(small.items[0]).toMatchObject({ rx: 11.5, ry: 4.8 });
  });
  it('dish is a pure function of its inputs', () => {
    expect(dish(1, 2, 10, -15)).toEqual(dish(1, 2, 10, -15));
  });
  it('snapshots the hub', () => {
    expect(toSvgMarkup(h.list)).toMatchSnapshot();
  });
});

describe('road (SPEC §6)', () => {
  it('dashed variant: ink-2 at 50%, 1.2 px, dash 6/5, starts inside the footprints', () => {
    // hub (1.1) to a machine at (6.5, -2.5); lib.py road(iso, 0, 0, 6.5, -2.5, 1.1, 0.72)
    const [r] = road(project, { x: 0, y: 0 }, { x: 6.5, y: -2.5 }, { r0: 1.1, r1: 0.72 });
    expect(r).toMatchObject({ kind: 'path', d: 'M70 15.6 L387.2 86.1', stroke: 'ink-2', width: 1.2, dash: [6, 5], opacity: 0.5 });
  });
  it('quiet variant: dash 1.2/5.5, round caps, 42%', () => {
    const [r] = road(project, { x: 0, y: 0 }, { x: 6.5, y: -2.5 }, { r0: 1.1, r1: 0.72, quiet: true });
    expect(r).toMatchObject({ d: 'M70 15.6 L387.2 86.1', dash: [1.2, 5.5], linecap: 'round', opacity: 0.42, width: 1.2 });
  });
  it('without footprints the road runs point to point; degenerate input draws nothing', () => {
    expect((road(project, { x: 0, y: 0 }, { x: 2, y: 0 })[0] as { d: string }).d).toBe('M0 0 L96 48');
    expect(road(project, { x: 1, y: 1 }, { x: 1, y: 1 })).toEqual([]);
  });
  it('walker trail: dotted, 1.4 px, round dots every 6 px', () => {
    const [t] = walkerTrail(project, [{ x: 0, y: 0 }, { x: 2, y: 0 }]);
    expect(t).toMatchObject({ d: 'M0 0 L96 48', stroke: 'ink-2', width: 1.4, dash: [0.1, 6], linecap: 'round' });
    expect(walkerTrail(project, [{ x: 0, y: 0 }])).toEqual([]);
  });
});

describe('paint is tokens only', () => {
  it('no hex or rgb colours anywhere in the output', () => {
    const all = [
      ...machine(project, 0, 0, { state: 'stale', simulated: true }).list,
      ...hub(project).list,
      ...road(project, { x: 0, y: 0 }, { x: 3, y: 1 }),
      ...machineLabel('a', 'offline', 'offline · 2h', { sx: 0, sy: 0 }),
    ];
    expect(toSvgMarkup(all)).not.toMatch(/#[0-9a-f]{3,6}|rgb\(/i);
  });
});

describe('contact sheet', () => {
  it('is deterministic, themed and token-only', () => {
    const a = buildContactSheet('light', '/* css */');
    expect(a).toBe(buildContactSheet('light', '/* css */'));
    expect(a).toContain('svz-light');
    expect(a).toContain('SIMULATED');
    expect(a).not.toMatch(/#[0-9a-f]{6}/i);
  });
});
