import { describe, expect, it } from 'vitest';
import { HUB_HALF, HUB_HEIGHT, layoutFleet } from './layout.js';
import { project } from './iso.js';
import type { FleetLayout, LayoutView } from './layout.js';
import type { FleetState } from '../model/types.js';
import { SAMPLE_DESKTOP, SAMPLE_PHONE, SAMPLE_STALE, agent, machine, positionMap, richRing, sampleFleet, state } from './fixtures/sample.js';

const desktop: LayoutView = { width: 1440, height: 900, staleIds: SAMPLE_STALE, scale: 48, positions: positionMap(SAMPLE_DESKTOP) };
const phone: LayoutView = { width: 390, height: 844, staleIds: SAMPLE_STALE, scale: 24, positions: positionMap(SAMPLE_PHONE) };

/** Offset from the stage origin. */
const rel = (l: FleetLayout, p: { sx: number; sy: number }) => ({ sx: p.sx - l.origin.x, sy: p.sy - l.origin.y });
const mach = (l: FleetLayout, id: string) => l.machines.find((m) => m.id === id)!;

describe('layoutFleet: SPEC §3 desktop sample (S=48)', () => {
  const l = layoutFleet(sampleFleet(), desktop);

  it('den-tower: tower 0.6 x 0.6 x 1.75, anchor (7.1,-1.9,0) -> (432, 124.8)', () => {
    const m = mach(l, 'den-tower');
    expect([m.w, m.d, m.h]).toEqual([0.6, 0.6, 1.75]);
    expect(rel(l, m.anchor).sx).toBeCloseTo(432, 6);
    expect(rel(l, m.anchor).sy).toBeCloseTo(124.8, 6);
    expect(rel(l, m.nameAnchor).sy).toBeCloseTo(143.8, 6);
    expect(rel(l, m.stateAnchor).sy).toBeCloseTo(157.8, 6);
  });

  it('den-tower controller feet (6.66,-2.34,1.75) -> (432, 19.68), cluster and chip', () => {
    const m = mach(l, 'den-tower');
    const f = rel(l, m.controller!.feet);
    expect(f.sx).toBeCloseTo(432, 6);
    expect(f.sy).toBeCloseTo(19.68, 6);
    expect(m.subs.map((s) => [rel(l, s.feet).sx, rel(l, s.feet).sy])).toEqual([
      [413, 15.68],
      [451, 15.68],
      [397, 9.68],
    ].map(([a, b]) => [expect.closeTo(a!, 6), expect.closeTo(b!, 6)]));
    expect(m.subs[0]!.scale).toBeCloseTo(0.62, 9);
    expect(m.plus).toBeUndefined();
    expect(rel(l, m.chip!.at).sy).toBeCloseTo(-24.82, 6);
    expect(m.chip!.taskId).toBe('t1');
  });

  it('pending token slots (-4,6.5) and (5,6.5)', () => {
    const m = mach(l, 'den-tower');
    expect(m.pending).toHaveLength(1);
    expect(rel(l, m.pending[0]!.at).sx).toBeCloseTo(428, 6);
    expect(rel(l, m.pending[0]!.at).sy).toBeCloseTo(26.18, 6);
  });

  it('shelf-mini: mini anchor (-1.88,7.12,0) -> (-432, 125.76); feet (-432, 77.28)', () => {
    const m = mach(l, 'shelf-mini');
    expect(rel(l, m.anchor).sx).toBeCloseTo(-432, 6);
    expect(rel(l, m.anchor).sy).toBeCloseTo(125.76, 6);
    expect(rel(l, m.controller!.feet).sy).toBeCloseTo(77.28, 6);
    expect(m.subs).toHaveLength(2);
  });

  it('attic-laptop: slab anchor (-5.64,-3.84,0) -> (-86.4,-227.52); feet (-96,-270.72); stale and quiet', () => {
    const m = mach(l, 'attic-laptop');
    expect(rel(l, m.anchor).sx).toBeCloseTo(-86.4, 6);
    expect(rel(l, m.anchor).sy).toBeCloseTo(-227.52, 6);
    expect(rel(l, m.controller!.feet).sx).toBeCloseTo(-96, 6);
    expect(rel(l, m.controller!.feet).sy).toBeCloseTo(-270.72, 6);
    expect(m.stale).toBe(true);
    expect(m.quiet).toBe(true);
    expect(m.showStateLine).toBe(true);
  });

  it('roads end 0.05 u inside each footprint (lib.py road)', () => {
    const r = l.roads.find((x) => x.machineId === 'den-tower')!;
    expect(r.quiet).toBe(false);
    // u = (6.5,-2.5)/6.96419; m = 0.93335; s0 = 1.1/m - 0.05; s1 = 0.6/m - 0.05
    expect(r.from.x).toBeCloseTo(1.05337, 4);
    expect(r.from.y).toBeCloseTo(-0.40513, 4);
    expect(r.to.x).toBeCloseTo(5.94665, 4);
    expect(r.to.y).toBeCloseTo(-2.28718, 4);
    expect(l.roads.find((x) => x.machineId === 'attic-laptop')!.quiet).toBe(true);
    expect(l.hub!.roadCount).toBe(3);
  });

  it('painter order: roads first, then far-first by x + y with agents after their machine', () => {
    const o = l.order;
    expect(o.slice(0, 3).every((e) => e.kind === 'road')).toBe(true);
    const names = o.slice(3).filter((e) => e.kind === 'machine' || e.kind === 'hub').map((e) => (e.kind === 'hub' ? 'hub' : (e as { id: string }).id));
    // x+y: attic -11, hub 0, den 4, shelf 4 (tie by id)
    expect(names).toEqual(['attic-laptop', 'hub', 'den-tower', 'shelf-mini']);
    const iDen = o.findIndex((e) => e.kind === 'machine' && e.id === 'den-tower');
    expect(o[iDen + 1]).toEqual({ kind: 'agent', id: 'den-ctl' });
    expect(o[iDen + 5]).toEqual({ kind: 'pending', machineId: 'den-tower' });
    expect(l.labelOrder).toHaveLength(4);
    expect(l.layers).toEqual(['world', 'travellers', 'labels']);
  });
});

