import type { DisplayItem } from '../../../display/types.js';
import { type Project, r1 } from './shared.js';

/** Screen-space rectangle in px that the dot grid fills (lib.py `Iso.dots`). */
export interface GroundBounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface GroundDotsOptions {
  /** Dot spacing in u (SPEC §2: 2). */
  step?: number;
  /** How many steps to scan either side of the origin (lib.py: 30). */
  span?: number;
}

/**
 * SPEC §2 ground: a dot of 1.6 px at every `step` u on x and y, `edge-2` at 70%.
 * One path of zero-length round-capped segments, as lib.py draws it. Dots within 6 px of the bounds are dropped.
 */
export function groundDots(bounds: GroundBounds, project: Project, opts: GroundDotsOptions = {}): DisplayItem[] {
  const step = opts.step ?? 2;
  const span = opts.span ?? 30;
  const d: string[] = [];
  for (let i = -span; i <= span; i++) {
    for (let j = -span; j <= span; j++) {
      const { sx, sy } = project(i * step, j * step);
      if (bounds.x0 + 6 < sx && sx < bounds.x1 - 6 && bounds.y0 + 6 < sy && sy < bounds.y1 - 6) {
        d.push(`M${r1(sx)} ${r1(sy)}h0`);
      }
    }
  }
  if (d.length === 0) return [];
  return [{ kind: 'path', d: d.join(''), stroke: 'edge-2', width: 1.6, linecap: 'round', opacity: 0.7 }];
}
