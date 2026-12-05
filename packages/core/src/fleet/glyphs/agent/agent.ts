/**
 * SPEC §7 Agent creature (lib.py `agent`, `state_glyph`). A pure builder: a
 * DisplayList in px around the agent's feet (0, 0), paint as token names. The
 * body+eyes subtree of a busy, non-stale agent is the `svz-busy` group (SPEC
 * §12.5); nothing else carries a loop class.
 */
import type { DisplayItem, DisplayList, PaintToken } from '../../../display/types.js';
import type { AgentStatus } from '../../../model/types.js';
import type { MarkSet } from '../../types.js';
import { f1, group, r1, roundStroke } from './common.js';
import { hatchPath } from './hatch.js';
import { markTile } from './marks.js';

export interface AgentMark {
  provider?: string;
  /** Default 'logo'. */
  set?: MarkSet;
  /** `renderMark` host override result; non-null replaces the inner glyph. */
  inner?: DisplayList | null;
}

export interface AgentGlyphOptions {
  status: AgentStatus;
  /** Sub-agent: heavier strokes, no mark slot, no badge when idle or busy. */
  sub?: boolean;
  /** The machine is stale: frozen, hatched, tilted -7 degrees. */
  stale?: boolean;
  /** 1 faces right, -1 left. Default 1. */
  facing?: 1 | -1;
  /** Agent scale (controller 1, sub-agent 0.62). Default 1. */
  k?: number;
  mark?: AgentMark;
  selected?: boolean;
}

/** SPEC §7 colour column. */
export const STATUS_TOKEN: Record<AgentStatus, PaintToken> = {
  idle: 'ink-2',
  busy: 'state-running',
  'awaiting-approval': 'state-attention',
  blocked: 'state-attention',
  stalled: 'state-attention',
  failed: 'state-error',
  exhausted: 'state-warning',
  paused: 'ink-2',
  offline: 'ink-2',
  unknown: 'state-unknown',
};

/** Text name of each status glyph shape, for docs and describe(). */
export const STATUS_BADGE_NAME: Record<AgentStatus, string> = {
  idle: 'hollow ring',
  busy: 'filled dot',
  'awaiting-approval': 'flag',
  blocked: 'bar',
  stalled: 'hourglass',
  failed: 'cross on solid badge',
  exhausted: 'empty battery',
  paused: 'pause bars',
  offline: 'power',
  unknown: 'question mark',
};

/** Glyph inside the state badge, origin at the badge centre (r 5.6). */
export function stateGlyph(status: AgentStatus, sub = false): DisplayList {
  const sc = STATUS_TOKEN[status];
  const st = (w: number) => roundStroke(sc, sub ? 1.8 : w);
  switch (status) {
    case 'busy':
      return [{ kind: 'circle', cx: 0, cy: 0, r: 2.3, fill: sc }];
    case 'idle':
      return [{ kind: 'circle', cx: 0, cy: 0, r: 2.1, ...st(1.3) }];
    case 'awaiting-approval':
      return [
        { kind: 'path', d: 'M-1.9 3.1V-3.2', ...st(1.3) },
        { kind: 'path', d: 'M-1.9 -3.2L2.9 -1.8L-1.9 -0.3Z', fill: sc },
      ];
    case 'blocked':
      return [{ kind: 'path', d: 'M-2.9 0H2.9', ...st(1.9) }];
    case 'stalled':
      return [{ kind: 'path', d: 'M-2.3 -3H2.3L-2.3 3H2.3Z', ...st(1.3) }];
    case 'failed':
      return [{ kind: 'path', d: 'M-2.2 -2.2L2.2 2.2M2.2 -2.2L-2.2 2.2', ...roundStroke('ground', sub ? 1.8 : 1.6) }];
    case 'exhausted':
      return [
        { kind: 'rect', x: -3.3, y: -1.9, w: 5.6, h: 3.8, rx: 0.6, ...st(1.3) },
        { kind: 'rect', x: 2.6, y: -0.9, w: 1.1, h: 1.8, fill: sc },
      ];
    case 'paused':
      return [{ kind: 'path', d: 'M-1.3 -2.5V2.5M1.3 -2.5V2.5', ...st(1.3) }];
    case 'offline':
      return [{ kind: 'path', d: 'M-2 -1.8A2.7 2.7 0 1 0 2 -1.8M0 -3.3V-0.3', ...st(1.3) }];
    case 'unknown':
      return [{ kind: 'text', x: 0, y: 2.9, text: '?', font: 'mono', size: 8, weight: 600, anchor: 'middle', fill: sc }];
  }
}

