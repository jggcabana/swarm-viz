import { toSvgDocument } from '../../../display/serialize.js';
import type { DisplayItem } from '../../../display/types.js';
import { hub, hubLabel } from './hub.js';
import { machineLabel } from './label.js';
import { type MachineForm, machine } from './machine.js';
import { road, walkerTrail } from './road.js';
import type { MachineVisualState, Project } from './shared.js';

/**
 * Contact sheet for visual comparison against reference/Machine.dc.html: the hub, every form in every
 * state, simulated on and off, and both road kinds. Pure; the caller supplies tokens.css.
 */
export function buildContactSheet(theme: 'dark' | 'light', css: string): string {
  const W = 1240;
  const H = 1180;
  const list: DisplayItem[] = [];
  const text = (x: number, y: number, t: string, size = 11, fill: 'ink' | 'ink-2' = 'ink-2', weight?: number): DisplayItem => ({
    kind: 'text', x, y, text: t, font: 'mono', size, fill, ...(weight ? { weight } : {}),
  });
  const at = (ox: number, oy: number, S: number): Project => (x, y, z = 0) => ({
    sx: ox + (x - y) * S,
    sy: oy + ((x + y) * S) / 2 - z * S,
  });
  const cell = (_ox: number, _oy: number, items: DisplayItem[]): void => {
    list.push({ kind: 'group', items });
  };

  list.push(text(40, 40, 'SVZ-002 world glyphs', 16, 'ink', 600));
  list.push(text(40, 60, `hub, machine forms x states, simulated, roads · ${theme}`, 11));

  // hub
  {
    const P = at(120, 250, 28);
    const h = hub(P, 0, 0, 1);
    cell(0, 0, [...h.list, ...hubLabel(P, 3)]);
    list.push(text(40, 100, 'commander hub', 11, 'ink', 500));
  }

  // forms x states, plus simulated, in a grid
  const forms: MachineForm[] = ['box', 'tower', 'mini', 'slab'];
  const states: { s: MachineVisualState; meta: string }[] = [
    { s: 'online', meta: 'online' },
    { s: 'stale', meta: 'stale · 6m' },
    { s: 'offline', meta: 'offline · 2h' },
    { s: 'unknown', meta: 'no data' },
  ];
  const gx = 270;
  const cw = 235;
  const ch = 200;
  states.forEach((st, c) => list.push(text(gx + c * cw + 20, 100, st.s, 11, 'ink', 500)));
  forms.forEach((form, r) => {
    states.forEach((st, c) => {
      const ox = gx + c * cw + 110;
      const oy = 190 + r * ch;
      const P = at(ox, oy, 40);
      const quiet = st.s !== 'online';
      const m = machine(P, 0, 0, { form, state: st.s });
      cell(ox, oy, [
        ...road(P, { x: 2.4, y: -1.8 }, { x: 0, y: 0 }, { r1: m.size.w, quiet }),
        ...m.list,
        ...machineLabel(`${form}`, st.s, st.meta, P(m.size.w, m.size.d, 0)),
      ]);
    });
  });

  // simulated on/off, both road kinds, walker trail
  const row = 190 + 4 * ch - 60;
  [false, true].forEach((sim, i) => {
    const P = at(560 + i * 235, row + 100, 40);
    const m = machine(P, 0, 0, { form: 'box', state: 'online', simulated: sim });
    cell(0, 0, [...m.list, ...machineLabel(sim ? 'sim-01' : 'real-01', 'online', 'online', P(m.size.w, m.size.d, 0))]);
  });
  {
    const P = at(120, row + 60, 28);
    list.push(text(40, row - 30, 'roads', 11, 'ink', 500));
    list.push(...road(P, { x: 0, y: 0 }, { x: 5, y: -2 }), text(40, row + 100, 'dashed 6/5 · 50%'));
    const Q = at(120, row + 100, 28);
    list.push(...road(Q, { x: 0, y: 0 }, { x: 5, y: -2 }, { quiet: true }));
    list.push(text(40, row + 140, 'quiet 1.2/5.5 · 42%'));
    list.push(...walkerTrail(at(120, row + 150, 28), [{ x: 0, y: 0 }, { x: 5, y: -2 }]));
    list.push(text(40, row + 190, 'walker trail 1.4 px'));
  }
  list.push(text(560, row - 30, 'simulated off / on', 11, 'ink', 500));

  return toSvgDocument(list, { width: W, height: H, theme, css });
}
