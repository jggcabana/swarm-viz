/** Motion tokens (tokens.css): defaults and a pure parser over a CSS-variable reader. */
import type { MotionTokens } from '../../runtime/types.js';

export const DEFAULT_MOTION_TOKENS: MotionTokens = {
  xfade: 160,
  check: 160,
  hold: 400,
  fade: 320,
  hop: 200,
  leg: 640,
  legMin: 400,
  legMax: 900,
  crawlSpeed: 440,
  returnRatio: 0.67,
  pause: 120,
  drop: 180,
  blip: 600,
  chip: 700,
  settle: 240,
  crack: 160,
  busy: 2400,
  easeTravel: [0.45, 0, 0.25, 1],
  easeSettle: [0.22, 0.8, 0.3, 1],
  easeFade: [0.4, 0, 1, 1],
  easeBreathe: [0.37, 0, 0.63, 1],
};

const DURATIONS = {
  xfade: 'xfade',
  check: 'check',
  hold: 'hold',
  fade: 'fade',
  hop: 'hop',
  leg: 'leg',
  legMin: 'leg-min',
  legMax: 'leg-max',
  pause: 'pause',
  drop: 'drop',
  blip: 'blip',
  chip: 'chip',
  settle: 'settle',
  crack: 'crack',
  busy: 'busy',
} as const;

const EASES = {
  easeTravel: 'travel',
  easeSettle: 'settle',
  easeFade: 'fade',
  easeBreathe: 'breathe',
} as const;

/** "160ms" or "0.16s" -> ms; null when blank or invalid. */
export function parseDuration(text: string): number | null {
  const m = /^\s*(-?\d*\.?\d+)\s*(ms|s)\s*$/i.exec(text);
  if (!m) return null;
  const v = Number(m[1]) * (m[2]?.toLowerCase() === 's' ? 1000 : 1);
  return Number.isFinite(v) && v >= 0 ? v : null;
}

export function parseBezier(text: string): [number, number, number, number] | null {
  const m = /^\s*cubic-bezier\(([^)]*)\)\s*$/i.exec(text);
  if (!m) return null;
  const parts = (m[1] ?? '').split(',').map((s) => (s.trim() === '' ? NaN : Number(s.trim())));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [x1, y1, x2, y2] = parts as [number, number, number, number];
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) return null;
  return [x1, y1, x2, y2];
}

/** `read('--svz-dur-xfade')` returns the raw string ('' when unset). Falls back per field. */
export function parseMotionTokens(read: (name: string) => string): MotionTokens {
  const out: Record<string, unknown> = { ...DEFAULT_MOTION_TOKENS };
  for (const [key, name] of Object.entries(DURATIONS)) {
    const v = parseDuration(read(`--svz-dur-${name}`));
    if (v !== null) out[key] = v;
  }
  for (const [key, name] of Object.entries(EASES)) {
    const v = parseBezier(read(`--svz-ease-${name}`));
    if (v) out[key] = v;
  }
  const speed = /^\s*(\d*\.?\d+)\s*px\/s\s*$/i.exec(read('--svz-crawl-speed'));
  if (speed && Number(speed[1]) > 0) out['crawlSpeed'] = Number(speed[1]);
  const rawRatio = read('--svz-return-ratio').trim();
  const ratio = Number(rawRatio);
  if (rawRatio !== '' && Number.isFinite(ratio) && ratio > 0 && ratio <= 1) out['returnRatio'] = ratio;
  return out as unknown as MotionTokens;
}