function eyes(status: AgentStatus, stale: boolean, lx: number, rx: number, cy: number): DisplayItem[] {
  const line = (d: string): DisplayItem => ({ kind: 'path', d, ...roundStroke('ink', 1.2) });
  const pill = (x: number, y: number, h = 3.4): DisplayItem => ({
    kind: 'rect', x: r1(x - 0.9), y: r1(y - h / 2), w: 1.8, h: r1(h), rx: 0.9, fill: 'ink',
  });
  const dot = (x: number): DisplayItem => ({ kind: 'circle', cx: r1(x), cy: r1(cy), r: 1.45, fill: 'ink' });
  const p = (...v: number[]) => v.map(f1);
  if (status === 'unknown') return [];
  if (stale || status === 'offline') return [line(`M${f1(lx - 1.3)} ${f1(cy)}h2.6M${f1(rx - 1.3)} ${f1(cy)}h2.6`)];
  switch (status) {
    case 'failed': {
      const d = 1.35;
      const x = (cx: number) =>
        `M${p(cx - d, cy - d).join(' ')}L${p(cx + d, cy + d).join(' ')}M${p(cx + d, cy - d).join(' ')}L${p(cx - d, cy + d).join(' ')}`;
      return [line(x(lx) + x(rx))];
    }
    case 'blocked':
      return [
        line(
          `M${p(lx - 2, cy - 3.6).join(' ')}L${p(lx + 1.5, cy - 2.2).join(' ')}M${p(rx + 2, cy - 3.6).join(' ')}L${p(rx - 1.5, cy - 2.2).join(' ')}`,
        ),
        pill(lx, cy + 0.5, 2.2),
        pill(rx, cy + 0.5, 2.2),
      ];
    case 'awaiting-approval': {
      const brow = (x: number) =>
        `M${p(x - 1.6, cy - 3.4).join(' ')}Q${p(x, cy - 4.8).join(' ')} ${p(x + 1.6, cy - 3.4).join(' ')}`;
      return [line(brow(lx) + brow(rx)), pill(lx, cy - 0.8), pill(rx, cy - 0.8)];
    }
    case 'stalled':
      return [dot(lx), dot(rx)];
    case 'exhausted': {
      const arc = (x: number) =>
        `M${p(x - 1.5, cy - 0.4).join(' ')}Q${p(x, cy + 1.3).join(' ')} ${p(x + 1.5, cy - 0.4).join(' ')}`;
      return [line(arc(lx) + arc(rx))];
    }
    case 'paused':
      return [pill(lx, cy + 0.6, 1.6), pill(rx, cy + 0.6, 1.6)];
    default:
      return [pill(lx, cy), pill(rx, cy)];
  }
}

const SITTING: readonly AgentStatus[] = ['idle', 'exhausted', 'offline'];

