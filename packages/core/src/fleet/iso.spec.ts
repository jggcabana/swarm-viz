import { describe, expect, it } from 'vitest';
import { project, unprojectGround } from './iso.js';

describe('iso', () => {
  it('matches Iso.p in lib.py (hand-derived)', () => {
    // S=48, origin (100, 50): x=6.66, y=-2.34, z=1.75
    // sx = 100 + 9*48 = 532 ; sy = 50 + 4.32*24 - 84 = 69.68
    const p = project(6.66, -2.34, 1.75, 48, { x: 100, y: 50 });
    expect(p.sx).toBeCloseTo(532, 9);
    expect(p.sy).toBeCloseTo(69.68, 9);
  });

  it('puts the origin at the origin and +x down-right, +y down-left', () => {
    const o = { x: 10, y: 20 };
    expect(project(0, 0, 0, 30, o)).toEqual({ sx: 10, sy: 20 });
    expect(project(1, 0, 0, 30, o)).toEqual({ sx: 40, sy: 35 });
    expect(project(0, 1, 0, 30, o)).toEqual({ sx: -20, sy: 35 });
    expect(project(0, 0, 1, 30, o)).toEqual({ sx: 10, sy: -10 });
  });

  it('inverts on the ground plane', () => {
    const o = { x: 321, y: 123 };
    const s = project(-3.25, 5.5, 0, 31, o);
    const g = unprojectGround(s.sx, s.sy, 31, o);
    expect(g.x).toBeCloseTo(-3.25, 9);
    expect(g.y).toBeCloseTo(5.5, 9);
  });
});
