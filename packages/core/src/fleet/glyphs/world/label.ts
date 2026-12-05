import type { DisplayItem, PaintToken } from '../../../display/types.js';
import { type LabelState, type Pt, r1 } from './shared.js';

const STATE_TOKEN: Record<LabelState, PaintToken> = {
  online: 'state-success',
  stale: 'state-warning',
  offline: 'state-error',
  unknown: 'state-unknown',
  hub: 'ink-2',
};

/** lib.py `machine_glyph`: the state mark on the label line (r about 4), centred at (cx, cy). */
export function machineGlyph(state: LabelState, cx: number, cy: number): DisplayItem[] {
  const c = STATE_TOKEN[state];
  const ring = { stroke: c, width: 1.3, linecap: 'round', linejoin: 'round' } as const;
  let items: DisplayItem[];
  switch (state) {
    case 'online':
      items = [{ kind: 'circle', cx: 0, cy: 0, r: 3.2, fill: c }];
      break;
    case 'stale':
      items = [
        { kind: 'circle', cx: 0, cy: 0, r: 3.8, ...ring },
        { kind: 'path', d: 'M0 -2 V0 L1.5 1', ...ring },
      ];
      break;
    case 'offline':
      items = [{ kind: 'path', d: 'M-2.2 -2 A3 3 0 1 0 2.2 -2 M0 -3.8 V-.4', ...ring }];
      break;
    case 'unknown':
      items = [
        { kind: 'circle', cx: 0, cy: 0, r: 3.8, stroke: c, width: 1.3, dash: [2, 1.6] },
        { kind: 'text', x: 0, y: 2.5, text: '?', font: 'mono', size: 7, weight: 600, anchor: 'middle', fill: c },
      ];
      break;
    case 'hub':
      items = [
        { kind: 'circle', cx: 0, cy: 0, r: 3.4, ...ring },
        { kind: 'circle', cx: 0, cy: 0, r: 1.2, fill: c },
      ];
      break;
  }
  return [{ kind: 'group', transform: { tx: r1(cx), ty: r1(cy) }, items }];
}

/**
 * SPEC §5 label (lib.py fleet.label_block). `anchor` is the machine's front-bottom corner on screen
 * (project(x + w, y + d, 0)). Name: mono 11/500 `ink`, centred 19 px below. State line: mono 10 in the
 * state colour with its glyph, 14 px lower than the name baseline. An empty `meta` drops the state line
 * (SPEC §3: online machines at density). Callers put the age in `meta` (`stale · 6m`).
 */
export function machineLabel(name: string, state: LabelState, meta: string, anchor: Pt): DisplayItem[] {
  const ny = anchor.sy + 19;
  const out: DisplayItem[] = [
    { kind: 'text', x: r1(anchor.sx), y: r1(ny), text: name, font: 'mono', size: 11, weight: 500, anchor: 'middle', fill: 'ink' },
  ];
  if (meta) {
    const tw = meta.length * 6;
    const x0 = anchor.sx - (tw + 13) / 2;
    out.push({
      kind: 'group',
      items: [
        ...machineGlyph(state, x0 + 4, ny + 10.5),
        { kind: 'text', x: r1(x0 + 13), y: r1(ny + 14), text: meta, font: 'mono', size: 10, fill: STATE_TOKEN[state] },
      ],
    });
  }
  return out;
}