/** Build an agent creature at the local origin (its feet). */
export function agentGlyph(o: AgentGlyphOptions): DisplayList {
  const { status } = o;
  const sub = o.sub ?? false;
  const stale = o.stale ?? false;
  const facing = o.facing ?? 1;
  const k = o.k ?? 1;
  const sc = STATUS_TOKEN[status];
  const sit = SITTING.includes(status) && !stale;
  const by = -18 + (sit ? 2 : 0);
  const out: DisplayItem[] = [];

  if (o.status === 'stalled')
    out.push({ kind: 'ellipse', cx: 0, cy: 0, rx: 12, ry: 4.2, stroke: sc, width: 1, dash: [3, 2.5] });
  if (o.selected) out.push({ kind: 'ellipse', cx: 0, cy: 0, rx: 13, ry: 4.6, stroke: 'ink', width: 1.2 });
  out.push({ kind: 'ellipse', cx: 0, cy: 0, rx: 8.5, ry: 2.8, fill: 'ink', opacity: 0.12 });

  // legs
  const legW = sub ? 1.9 : 1.35;
  const legD = stale || status === 'stalled' ? 'M-3.4 -4L-5.6 0M3.4 -4L4.6 -1.2' : sit ? 'M-6 -1.2H-2.6M2.6 -1.2H6' : 'M-3.4 -4V0M3.4 -4V0';
  const legs: DisplayItem = { kind: 'path', d: legD, ...roundStroke('ink-2', legW), ...(status === 'offline' ? { strokeOpacity: 0.6 } : {}) };

  // body
  const bodyW = sub ? 1.9 : status === 'failed' ? 1.6 : 1.35;
  const rect = { kind: 'rect', x: -8, y: by, w: 16, h: 14, rx: 4.5 } as const;
  const body: DisplayItem[] = [];
  if (status === 'offline' && !stale) body.push({ ...rect, fill: 'ground' });
  else if (status !== 'unknown' || stale) body.push({ ...rect, fill: 'ground-2' });
  if (status === 'failed' && !stale) body.push({ ...rect, fill: 'state-error', fillOpacity: 0.16 });
  if (stale) body.push({ kind: 'path', d: hatchPath(-8, by, 16, 14, 4.5), stroke: 'ink-2', width: 0.9, opacity: 0.7 });
  body.push({
    ...rect,
    stroke: sc,
    width: bodyW,
    ...(stale ? { dash: [4, 2] } : status === 'unknown' ? { dash: [2.6, 2] } : {}),
  });

  const cy = by + 6.1;
  const ex = 0.9 * facing;
  const face = eyes(status, stale, -3.8 + ex, 3.8 + ex, cy);
  if (status === 'failed')
    face.push({ kind: 'path', d: `M-1 ${f1(by)}L1.2 ${f1(by + 4.5)}L-1.2 ${f1(by + 7.5)}L1 ${f1(by + 14)}`, ...roundStroke('state-error', 1.2) });

  const bodyEyes: DisplayItem = { kind: 'group', items: [...body, ...face], ...(status === 'busy' && !stale ? { className: 'svz-busy' } : {}) };
  const parts: DisplayItem[] = [legs, bodyEyes];

  if (!sub) parts.push(group(markTile(o.mark?.provider, o.mark?.set ?? 'logo', o.mark?.inner), -6.6, by - 3.6));
  if (!(sub && (status === 'idle' || status === 'busy'))) {
    const badge: DisplayItem = {
      kind: 'circle', cx: 0, cy: 0, r: 5.6,
      fill: status === 'failed' ? 'state-error' : 'ground-2',
      stroke: sc, width: sub ? 1.6 : 1.15,
      ...(status === 'unknown' ? { dash: [2, 1.5] } : {}),
    };
    parts.push(group([badge, ...stateGlyph(status, sub)], 7.2, by - 3.2));
  }

  out.push(stale ? group(parts, 0, 0, { rotate: -7 }) : status === 'failed' ? group(parts, 0, 0, { rotate: 9 }) : { kind: 'group', items: parts });
  if (stale) {
    out.push(
      group(
        [
          { kind: 'circle', cx: 0, cy: 0, r: 4.6, fill: 'ground-2', stroke: 'ink-2', width: 1.1 },
          { kind: 'path', d: 'M0 -2.5V0L1.8 1.1', stroke: 'ink-2', width: 1.1, linecap: 'round' },
        ],
        -12.5,
        -5,
      ),
    );
  }
  return [group(out, 0, 0, { scale: k })];
}
