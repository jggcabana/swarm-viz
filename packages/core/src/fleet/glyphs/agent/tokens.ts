/** SPEC §9 message tokens, pending slots, ack check, +N badge (lib.py `token`, `pending`, `ack_check`, `plus_badge`). */
import type { DisplayItem, DisplayList } from '../../../display/types.js';
import type { MessageKind } from '../../../model/types.js';
import { group, r1 } from './common.js';

/** Pending-token slots, px from the controller's feet at k = 1 (SPEC §9). */
export const PENDING_SLOTS: readonly (readonly [number, number])[] = [
  [-4, 6.5],
  [5, 6.5],
];

const GROUND_OUTLINE = { stroke: 'ground', width: 1.2, linejoin: 'round' } as const;

/** A message token centred at (cx, cy); `s` is the work-square side (default 7 px). */
export function tokenAt(kind: MessageKind, cx: number, cy: number, s = 7): DisplayList {
  switch (kind) {
    case 'work':
      return [{ kind: 'rect', x: r1(cx - s / 2), y: r1(cy - s / 2), w: r1(s), h: r1(s), rx: 1, fill: 'msg-work', ...GROUND_OUTLINE }];
    case 'question': {
      const r = s * 0.66;
      return [
        {
          kind: 'polygon',
          points: [cx, cy - r, cx + r, cy, cx, cy + r, cx - r, cy].map(r1),
          fill: 'msg-question',
          ...GROUND_OUTLINE,
        },
      ];
    }
    case 'status':
      return [{ kind: 'circle', cx: r1(cx), cy: r1(cy), r: r1(s * 0.55), fill: 'msg-status', ...GROUND_OUTLINE }];
    default: {
      // ADR 0005: `other` is a hollow circle in ink-2, still ground-outlined so stacks separate.
      const r = r1(s * 0.55);
      return [
        { kind: 'circle', cx: r1(cx), cy: r1(cy), r, stroke: 'ground', width: 3.6 },
        { kind: 'circle', cx: r1(cx), cy: r1(cy), r, stroke: 'ink-2', width: 1.2 },
      ];
    }
  }
}

/** A token centred on the local origin. */
export const token = (kind: MessageKind, size = 7): DisplayList => tokenAt(kind, 0, 0, size);

/** The ack check badge (SPEC §12.2) centred at (cx, cy). */
export function ackCheckAt(cx: number, cy: number, r = 4): DisplayList {
  const d = `M${r1(cx - r * 0.45)} ${r1(cy)}L${r1(cx - r * 0.1)} ${r1(cy + r * 0.38)}L${r1(cx + r * 0.5)} ${r1(cy - r * 0.38)}`;
  return [
    { kind: 'circle', cx: r1(cx), cy: r1(cy), r: r1(r), fill: 'ground-2', stroke: 'state-success', width: 1.1 },
    { kind: 'path', d, stroke: 'state-success', width: 1.4, linecap: 'round', linejoin: 'round' },
  ];
}

export const ackCheck = (r = 4): DisplayList => ackCheckAt(0, 0, r);

/** Width of a `+N` badge for its text. */
export const plusBadgeWidth = (text: string): number => 8 + text.length * 5.6;

/**
 * `+N` cluster / pending badge centred on the origin. `+?` is the dashed unknown
 * variant. Never `+0`: that returns an empty list (SPEC §7).
 */
export function plusBadge(text: string): DisplayList {
  if (/^\+0+$/.test(text)) return [];
  const unk = text === '+?';
  const w = plusBadgeWidth(text);
  return [
    {
      kind: 'rect', x: r1(-w / 2), y: -6.5, w: r1(w), h: 13, rx: 2,
      ...(unk ? { fill: 'ground-2', stroke: 'state-unknown', dash: [2, 1.5], width: 1 } : { fill: 'ground-2', stroke: 'ink-2', width: 1 }),
    },
    { kind: 'text', x: 0, y: 3.2, text, font: 'mono', size: 9, weight: 500, anchor: 'middle', fill: unk ? 'state-unknown' : 'ink' },
  ];
}

export interface PendingOptions {
  /** Slot index whose token shows an ack check. */
  acked?: number;
  /** Slot index drawn faded (30%). */
  faded?: number;
  /** Pending count unknown: draw the dashed `+?` badge. */
  unknown?: boolean;
}

/**
 * Pending (unacked) tokens at a receiving controller's feet, origin at the feet
 * (SPEC §9). The first `cap` tokens take slots oldest first; the rest collapse
 * to `+N` at (11k + 10, 6.5k).
 */
export function pending(tokens: readonly MessageKind[], cap = 2, k = 1, opts: PendingOptions = {}): DisplayList {
  const out: DisplayItem[] = [];
  const shown = Math.min(cap, PENDING_SLOTS.length);
  tokens.slice(0, shown).forEach((kind, i) => {
    const [sx, sy] = PENDING_SLOTS[i]!;
    const x = sx * k;
    const y = sy * k;
    let items: DisplayItem[] = [...tokenAt(kind, x, y, 7 * k)];
    if (opts.acked === i) items = [...items, ...ackCheckAt(x + 5 * k, y - 4 * k, 3.4 * k)];
    out.push(opts.faded === i ? { kind: 'group', items, opacity: 0.3 } : { kind: 'group', items });
  });
  const extra = tokens.length - shown;
  if (extra > 0) out.push(group(plusBadge(`+${extra}`), 11 * k + 10, 6.5 * k));
  if (opts.unknown) out.push(group(plusBadge('+?'), 2 * k, 6.5 * k));
  return out;
}