describe('layoutFleet: SPEC §3 phone sample (S=24)', () => {
  it('den (6,1.5): feet (6.16,1.66,1.75) -> (108, 51.84)', () => {
    const l = layoutFleet(sampleFleet(), phone);
    const f = rel(l, mach(l, 'den-tower').controller!.feet);
    expect(f.sx).toBeCloseTo(108, 6);
    expect(f.sy).toBeCloseTo(51.84, 6);
  });
});

describe('layoutFleet: ring, fit, density, hub', () => {
  const many = (n: number) => {
    const ms = Array.from({ length: n }, (_, i) => machine(`m${String(i).padStart(2, '0')}`, 'box', [], 'online'));
    return state(ms, []);
  };
  const view = { width: 1000, height: 700, staleIds: new Set<string>() };

  it('places machine i at -30 deg + i*360/N, R = clamp(2.2 + 0.65N, 6.5, 10), sorted by id', () => {
    const l = layoutFleet(many(4), view); // R = 6.5 (4.8 clamps up)
    const a = (i: number) => ((-30 + i * 90) * Math.PI) / 180;
    l.machines.forEach((m, i) => {
      expect(m.id).toBe(`m0${i}`);
      expect(m.x).toBeCloseTo(6.5 * Math.cos(a(i)), 9);
      expect(m.y).toBeCloseTo(6.5 * Math.sin(a(i)), 9);
    });
    expect(Math.hypot(layoutFleet(many(8), view).machines[0]!.x, layoutFleet(many(8), view).machines[0]!.y)).toBeCloseTo(7.4, 9);
    expect(Math.hypot(layoutFleet(many(20), view).machines[0]!.x, layoutFleet(many(20), view).machines[0]!.y)).toBeCloseTo(10, 9);
  });

  it('fits within the viewport with padding, capped at 48', () => {
    const big = layoutFleet(many(3), { width: 4000, height: 3000, staleIds: new Set() });
    expect(big.S).toBe(48);
    const small = layoutFleet(many(6), { width: 390, height: 600, staleIds: new Set() });
    expect(small.S).toBeLessThan(48);
    for (const m of small.machines) {
      expect(m.anchor.sx).toBeGreaterThanOrEqual(48);
      expect(m.anchor.sx).toBeLessThanOrEqual(390 - 48);
    }
  });

  it('density at 12+: machine 0.82, agent 0.8, online machines drop the state line', () => {
    const s = many(12);
    const l = layoutFleet(s, view);
    expect(l.machines[0]!.machineScale).toBe(0.82);
    expect(l.machines[0]!.agentScale).toBe(0.8);
    expect(l.machines[0]!.w).toBeCloseTo(0.72 * 0.82, 9);
    expect(l.machines[0]!.showStateLine).toBe(false);
    expect(layoutFleet(s, { ...view, staleIds: new Set(['m00']) }).machines[0]!.showStateLine).toBe(true);
    const few = layoutFleet(many(11), view);
    expect(few.machines[0]!.machineScale).toBe(1);
    expect(few.machines[0]!.showStateLine).toBe(true);
  });

  it('draws the hub for any machine or a COMMANDER_ID message; not for an empty fleet', () => {
    expect(layoutFleet(state([], []), view).hub).toBeUndefined();
    const msg = { id: 'x', from: 'commander', to: '*', kind: 'status' as const, sentAt: 1, acked: false };
    expect(layoutFleet(state([], [], [msg]), view).hub).toBeDefined();
    expect(layoutFleet(state([{ ...machine('c', 'box'), role: 'commander' as const }], []), view).hub).toBeUndefined();
    expect(layoutFleet(many(1), view).hub).toBeDefined();
  });

  it('collapses pending past the cap and sub-agents past 3 into +N / +?', () => {
    const msgs = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, from: 'commander', to: 'w', kind: 'work' as const, sentAt: i, acked: i === 3 }));
    const s = state(
      [machine('w', 'box', ['c'])],
      [
        agent('c', 'w', 'busy', { childIds: ['s1', 's2', 's3', 's4'], activeSubAgents: 6 }),
        ...['s1', 's2', 's3', 's4'].map((id) => agent(id, 'w', 'idle', { depth: 1, parentId: 'c' })),
      ],
      msgs,
    );
    const m = layoutFleet(s, view).machines[0]!;
    expect(m.pending.map((p) => p.messageId)).toEqual(['a', 'b']);
    expect(m.pendingMore!.count).toBe(1);
    expect(m.subs).toHaveLength(3);
    expect(m.plus!.count).toBe(3);
    const unk = state([machine('w', 'box', ['c'])], [agent('c', 'w', 'busy')]);
    expect(layoutFleet(unk, view).machines[0]!.plus!.count).toBeNull();
  });

  it('is pure: equal input gives deeply equal output', () => {
    const a = layoutFleet(sampleFleet(), desktop);
    const b = layoutFleet(sampleFleet(), desktop);
    expect(a).toEqual(b);
    expect(layoutFleet(many(7), view)).toEqual(layoutFleet(many(7), view));
  });
});

