import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalize, reduce } from '@swarmviz/core';
import type { FleetData, FleetEvent } from '@swarmviz/core';
import { HERO_BASE, HERO_PERIOD_MS, createHeroPlayer, heroData, heroSteps, narrowSteps } from './heroScript';

const atOf = (e: FleetEvent): string => e.at;

describe('hero script', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('is deterministic: loop n is loop 0 shifted by whole periods', () => {
    const a = heroSteps(0);
    const b = heroSteps(2);
    expect(JSON.stringify(heroSteps(0))).toBe(JSON.stringify(a));
    expect(a.map((s) => s.offset)).toEqual(b.map((s) => s.offset));
    expect(Date.parse(atOf(b[0]!.event)) - Date.parse(atOf(a[0]!.event))).toBe(2 * HERO_PERIOD_MS);
    const offsets = a.map((s) => s.offset);
    expect(offsets.every((o, i) => o > 0 && o < HERO_PERIOD_MS && (i === 0 || o >= offsets[i - 1]!))).toBe(true);
  });

  it('covers the motion vocabulary and the product rules', () => {
    const ev = heroSteps(0).map((s) => s.event);
    const types = new Set(ev.map((e) => e.type));
    for (const t of ['lease', 'complete', 'fail', 'requeue', 'message', 'message-ack', 'heartbeat', 'agent-upsert', 'agent-remove']) expect(types).toContain(t);
    const msgs = ev.filter((e): e is Extract<FleetEvent, { type: 'message' }> => e.type === 'message').map((e) => e.message);
    expect(new Set(msgs.map((m) => m.kind))).toEqual(new Set(['work', 'question', 'status']));
    for (const m of msgs.filter((x) => x.kind === 'work')) expect(m.to).not.toBe('commander');
  });

  it('plays one full loop through the reducer with no diagnostics, then loops', () => {
    const diag: string[] = [];
    let state = normalize(heroData(0), { onDiagnostic: (d) => diag.push(d.message) });
    const pushed: FleetEvent[] = [];
    const sets: FleetData[] = [];
    const p = createHeroPlayer(() => ({
      setData: (d) => {
        sets.push(d);
        state = normalize(d, { onDiagnostic: (x) => diag.push(x.message) });
      },
      push: (...e) => {
        for (const x of e) {
          pushed.push(x);
          state = reduce(state, x, { onDiagnostic: (y) => diag.push(y.message) });
        }
      },
    }));
    p.setActive(true);
    vi.advanceTimersByTime(HERO_PERIOD_MS - 1);
    expect(pushed).toHaveLength(heroSteps(0).length);
    expect(diag).toEqual([]);
    expect([...state.messages.values()].every((m) => m.acked)).toBe(true);
    expect([...state.agents.values()].every((a) => a.depth === 0 && a.status === 'idle')).toBe(true);
    vi.advanceTimersByTime(2);
    expect(sets).toHaveLength(2);
    expect(p.now()).toBe(HERO_BASE + HERO_PERIOD_MS);
    p.dispose();
  });

  it('the narrow loop is three machines and still plays clean through the reducer', () => {
    const data = heroData(0, true);
    expect(data.machines.map((m) => m.id)).toEqual(['den-tower', 'shelf-mini', 'attic-slab']);
    const steps = narrowSteps(heroSteps(0));
    expect(JSON.stringify(steps)).not.toContain('rack-box');
    const diag: string[] = [];
    let state = normalize(data, { onDiagnostic: (d) => diag.push(d.message) });
    for (const s of steps) state = reduce(state, s.event, { onDiagnostic: (d) => diag.push(d.message) });
    expect(diag).toEqual([]);
    expect([...state.agents.values()].every((a) => a.depth === 0 && a.status === 'idle')).toBe(true);
    expect(new Set(steps.map((s) => s.event.type))).toEqual(new Set(heroSteps(0).map((s) => s.event.type)));
  });

  it('stops its timer when paused and on dispose', () => {
    const push = vi.fn();
    const p = createHeroPlayer(() => ({ setData: vi.fn(), push }));
    p.setActive(true);
    vi.advanceTimersByTime(5000);
    expect(vi.getTimerCount()).toBe(1);
    p.setActive(false);
    expect(vi.getTimerCount()).toBe(0);
    const n = push.mock.calls.length;
    vi.advanceTimersByTime(30_000);
    expect(push.mock.calls.length).toBe(n);
    p.setActive(true);
    expect(vi.getTimerCount()).toBe(1);
    p.dispose();
    expect(vi.getTimerCount()).toBe(0);
    p.setActive(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
