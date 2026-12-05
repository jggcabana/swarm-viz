import type { DisplayItem } from '../../../display/types.js';
import { box } from './box.js';
import { type MachineVisualState, type Project, r1 } from './shared.js';

export type MachineForm = 'box' | 'tower' | 'mini' | 'slab';

/** SPEC §5 forms: half-width, half-depth, height in u. */
export const FORMS: Readonly<Record<MachineForm, readonly [number, number, number]>> = {
  box: [0.72, 0.72, 0.95],
  tower: [0.6, 0.6, 1.75],
  mini: [0.62, 0.62, 0.55],
  slab: [0.86, 0.66, 0.3],
};

export interface MachineOptions {
  form?: MachineForm;
  state?: MachineVisualState;
  /** Orthogonal to state: dotted side faces plus the SIMULATED tag. */
  simulated?: boolean;
  /** Density scale (SPEC §3: 0.82 at 12 machines). */
  scale?: number;
}

export interface MachineGlyph {
  list: DisplayItem[];
  /** Scaled half-width, half-depth and height in u (lib.py returns the same triple). */
  size: { w: number; d: number; h: number };
}

/** lib.py `machine`: the box, the state LED on the left face, and the SIMULATED tag. */
export function machine(project: Project, x: number, y: number, opts: MachineOptions = {}): MachineGlyph {
  const form = opts.form ?? 'box';
  const state = opts.state ?? 'online';
  const k = opts.scale ?? 1;
  const [w0, d0, h0] = FORMS[form];
  const w = w0 * k;
  const d = d0 * k;
  const h = h0 * k;
  const list: DisplayItem[] = box(project, x, y, w, d, h, {
    state,
    vents: form === 'tower' ? 3 : 0,
    ...(opts.simulated ? { simulated: true } : {}),
  });

  // SPEC §5: LED on the left face at (x + w - 0.24, y + d, 0.62h). Only online and stale draw one.
  const led = project(x + w - 0.24 * k, y + d, h * 0.62);
  if (state === 'online') {
    list.push({ kind: 'circle', cx: r1(led.sx), cy: r1(led.sy), r: 2.3, fill: 'state-success' });
  } else if (state === 'stale') {
    list.push({
      kind: 'circle',
      cx: r1(led.sx),
      cy: r1(led.sy),
      r: 2.3,
      stroke: 'state-warning',
      width: 1.3,
      linecap: 'round',
      linejoin: 'round',
    });
  }

  if (opts.simulated) {
    const b = project(x - w, y + d, 0);
    list.push({
      kind: 'group',
      transform: { tx: r1(b.sx - 4), ty: r1(b.sy - 6) },
      items: [
        { kind: 'rect', x: -50, y: -6, w: 50, h: 12, rx: 1, fill: 'ground', stroke: 'ink-2', width: 1, dash: [2, 2] },
        {
          kind: 'text',
          x: -46,
          y: 2.6,
          text: 'SIMULATED',
          font: 'mono',
          size: 7.5,
          weight: 500,
          letterSpacing: 0.12,
          fill: 'ink-2',
        },
      ],
    });
  }
  return { list, size: { w, d, h } };
}
