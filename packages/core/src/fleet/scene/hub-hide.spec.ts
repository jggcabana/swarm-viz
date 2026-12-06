import { describe, expect, it } from 'vitest';
import type { FleetEvent } from '../../model/types.js';
import { reduce } from '../../model/reduce.js';
import { agent, machine, state } from '../fixtures/sample.js';
import { layoutFleet, MAX_SCALE } from '../layout.js';
import type { LayoutView } from '../layout.js';
import { DEFAULT_MOTION_TOKENS as T } from '../motion/tokens.js';
import { planMotion } from '../motion/plan.js';
import { buildAnchors } from './anchors.js';
import { drawLabels, drawRoads, drawWorld } from './draw.js';
import type { DrawInput } from './draw.js';

const NOW = Date.parse('2026-12-06T10:00:00Z');
const view: LayoutView = { width: 360, height: 200, staleIds: new Set() };
const one = () => state([machine('den', 'tower', ['c'])], [agent('c', 'den', 'busy')]);
const three = () =>
  state(
    ['a', 'b', 'c'].map((id) => machine(id, 'box', [`${id}1`])),
    ['a', 'b', 'c'].map((id) => agent(`${id}1`, id, 'busy')),
  );
const input = (l: ReturnType<typeof layoutFleet>, s: ReturnType<typeof one>): DrawInput => ({
  layout: l,
  state: s,
  opts: { labels: true } as never,
  selected: null,
  hide: new Set(),
  fade: {},
});

describe("FleetOptions.hub 'hide' (SVZ-018)", () => {
  it("'show' and absent are the same layout", () => {
    expect(layoutFleet(three(), { ...view, hub: 'show' })).toEqual(layoutFleet(three(), view));
  });

  it('one worker sits at the ring centre with no hub, roads or hub label entry', () => {
    const l = layoutFleet(one(), { ...view, hub: 'hide' });
    expect(l.hub).toBeUndefined();
    expect(l.roads).toEqual([]);
    expect(l.machines).toHaveLength(1);
    expect([l.machines[0]!.x, l.machines[0]!.y]).toEqual([0, 0]);
    expect(l.order.some((e) => e.kind === 'hub' || e.kind === 'road')).toBe(false);
    expect(l.labelOrder).toEqual([{ kind: 'machine', id: 'den' }]);
  });

  it('fits only what is drawn: larger than with the hub, never past the SPEC maximum', () => {
    const tall = { width: 1440, height: 900, staleIds: new Set<string>() };
    const hidden = layoutFleet(one(), { ...view, hub: 'hide' });
    expect(hidden.S).toBeGreaterThan(layoutFleet(one(), view).S);
    expect(layoutFleet(one(), { ...tall, hub: 'hide' }).S).toBe(MAX_SCALE);
    const m = hidden.machines[0]!;
    expect(m.anchor.sx).toBeGreaterThan(0);
    expect(m.anchor.sx).toBeLessThan(view.width);
  });

  it('several workers keep the ring', () => {
    const wide = { width: 1000, height: 700, staleIds: new Set<string>() };
    const shown = layoutFleet(three(), wide);
    const hidden = layoutFleet(three(), { ...wide, hub: 'hide' });
    expect(hidden.machines.map((m) => [m.x, m.y])).toEqual(shown.machines.map((m) => [m.x, m.y]));
    expect(hidden.hub).toBeUndefined();
    expect(hidden.roads).toEqual([]);
  });

  it('the draw lists have no hub, hub label or road items', () => {
    const s = one();
    const l = layoutFleet(s, { ...view, hub: 'hide' });
    const d = input(l, s);
    expect(drawRoads(l)).toEqual([]);
    const keys = drawWorld(d).map((i) => (i.kind === 'group' ? i.key : ''));
    expect(keys).not.toContain('hub');
    expect(keys).toContain('machine:den');
    const texts = JSON.stringify(drawLabels(d, NOW));
    expect(texts).not.toContain('commander');
    expect(texts).not.toContain('roads');
    expect(texts).toContain('den');
  });

  describe('message motion', () => {
    const plans = (hub: 'show' | 'hide', from: string, to: string) => {
      const ev: FleetEvent = {
        type: 'message',
        at: '2026-12-06T09:59:00Z',
        message: { id: 'm', from, to, kind: 'work', sentAt: '2026-12-06T09:59:00Z', acked: false },
      };
      const before = three();
      const after = reduce(before, ev);
      const a = buildAnchors(layoutFleet(after, { ...view, hub }));
      return planMotion(ev, before, after, a, T, 'full');
    };

    it('machine to machine and Commander to machine crossfade, not walk or glide', () => {
      for (const [from, to] of [
        ['a', 'b'],
        ['commander', 'b'],
      ] as const) {
        const [tl, ...rest] = plans('hide', from, to);
        expect(rest).toEqual([]);
        expect(tl!.duration).toBe(T.xfade);
        expect(tl!.sample(T.xfade / 2).sprites).toEqual([]);
        expect(tl!.sample(T.xfade).fade).toMatchObject({ 'pending:m': 1 });
      }
    });

    it('with the hub drawn the same message still walks (unchanged)', () => {
      expect(plans('show', 'a', 'b')[0]!.duration).toBeGreaterThan(T.xfade);
    });

    it('a broadcast under hide plans nothing travelling', () => {
      expect(plans('hide', 'commander', '*')).toEqual([]);
    });
  });

  describe('lease motion', () => {
    const lease = (hub: 'show' | 'hide') => {
      const ev: FleetEvent = {
        type: 'lease',
        at: '2026-12-06T09:59:00Z',
        agentId: 'a1',
        task: { id: 't1', ref: 'PAN-1', status: 'running' },
      } as FleetEvent;
      const before = three();
      const after = reduce(before, ev);
      const a = buildAnchors(layoutFleet(after, { ...view, hub }));
      return planMotion(ev, before, after, a, T, 'full');
    };

    it("under 'hide' the chip crossfades in; nothing flies from the beacon", () => {
      const [tl, ...rest] = lease('hide');
      expect(rest).toEqual([]);
      expect(tl!.duration).toBe(T.xfade);
      expect(tl!.sample(T.xfade / 2).sprites).toEqual([]);
      expect(tl!.sample(T.xfade).fade).toMatchObject({ 'chip:t1': 1 });
    });

    it("under 'show' the chip still travels from the hub (unchanged)", () => {
      const [tl] = lease('show');
      expect(tl!.duration).toBeGreaterThan(T.xfade);
      expect(tl!.sample(0).sprites[0]).toMatchObject({ kind: 'chip', taskId: 't1' });
    });
  });
});
