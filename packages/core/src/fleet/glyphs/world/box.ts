import type { DisplayItem, Paint } from '../../../display/types.js';
import { clipLineToConvex, flat, insideConvex, type MachineVisualState, pathOf, type Project, type Pt, r1 } from './shared.js';

export interface BoxOptions {
  /** Draw the lid rule (lib.py default true; skipped for h <= 0.25 u). */
  lid?: boolean;
  /** Vent lines on the right face (tower form: 3). */
  vents?: number;
  /** Bottom of the box in u (hub plinth tier 2 sits on tier 1). */
  z0?: number;
  /** Machine state; omit for the plain hub plinth. */
  state?: MachineVisualState;
  /** Dot the two side faces (SPEC §5 `simulated`). */
  simulated?: boolean;
}

const HATCH_PITCH = 5;
const HATCH_ANGLE = (-27 * Math.PI) / 180;
const SIM_GRID = 4;

/**
 * Warning hatch lines clipped to a convex face polygon: 5 px pitch, rotated -27 degrees,
 * anchored at the screen origin exactly like the lib.py SVG pattern. Precomputed, no pattern or clip-path.
 */
export function hatchLines(face: readonly Pt[]): string {
  const u: Pt = { sx: Math.cos(HATCH_ANGLE), sy: Math.sin(HATCH_ANGLE) };
  const v: Pt = { sx: -Math.sin(HATCH_ANGLE), sy: Math.cos(HATCH_ANGLE) };
  const proj = face.map((p) => p.sx * u.sx + p.sy * u.sy);
  const kMin = Math.ceil(Math.min(...proj) / HATCH_PITCH);
  const kMax = Math.floor(Math.max(...proj) / HATCH_PITCH);
  const segs: string[] = [];
  for (let k = kMin; k <= kMax; k++) {
    const q: Pt = { sx: u.sx * HATCH_PITCH * k, sy: u.sy * HATCH_PITCH * k };
    const seg = clipLineToConvex(q, v, face);
    if (seg) segs.push(`M${r1(seg[0].sx)} ${r1(seg[0].sy)} L${r1(seg[1].sx)} ${r1(seg[1].sy)}`);
  }
  return segs.join(' ');
}

/** Dots on a 4 px screen grid (offset 2, like the lib.py pattern) that fall inside the face polygon. */
export function dotGrid(face: readonly Pt[]): string {
  const xs = face.map((p) => p.sx);
  const ys = face.map((p) => p.sy);
  const i0 = Math.floor((Math.min(...xs) - 2) / SIM_GRID);
  const i1 = Math.ceil((Math.max(...xs) - 2) / SIM_GRID);
  const j0 = Math.floor((Math.min(...ys) - 2) / SIM_GRID);
  const j1 = Math.ceil((Math.max(...ys) - 2) / SIM_GRID);
  const out: string[] = [];
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const p: Pt = { sx: i * SIM_GRID + 2, sy: j * SIM_GRID + 2 };
      if (insideConvex(p, face, 0.7)) out.push(`M${p.sx} ${p.sy}h0`);
    }
  }
  return out.join('');
}

/**
 * lib.py `box` plus the machine-state classes from `BASE_CSS`: left face, right face, top face, lid rule, vents.
 * Offline fills with ground and dims the edges; unknown has no fill, dashed edges and no lid; stale hatches the top.
 */
export function box(
  project: Project,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  opts: BoxOptions = {},
): DisplayItem[] {
  const P = project;
  const z0 = opts.z0 ?? 0;
  const state = opts.state;
  const top = [P(x - w, y - d, h), P(x + w, y - d, h), P(x + w, y + d, h), P(x - w, y + d, h)];
  const left = [P(x - w, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, h), P(x - w, y + d, h)];
  const right = [P(x + w, y - d, z0), P(x + w, y + d, z0), P(x + w, y + d, h), P(x + w, y - d, h)];

  const facePaint = (fill: 'face-top' | 'face-left' | 'face-right'): Paint => {
    if (state === 'offline') return { fill: 'ground', stroke: 'ink-2', width: 1, linejoin: 'round', strokeOpacity: 0.55 };
    if (state === 'unknown') return { stroke: 'state-unknown', width: 1, linejoin: 'round', dash: [3, 3] };
    return { fill, stroke: 'edge-2', width: 1, linejoin: 'round' };
  };
  // lib.py: `.m-sim .v-fl, .m-sim .v-fr` fill with the dot pattern over face-left, whatever the state.
  const sidePaint = (fill: 'face-left' | 'face-right'): Paint => {
    const p = facePaint(fill);
    return opts.simulated ? { ...p, fill: 'face-left' } : p;
  };

  const out: DisplayItem[] = [
    { kind: 'polygon', points: flat(left), ...sidePaint('face-left') },
    { kind: 'polygon', points: flat(right), ...sidePaint('face-right') },
  ];
  if (opts.simulated) {
    for (const face of [left, right]) {
      const dots = dotGrid(face);
      if (dots) out.push({ kind: 'path', d: dots, stroke: 'ink-2', width: 1.4, linecap: 'round', strokeOpacity: 0.6 });
    }
  }
  out.push({ kind: 'polygon', points: flat(top), ...facePaint('face-top') });
  if (state === 'stale') {
    out.push({ kind: 'path', d: hatchLines(top), stroke: 'state-warning', width: 1, strokeOpacity: 0.55 });
  }

  const dim = state === 'offline' ? 0.25 : undefined;
  if ((opts.lid ?? true) && h > 0.25 && state !== 'unknown') {
    const lz = h - Math.min(0.14, h * 0.25);
    const lid = [P(x - w, y + d, lz), P(x + w, y + d, lz), P(x + w, y - d, lz)];
    out.push({ kind: 'path', d: pathOf(lid), stroke: 'edge-2', width: 1, opacity: dim ?? 0.55 });
  }
  if (state !== 'unknown') {
    for (let i = 0; i < (opts.vents ?? 0); i++) {
      const zz = h * 0.3 + i * 0.12;
      const vent = [P(x + w, y - d * 0.55, zz), P(x + w, y + d * 0.1, zz)];
      out.push({ kind: 'path', d: pathOf(vent), stroke: 'edge-2', width: 1, ...(dim === undefined ? {} : { opacity: dim }) });
    }
  }
  return out;
}
