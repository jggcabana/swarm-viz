/** SPEC §10 task chip (lib.py `chip`, `chip_w`), centred on the origin. */
import type { DisplayItem, DisplayList, PaintToken } from '../../../display/types.js';
import type { TaskStatus } from '../../../model/types.js';
import { f1, r1 } from './common.js';

export const CHIP_HEIGHT = 15;

/** 22 px of padding and glyph plus 5.75 px per character. */
export const chipWidth = (ref: string): number => 22 + ref.length * 5.75;

/**
 * `queued` returns an empty list (not drawn on the Fleet stage). `cancelled`
 * has no style of its own: it draws as leased and the renderer fades it out
 * (SPEC §10, `--svz-dur-fade`).
 */
export function taskChip(ref: string, status: TaskStatus): DisplayList {
  if (status === 'queued') return [];
  const kind: 'lease' | 'done' | 'fail' = status === 'completed' ? 'done' : status === 'failed' ? 'fail' : 'lease';
  const tok: PaintToken = kind === 'done' ? 'state-success' : kind === 'fail' ? 'state-error' : 'state-running';
  const w = chipWidth(ref);
  const h = CHIP_HEIGHT;
  const x0 = -w / 2;
  const y0 = -h / 2;
  const gx = x0 + 8;
  const box = { kind: 'rect', x: r1(x0), y: y0, w: r1(w), h, rx: 2 } as const;
  const items: DisplayItem[] = [{ ...box, fill: 'ground-2' }];
  if (kind !== 'lease') items.push({ ...box, fill: tok, fillOpacity: kind === 'done' ? 0.18 : 0.12 });
  items.push({ ...box, stroke: tok, width: 1 });
  const glyph = { stroke: tok, width: 1.3, linecap: 'round', linejoin: 'round' } as const;
  if (kind === 'lease') items.push({ kind: 'circle', cx: r1(gx), cy: 0, r: 2.4, fill: tok });
  else if (kind === 'done')
    items.push({ kind: 'path', d: `M${f1(gx - 2.6)} 0L${f1(gx - 0.6)} 2.2L${f1(gx + 2.8)} -2.2`, ...glyph });
  else
    items.push({
      kind: 'path',
      d: `M${f1(gx - 2.2)} -2.2L${f1(gx + 2.2)} 2.2M${f1(gx + 2.2)} -2.2L${f1(gx - 2.2)} 2.2`,
      ...glyph,
    });
  items.push({ kind: 'text', x: r1(gx + 6), y: 3.4, text: ref, font: 'mono', size: 9.5, weight: 500, fill: 'ink' });
  if (kind === 'fail') {
    const cx = x0 + w * 0.68;
    items.push({
      kind: 'path',
      d: `M${f1(cx)} ${f1(y0)}L${f1(cx - 2.5)} -2L${f1(cx + 1.5)} 1L${f1(cx - 1)} ${f1(-y0)}`,
      stroke: tok, width: 1.2, linecap: 'round', linejoin: 'round',
    });
    return [{ kind: 'group', items, transform: { rotate: -4 } }];
  }
  return items;
}