const LIMITS_PLAIN: Record<string, string[]> = {
  '375x812 n=5 S=16.0': ['chip-m2~m3', 'hub-plinth~chip-m1', 'cluster-m2~m3'],
  '375x812 n=6 S=15.6': ['chip-m2~m3', 'hub-plinth~chip-m1', 'hub-plinth~m4', 'hub-dish-big~m4', 'body-m0~m5', 'cluster-m0~m5', 'body-m1~hub', 'cluster-m1~hub', 'cluster-m2~m3', 'body-m3~chip-m2', 'body-m5~chip-m0'],
  '390x844 n=5 S=16.7': ['chip-m2~m3', 'hub-plinth~chip-m1'],
  '390x844 n=6 S=16.3': ['chip-m0~m5', 'chip-m2~m3', 'hub-plinth~chip-m1', 'hub-plinth~m4', 'hub-dish-big~m4', 'body-m0~m5', 'cluster-m0~m5', 'body-m1~hub', 'cluster-m1~hub', 'cluster-m2~m3', 'body-m5~chip-m0'],
  '390x640 n=5 S=16.7': ['chip-m2~m3', 'hub-plinth~chip-m1'],
  '390x640 n=6 S=16.3': ['chip-m0~m5', 'chip-m2~m3', 'hub-plinth~chip-m1', 'hub-plinth~m4', 'hub-dish-big~m4', 'body-m0~m5', 'cluster-m0~m5', 'body-m1~hub', 'cluster-m1~hub', 'cluster-m2~m3', 'body-m5~chip-m0'],
};
const LIMITS_RICH: Record<string, string[]> = {
  '375x812 n=5 S=16.0': ['chip-m2~m3', 'hub-plinth~chip-m1', 'cluster-m0~m4', 'body-m1~hub', 'cluster-m1~hub', 'cluster-m2~m3'],
  '375x812 n=6 S=15.6': ['chip-m2~m3', 'hub-plinth~chip-m1', 'hub-plinth~m4', 'hub-dish-big~m4', 'body-m0~m5', 'cluster-m0~m5', 'body-m1~hub', 'cluster-m1~hub', 'cluster-m2~m3', 'body-m3~chip-m2', 'body-m5~chip-m0'],
  '390x844 n=5 S=16.7': ['chip-m2~m3', 'hub-plinth~chip-m1', 'cluster-m0~m4', 'body-m1~hub', 'cluster-m1~hub'],
  '390x844 n=6 S=16.3': ['chip-m0~m5', 'chip-m2~m3', 'hub-plinth~chip-m1', 'hub-plinth~m4', 'hub-dish-big~m4', 'body-m0~m5', 'cluster-m0~m5', 'body-m1~hub', 'cluster-m1~hub', 'cluster-m2~m3', 'body-m5~chip-m0'],
  '390x640 n=5 S=16.7': ['chip-m2~m3', 'hub-plinth~chip-m1', 'cluster-m0~m4', 'body-m1~hub', 'cluster-m1~hub'],
  '390x640 n=6 S=16.3': ['chip-m0~m5', 'chip-m2~m3', 'hub-plinth~chip-m1', 'hub-plinth~m4', 'hub-dish-big~m4', 'body-m0~m5', 'cluster-m0~m5', 'body-m1~hub', 'cluster-m1~hub', 'cluster-m2~m3', 'body-m5~chip-m0'],
};

