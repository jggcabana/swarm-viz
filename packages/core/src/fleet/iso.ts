/**
 * Isometric projection (SPEC §2). Matches `Iso.p` in geometry/lib.py.
 * Pure: no DOM, no clock.
 */

import type { Project } from './glyphs/world/shared.js';

export interface IsoOrigin {
  readonly x: number;
  readonly y: number;
}

export interface ScreenPoint {
  readonly sx: number;
  readonly sy: number;
}

export interface GroundPoint {
  readonly x: number;
  readonly y: number;
}

/** World (x, y on the ground, z up, in iso units) to screen px. */
export function project(x: number, y: number, z: number, S: number, origin: IsoOrigin): ScreenPoint {
  return {
    sx: origin.x + (x - y) * S,
    sy: origin.y + ((x + y) * S) / 2 - z * S,
  };
}

/** Inverse on the ground plane (z = 0). */
export function unprojectGround(sx: number, sy: number, S: number, origin: IsoOrigin): GroundPoint {
  const a = (sx - origin.x) / S; // x - y
  const b = (2 * (sy - origin.y)) / S; // x + y
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** `project` bound to a scale and origin: the `Project` the glyph builders take. */
export function makeProject(S: number, origin: IsoOrigin): Project {
  return (x, y, z = 0) => project(x, y, z, S, origin);
}
