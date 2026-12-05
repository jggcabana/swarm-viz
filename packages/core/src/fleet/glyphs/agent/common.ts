/** Shared helpers for the agent glyph builders (ports of geometry/lib.py). */
import type { DisplayItem, PaintToken } from '../../../display/types.js';

/** lib.py `f()`: coordinates are rounded to 0.1 px. `+ 0` folds -0 into 0. */
export const r1 = (v: number): number => (Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-9)) / 10 + 0;

/** Path-data number: rounded to 0.1, no trailing ".0". */
export const f1 = (v: number): string => String(r1(v));

export type Item = DisplayItem;

/** Stroke-only line style shared by glyph strokes. */
export const roundStroke = (stroke: PaintToken, width: number) =>
  ({ stroke, width, linecap: 'round', linejoin: 'round' }) as const;

export function group(items: readonly DisplayItem[], tx: number, ty: number, extra?: { scale?: number; rotate?: number; className?: string }): DisplayItem {
  const transform: { tx?: number; ty?: number; rotate?: number; scale?: number } = {};
  if (tx) transform.tx = r1(tx);
  if (ty) transform.ty = r1(ty);
  if (extra?.rotate) transform.rotate = extra.rotate;
  if (extra?.scale !== undefined && extra.scale !== 1) transform.scale = extra.scale;
  return { kind: 'group', items, transform, ...(extra?.className ? { className: extra.className } : {}) };
}