describe('layoutFleet: phone fit and label overlap (SPEC §3, §5, §10)', () => {
  const ring = (n: number) =>
    state(
      Array.from({ length: n }, (_, i) => machine(`m${i}`, (['box', 'tower', 'mini', 'slab'] as const)[i % 4]!, [`c${i}`])),
      Array.from({ length: n }, (_, i) => agent(`c${i}`, `m${i}`, 'busy', { task: { id: `t${i}`, ref: 'PAN-101', status: 'running' } })),
    );
  const fit = (w: number, h: number) => ({ width: w, height: h, staleIds: new Set<string>() });

  // SPEC phone S = 24 comes from hand-tuned fixture positions. The §3 ring floor R = 6.5 u makes the bounds about
  // 18 u wide, so S <= ~21.7 even at zero padding; 17 is the floor this fit must clear (was about 13).
  it('fits the three-machine ring near the SPEC phone scale at 390 and keeps 48 at 1440', () => {
    expect(layoutFleet(ring(3), fit(390, 844)).S).toBeGreaterThanOrEqual(17);
    expect(layoutFleet(ring(3), fit(1440, 900)).S).toBe(48);
  });

  interface Box {
    id: string;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }
  /**
   * Label and chip boxes from the real layout and fleet. Text widths: mono 11 name 6.6 px/char, mono 10 state
   * line 6 px/char plus a 12 px glyph, with 4 px slack each side. The state text is the widest the machine can
   * show: `stale · 59m` for stale machines, else its status word. chip.at is the chip centre (glyphs/agent/chip.ts
   * draws it centred on the origin; scene/draw.ts places it at chip.at).
   */
  const boxes = (l: FleetLayout, fs: FleetState, stale: ReadonlySet<string>): Box[] => {
    const out: Box[] = [];
    const label = (id: string, a: { sx: number; sy: number }, name: string, st: string): void => {
      const w = Math.max(name.length * 6.6, st.length * 6 + 12) + 8;
      out.push({ id, x0: a.sx - w / 2, x1: a.sx + w / 2, y0: a.sy - 8, y1: a.sy + 14 + 5 });
    };
    if (l.hub) label('hub', l.hub.nameAnchor, 'commander', `hub · ${l.hub.roadCount} roads`);
    for (const m of l.machines) {
      const ms = fs.machines.get(m.id)!;
      label(m.id, m.nameAnchor, ms.label, stale.has(m.id) ? 'stale · 59m' : ms.status);
      if (m.chip) {
        const ref = fs.agents.get(m.controller!.agentId)?.task?.ref ?? m.chip.taskId;
        const w = 22 + 5.75 * ref.length;
        out.push({ id: `chip-${m.id}`, x0: m.chip.at.sx - w / 2, x1: m.chip.at.sx + w / 2, y0: m.chip.at.sy - 7.5, y1: m.chip.at.sy + 7.5 });
      }
    }
    return out;
  };
  /**
   * Glyph-body boxes at the layout's S. Every extent is read from docs/design/swarmviz/geometry/lib.py (not measured
   * from the rendered glyph; boxes are bboxes of the shapes, so they are slightly larger than the ink):
   * - Machine (lib.py FORMS 543-548, machine() 551-566, box() 522): bbox of the footprint corners at z 0 and h.
   * - Hub (hub() 582-632): plinth 1.1 u square, 0.32 u tall (585); mast column tapering from corners +-0.3 u to
   *   +-0.07 u (screen half-width 2 x corner, 597), z 0.56 to 2.76 u (596); big dish r 0.5 u (594), small dish r
   *   0.24 u at z 1.92 (622-624); tip to z 3.06 plus a 6 px beacon ring (625-628, HUB_HEIGHT).
   * - Agent at scale k (agent() 442-518): selection ellipse rx 13 (452), mark tile top at -18 - 3.6 - 5.5 (503) and badge r 5.6 (506),
   *   so x +-13 and y -28 to +5 (ellipse ry 4.6) around the feet; sub-agents at k * 0.62 at the CLUSTER offsets.
   * - +N badge r 7 at PLUS_AT (fleet.py); pending tokens r 4 at PEND (lib.py 659), the +N pad 10 px wide.
   * The cluster box is the union of the controller, subs, plus badge and pending tokens.
   */
  const bodies = (l: FleetLayout): Box[] => {
    const out: Box[] = [];
    const bbox = (id: string, pts: { sx: number; sy: number }[]): void => {
      out.push({
        id,
        x0: Math.min(...pts.map((p) => p.sx)),
        x1: Math.max(...pts.map((p) => p.sx)),
        y0: Math.min(...pts.map((p) => p.sy)),
        y1: Math.max(...pts.map((p) => p.sy)),
      });
    };
    const P = (x: number, y: number, z: number) => project(x, y, z, l.S, l.origin);
    if (l.hub) {
      // Plinth (0.32 u tall), tapered mast slices and tip (+ 6 px beacon ring) and the two dishes (lib.py hub(): r 0.5 u at z 0.9, r 0.24 u at z 1.92).
      const plinth = [];
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) plinth.push(P(dx * HUB_HALF, dy * HUB_HALF, 0), P(dx * HUB_HALF, dy * HUB_HALF, 0.32));
      bbox('hub-plinth', plinth);
      const tip = P(0, 0, HUB_HEIGHT);
      const sq = (id: string, c: { sx: number; sy: number }, rx: number, ry: number): void =>
        bbox(id, [{ sx: c.sx - rx, sy: c.sy - ry }, { sx: c.sx + rx, sy: c.sy + ry }]);
      // Lattice mast tapers from +-0.6 u to +-0.14 u of screen half-width (corners +-0.3 u to +-0.07 u): four slices
      // at their widest, then the tip with its beacon ring.
      for (let i = 0; i < 4; i++) {
        const z0 = 0.56 + i * 0.55;
        const top = P(0, 0, z0 + 0.55).sy;
        sq(`hub-mast${i}`, { sx: tip.sx, sy: (top + P(0, 0, z0).sy) / 2 }, 2 * (0.3 - 0.0575 * i) * l.S, (P(0, 0, z0).sy - top) / 2);
      }
      const tipBase = P(0, 0, 2.76).sy;
      sq('hub-tip', { sx: tip.sx, sy: (tip.sy - 6 + tipBase) / 2 }, 0.14 * l.S + 5, (tipBase - tip.sy + 6) / 2);
      sq('hub-dish-big', P(-0.42, 0.3, 0.9), 0.5 * l.S, 0.5 * l.S);
      const sm = P(0.12, 0.05, 1.92);
      sq('hub-dish-small', { sx: sm.sx + 0.12 * l.S, sy: sm.sy }, 0.24 * l.S, 0.24 * l.S);
    }
    for (const m of l.machines) {
      const pts = [];
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const)
        for (const z of [0, m.h]) pts.push(P(m.x + dx * m.w, m.y + dy * m.d, z));
      bbox(`body-${m.id}`, pts);
      const k = m.agentScale;
      const cl: { sx: number; sy: number }[] = [];
      const ext = (f: { sx: number; sy: number }, s: number): void => {
        cl.push({ sx: f.sx - 13 * s, sy: f.sy - 28 * s }, { sx: f.sx + 13 * s, sy: f.sy + 5 * s });
      };
      if (m.controller) ext(m.controller.feet, k);
      for (const s of m.subs) ext(s.feet, k * 0.62);
      if (m.plus) cl.push({ sx: m.plus.at.sx - 7, sy: m.plus.at.sy - 7 }, { sx: m.plus.at.sx + 7, sy: m.plus.at.sy + 7 });
      for (const t of m.pending) cl.push({ sx: t.at.sx - 4, sy: t.at.sy - 4 }, { sx: t.at.sx + 4, sy: t.at.sy + 4 });
      if (m.pendingMore) cl.push({ sx: m.pendingMore.at.sx - 10, sy: m.pendingMore.at.sy - 4 }, { sx: m.pendingMore.at.sx + 10, sy: m.pendingMore.at.sy + 4 });
      if (cl.length > 0) bbox(`cluster-${m.id}`, cl);
    }
    return out;
  };
  /** Body boxes may overlap each other (SPEC §3 painter's order); a body must never cover a label or chip. */
  const check = (l: FleetLayout, fs: FleetState, stale: ReadonlySet<string> = new Set()): string[] => {
    const bs = boxes(l, fs, stale);
    // Vacuity guard: hub, every machine, and a chip box wherever a task is drawn.
    expect(bs.filter((b) => !b.id.startsWith('chip-')).length).toBe(l.machines.length + (l.hub ? 1 : 0));
    expect(bs.filter((b) => b.id.startsWith('chip-')).length).toBe(l.machines.filter((m) => m.chip).length);
    return overlaps(bs);
  };
  /** Opt-in: `check` plus glyph bodies against other entities' labels and chips. */
  const checkBodies = (l: FleetLayout, fs: FleetState, stale: ReadonlySet<string> = new Set()): string[] => {
    const bs = boxes(l, fs, stale);
    const hits = check(l, fs, stale);
    const bd = bodies(l);
    expect(bd.filter((b) => b.id.startsWith('body-')).length).toBe(l.machines.length);
    expect(bd.filter((b) => b.id.startsWith('cluster-')).length).toBe(l.machines.filter((m) => m.controller).length);
    // A machine's own chip stands on its lid and is meant to overlap that body (SPEC §10), so same-machine pairs are skipped.
    const own = (id: string): string => id.replace(/^(body|cluster|chip)-/, '');
    for (const b of bd)
      for (const o of bs)
        if (own(b.id) !== own(o.id) && overlaps([b, o]).length > 0) hits.push(`${b.id}~${o.id}`);
    return hits;
  };
  const overlaps = (bs: Box[]): string[] => {
    const hits: string[] = [];
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i]!;
        const b = bs[j]!;
        if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) hits.push(`${a.id}~${b.id}`);
      }
    return hits;
  };

  it('the detector fires on a known overlapping pair and not on a separated one', () => {
    const a = { id: 'a', x0: 0, y0: 0, x1: 10, y1: 10 };
    expect(overlaps([a, { id: 'b', x0: 5, y0: 5, x1: 15, y1: 15 }])).toEqual(['a~b']);
    expect(overlaps([a, { id: 'c', x0: 11, y0: 0, x1: 20, y1: 10 }])).toEqual([]);
  });
  it('no label or chip overlaps another: SPEC desktop fixture at 1440', () => {
    expect(check(layoutFleet(sampleFleet(), desktop), sampleFleet(), SAMPLE_STALE)).toEqual([]);
  });
  it('no label or chip overlaps another: SPEC phone fixture at 390', () => {
    expect(checkBodies(layoutFleet(sampleFleet(), phone), sampleFleet(), SAMPLE_STALE)).toEqual([]);
  });
  it('no label or chip overlaps another: ring fit at 1440 and 390 (3 machines)', () => {
    expect(check(layoutFleet(ring(3), fit(1440, 900)), ring(3))).toEqual([]);
    expect(checkBodies(layoutFleet(ring(3), fit(390, 844)), ring(3))).toEqual([]);
  });
  it('showcase 4-machine ring at 390 x 640: S about 16.5, no overlaps', () => {
    const l = layoutFleet(ring(4), fit(390, 640));
    expect(l.S).toBeGreaterThan(16);
    expect(l.S).toBeLessThan(17);
    expect(checkBodies(l, ring(4))).toEqual([]);
    expect(layoutFleet(ring(4), fit(1440, 900)).S).toBe(48);
  });

  it('a body hit is detected: the hub body covers a label placed on it (positive control)', () => {
    const l = layoutFleet(ring(3), fit(390, 844));
    const hub = bodies(l).find((b) => b.id === 'hub-plinth')!;
    const onHub = { id: 'label', x0: hub.x0, y0: hub.y0, x1: hub.x1, y1: hub.y1 };
    expect(overlaps([hub, onHub])).toEqual(['hub-plinth~label']);
  });
  const SIZES = [[375, 812], [390, 844], [390, 640]] as const;
  const cases = (make: (n: number) => FleetState): Record<string, string[]> => {
    const out: Record<string, string[]> = {};
    for (const [w, h] of SIZES)
      for (let n = 1; n <= 6; n++) {
        const fs = make(n);
        const l = layoutFleet(fs, fit(w, h));
        out[`${w}x${h} n=${n} S=${l.S.toFixed(1)}`] = checkBodies(l, fs);
      }
    return out;
  };
  const plain = cases(ring);
  const rich = cases(richRing);
  /** Cases with a non-empty clash list: the SVZ-012 layout stands (no clash-free ring at SPEC scales with S in [S0, 1.03 S0]). */
  const limits = (c: Record<string, string[]>): Record<string, string[]> => Object.fromEntries(Object.entries(c).filter(([, v]) => v.length > 0));
  it('SVZ-013/014: 1 to 4 machines at 375 and 390 are clear (plain and rich rings)', () => {
    for (const c of [plain, rich]) {
      const cleared = Object.entries(c).filter(([k]) => /n=[1234] /.test(k));
      expect(cleared).toHaveLength(3 * 4);
      for (const [k, v] of cleared) expect({ k, v }).toEqual({ k, v: [] });
    }
  });
  /** SVZ-012 layout of the same stage: an empty `positions` map gates the clear-label rule off and leaves the SPEC ring. */
  const s0 = (fs: FleetState, w: number, h: number): FleetLayout => layoutFleet(fs, { ...fit(w, h), positions: new Map() });
  it('SVZ-014: S never drops below the SVZ-012 S, and the 4-machine 375 browser case is clear', () => {
    for (const make of [ring, richRing])
      for (const [w, h] of SIZES)
        for (let n = 1; n <= 6; n++) {
          const fs = make(n);
          expect(layoutFleet(fs, fit(w, h)).S).toBeGreaterThanOrEqual(s0(fs, w, h).S);
        }
    expect(checkBodies(layoutFleet(ring(4), fit(375, 812)), ring(4))).toEqual([]);
    expect(checkBodies(layoutFleet(richRing(4), fit(375, 812)), richRing(4))).toEqual([]);
  });
  it('SVZ-014: the hub label stays below on every cleared stage and on desktop', () => {
    for (const [w, h] of SIZES) for (let n = 1; n <= 4; n++) expect(layoutFleet(ring(n), fit(w, h)).hub!.labelSide).toBe('below');
    const d = layoutFleet(ring(5), fit(1440, 900));
    expect(d.hub!.labelSide).toBe('below');
    expect(d.hub!.nameAnchor).toEqual({ sx: d.hub!.anchor.sx, sy: d.hub!.anchor.sy + 19 });
  });
  it('SVZ-014: 5 machines keep the SVZ-012 ring and S; the hub label moves above and is itself clear', () => {
    for (const [w, h] of SIZES) {
        const fs = ring(5);
        const l = layoutFleet(fs, fit(w, h));
        const base = s0(fs, w, h);
        expect(l.S).toBe(base.S);
        expect(l.machines.map((m) => m.anchor)).toEqual(base.machines.map((m) => m.anchor));
        expect(base.hub!.labelSide).toBe('below');
        expect(l.hub!.labelSide).toBe('above');
        // The block is the SPEC label shifted straight up: same x, above the hub beacon.
        expect(l.hub!.nameAnchor.sx).toBe(base.hub!.nameAnchor.sx);
        expect(l.hub!.nameAnchor.sy).toBeLessThan(base.hub!.nameAnchor.sy);
        const labelHits = (x: FleetLayout) => checkBodies(x, fs).filter((h) => h.split('~').includes('hub'));
        expect(labelHits(l)).toEqual([]);
        expect(labelHits(base).length).toBeGreaterThan(0);
    }
  });
  it('SVZ-014: rich 5 machines keep the SVZ-012 ring and S; the hub label cannot clear and stays below', () => {
    for (const [w, h] of SIZES) {
      const fs = richRing(5);
      const l = layoutFleet(fs, fit(w, h));
      const base = s0(fs, w, h);
      expect(l.S).toBe(base.S);
      expect(l.machines.map((m) => m.anchor)).toEqual(base.machines.map((m) => m.anchor));
      expect(l.hub!.labelSide).toBe('below');
      expect(l.hub!.nameAnchor).toEqual(base.hub!.nameAnchor);
    }
  });
  it('SVZ-013/014: known limits (5 and 6 machines) keep the SVZ-012 ring; exact remaining clash lists', () => {
    expect(limits(plain)).toEqual(LIMITS_PLAIN);
    expect(limits(rich)).toEqual(LIMITS_RICH);
  });
  it('SVZ-013: desktop-size stages keep the SPEC ring (no rotation, no tiers)', () => {
    const l = layoutFleet(ring(4), fit(1440, 900));
    expect(l.S).toBe(48);
    expect(l.machines[0]!.agentScale).toBe(1);
    expect(l.machines[0]!.x).toBeCloseTo(6.5 * Math.cos((-30 * Math.PI) / 180), 9);
  });
  it('SVZ-013: the rule is pure and deterministic', () => {
    expect(layoutFleet(ring(6), fit(375, 812))).toEqual(layoutFleet(ring(6), fit(375, 812)));
  });
});
