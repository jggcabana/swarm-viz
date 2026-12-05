import type { DisplayItem } from '../../../display/types.js';
import { type GroundPt, type Project, pathOf } from './shared.js';

export interface RoadOptions {
  /** Half-extent of the footprint at `from` and `to`, in u (hub plinth 1.1, machine half-width). 0 = no inset. */
  r0?: number;
  r1?: number;
  /** Quiet variant for stale, offline and unknown machines (SPEC §6). */
  quiet?: boolean;
}

/**
 * SPEC §6 road: one straight dashed line on the ground between two points. When footprint extents are
 * given the line starts and ends 0.05 u inside each footprint (lib.py `road`), so the box draws over the joint.
 */
export function road(project: Project, from: GroundPt, to: GroundPt, opts: RoadOptions = {}): DisplayItem[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return [];
  const ux = dx / len;
  const uy = dy / len;
  const m = Math.max(Math.abs(ux), Math.abs(uy));
  const s0 = opts.r0 ? Math.max(0, opts.r0 / m - 0.05) : 0;
  const s1 = opts.r1 ? Math.max(0, opts.r1 / m - 0.05) : 0;
  const a = project(from.x + ux * s0, from.y + uy * s0);
  const b = project(to.x - ux * s1, to.y - uy * s1);
  const d = pathOf([a, b]);
  return opts.quiet
    ? [{ kind: 'path', d, stroke: 'ink-2', width: 1.2, dash: [1.2, 5.5], linecap: 'round', opacity: 0.42 }]
    : [{ kind: 'path', d, stroke: 'ink-2', width: 1.2, dash: [6, 5], opacity: 0.5 }];
}

/** SPEC §6 walker trail: round dots every 6 px along a ground polyline (`ink-2`, 1.4 px). */
export function walkerTrail(project: Project, points: readonly GroundPt[]): DisplayItem[] {
  if (points.length < 2) return [];
  const d = pathOf(points.map((p) => project(p.x, p.y)));
  return [{ kind: 'path', d, stroke: 'ink-2', width: 1.4, dash: [0.1, 6], linecap: 'round' }];
}
