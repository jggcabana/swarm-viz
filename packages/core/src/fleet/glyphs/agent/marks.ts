/** SPEC §8 mark slot (lib.py `mark_tile`, `mark_logo_inner`). Placeholders only; no brand artwork. */
import type { DisplayItem, DisplayList } from '../../../display/types.js';
import type { MarkSet } from '../../types.js';
import { r1, roundStroke } from './common.js';

type ProviderKey = 'anthropic' | 'openai' | 'deepseek' | 'qwen' | 'google' | 'unknown';

const PROVIDERS: Record<ProviderKey, { ascii: string; mono: string }> = {
  anthropic: { ascii: 'ant', mono: 'A' },
  openai: { ascii: 'oai', mono: 'O' },
  deepseek: { ascii: 'dsk', mono: 'D' },
  qwen: { ascii: 'qwn', mono: 'Q' },
  google: { ascii: 'ggl', mono: 'G' },
  unknown: { ascii: '?', mono: '?' },
};

export function normalizeProvider(provider: string | undefined): ProviderKey {
  const p = provider?.trim().toLowerCase();
  return p && p !== 'unknown' && p in PROVIDERS ? (p as ProviderKey) : 'unknown';
}

const ink = (width = 1.15) => roundStroke('ink', width);

const question = (): DisplayItem => ({
  kind: 'text', x: 0, y: 2.6, text: '?', font: 'mono', size: 7.5, weight: 600, anchor: 'middle', fill: 'state-unknown',
});

/** Placeholder glyph inside the 11x11 slot, origin at the slot centre. */
export function markLogoInner(provider: string | undefined): DisplayList {
  switch (normalizeProvider(provider)) {
    case 'anthropic':
      return [
        { kind: 'circle', cx: 0, cy: 0, r: 3.1, ...ink() },
        { kind: 'circle', cx: 0, cy: 0, r: 1, fill: 'ink' },
      ];
    case 'openai':
      return [{ kind: 'path', d: 'M-2.9 2.6V0.4M0 2.6V-2.6M2.9 2.6V-1', ...ink() }];
    case 'google':
      return [{ kind: 'path', d: 'M0 -3L3.2 2.5H-3.2Z', ...ink() }];
    case 'deepseek':
      return [{ kind: 'path', d: 'M-1.6 -3A3 3 0 0 1 -1.6 3Z', ...ink() }];
    case 'qwen':
      return [-1.7, 1.7].flatMap((cy) =>
        [-1.7, 1.7].map((cx): DisplayItem => ({ kind: 'circle', cx, cy, r: 1.05, fill: 'ink' })),
      );
    default:
      return [question()];
  }
}

/**
 * The mark slot centred at the origin. `inner`, when non-null, is the host's
 * `renderMark` result and replaces the built-in inner glyph (the tile stays).
 * ASCII grows to fit (3 letters is 16.8 px wide); the unknown tile is dashed.
 */
export function markTile(provider: string | undefined, set: MarkSet = 'logo', inner?: DisplayList | null): DisplayList {
  const key = normalizeProvider(provider);
  const unk = key === 'unknown';
  const h = 11;
  const w = set === 'ascii' ? Math.max(h, 4.5 + PROVIDERS[key].ascii.length * 4.1) : h;
  const tile: DisplayItem = {
    kind: 'rect', x: r1(-w / 2), y: -h / 2, w: r1(w), h, rx: 1.5,
    ...(unk ? { stroke: 'state-unknown', dash: [2, 1.5], width: 1 } : { fill: 'ground-2', stroke: 'ink-2', width: 1 }),
  };
  let body: DisplayList;
  if (inner) body = inner;
  else if (set === 'logo') body = markLogoInner(key);
  else if (unk) body = [question()];
  else if (set === 'ascii')
    body = [{ kind: 'text', x: 0, y: 2.3, text: PROVIDERS[key].ascii, font: 'mono', size: 6.6, weight: 600, anchor: 'middle', fill: 'ink' }];
  else
    body = [{ kind: 'text', x: 0, y: 3, text: PROVIDERS[key].mono, font: 'sans', size: 8.5, weight: 600, anchor: 'middle', fill: 'ink' }];
  return [tile, ...body];
}
