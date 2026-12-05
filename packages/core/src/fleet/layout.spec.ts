import { describe, expect, it } from 'vitest';
import { layoutFleet } from './layout.js';
import type { FleetLayout, LayoutView } from './layout.js';
import type { FleetState } from '../model/types.js';
import { SAMPLE_DESKTOP, SAMPLE_PHONE, SAMPLE_STALE, agent, machine, positionMap, sampleFleet, state } from './fixtures/sample.js';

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
  const check = (l: FleetLayout, fs: FleetState, stale: ReadonlySet<string> = new Set()): string[] => {
    const bs = boxes(l, fs, stale);
    // Vacuity guard: hub, every machine, and a chip box wherever a task is drawn.
    expect(bs.filter((b) => !b.id.startsWith('chip-')).length).toBe(l.machines.length + (l.hub ? 1 : 0));
    expect(bs.filter((b) => b.id.startsWith('chip-')).length).toBe(l.machines.filter((m) => m.chip).length);
    return overlaps(bs);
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
    expect(check(layoutFleet(sampleFleet(), phone), sampleFleet(), SAMPLE_STALE)).toEqual([]);
  });
  it('no label or chip overlaps another: ring fit at 1440 and 390 (3 machines)', () => {
    expect(check(layoutFleet(ring(3), fit(1440, 900)), ring(3))).toEqual([]);
    expect(check(layoutFleet(ring(3), fit(390, 844)), ring(3))).toEqual([]);
  });
  it('showcase 4-machine ring at 390 x 640: S about 16.5, no overlaps', () => {
    const l = layoutFleet(ring(4), fit(390, 640));
    expect(l.S).toBeGreaterThan(16);
    expect(l.S).toBeLessThan(17);
    expect(check(l, ring(4))).toEqual([]);
    expect(layoutFleet(ring(4), fit(1440, 900)).S).toBe(48);
  });
});
