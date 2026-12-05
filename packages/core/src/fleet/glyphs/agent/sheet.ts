/**
 * Contact sheet of every agent glyph, compared by eye with
 * docs/design/swarmviz/reference/Agent.dc.html and Parts.dc.html. Specimens are
 * drawn 2x with the 1x stroke widths left as built (the reference does the same
 * with non-scaling strokes only for enlarged detail views).
 */
import { toSvgDocument } from '../../../display/serialize.js';
import type { DisplayItem, DisplayList } from '../../../display/types.js';
import type { AgentStatus, MessageKind, TaskStatus } from '../../../model/types.js';
import { agentGlyph, STATUS_BADGE_NAME } from './agent.js';
import { chipWidth, taskChip } from './chip.js';
import { markTile } from './marks.js';
import { ackCheck, pending, plusBadge, token } from './tokens.js';

const STATUSES: AgentStatus[] = ['idle', 'busy', 'awaiting-approval', 'blocked', 'stalled', 'failed', 'exhausted', 'paused', 'offline', 'unknown'];
const PROVIDERS = ['anthropic', 'openai', 'deepseek', 'qwen', 'google', 'unknown'];

const at = (x: number, y: number, s: number, items: DisplayList): DisplayItem => ({
  kind: 'group', items, transform: { tx: x, ty: y, ...(s !== 1 ? { scale: s } : {}) },
});
const label = (x: number, y: number, text: string, o: { anchor?: 'start' | 'middle' | 'end'; ink?: boolean; size?: number } = {}): DisplayItem => ({
  kind: 'text', x, y, text, font: 'mono', size: o.size ?? 10, anchor: o.anchor ?? 'start', fill: o.ink ? 'ink' : 'ink-2',
});
const rule = (y: number, w: number): DisplayItem => ({ kind: 'path', d: `M24 ${y}H${w - 24}`, stroke: 'edge', width: 1 });

export const SHEET_WIDTH = 920;

export function buildSheet(theme: 'dark' | 'light', css: string): string {
  const out: DisplayItem[] = [];
  let y = 30;
  out.push(label(24, y, `SwarmViz agent glyphs (SVZ-003), ${theme}`, { ink: true, size: 12 }));
  y += 22;

  // 1. status x {controller, sub-agent, stale controller, stale sub-agent}
  out.push(label(24, y, 'STATUS', { size: 10 }));
  const cols = [
    ['controller', false, false],
    ['sub-agent', true, false],
    ['stale', false, true],
    ['stale sub', true, true],
  ] as const;
  cols.forEach(([name], i) => out.push(label(250 + i * 150, y, name, { anchor: 'middle' })));
  y += 12;
  for (const status of STATUSES) {
    const rowY = y + 50;
    out.push(label(24, rowY - 16, status, { ink: true, size: 11 }));
    out.push(label(24, rowY - 3, STATUS_BADGE_NAME[status]));
    cols.forEach(([, sub, stale], i) => {
      const k = sub ? 0.62 : 1;
      out.push(
        at(250 + i * 150, rowY, 2, agentGlyph({ status, sub, stale, k, mark: { provider: 'anthropic' }, selected: false })),
      );
    });
    // selected controller, facing left
    out.push(at(850, rowY, 2, agentGlyph({ status, facing: -1, selected: true, mark: { provider: 'openai', set: 'ascii' } })));
    y += 66;
  }
  out.push(label(850, y - 66 * STATUSES.length - 12, 'selected, left', { anchor: 'middle' }));
  out.push(rule(y - 4, SHEET_WIDTH));
  y += 18;

  // 2. marks
  out.push(label(24, y, 'MARKS (logo, ascii, monogram) x provider', { size: 10 }));
  y += 12;
  (['logo', 'ascii', 'monogram'] as const).forEach((set, r) => {
    out.push(label(24, y + 34 + r * 54, set, { ink: true }));
    PROVIDERS.forEach((p, i) => {
      out.push(at(190 + i * 120, y + 30 + r * 54, 3, markTile(p, set)));
      if (r === 0) out.push(label(190 + i * 120, y - 4, p, { anchor: 'middle' }));
    });
  });
  y += 3 * 54 + 8;
  out.push(rule(y - 4, SHEET_WIDTH));
  y += 18;

  // 3. tokens and pending
  out.push(label(24, y, 'TOKENS', { size: 10 }));
  const kinds: MessageKind[] = ['work', 'question', 'status', 'other'];
  kinds.forEach((kind, i) => {
    out.push(at(190 + i * 100, y + 34, 3, token(kind)));
    out.push(label(190 + i * 100, y + 64, kind, { anchor: 'middle' }));
  });
  out.push(at(640, y + 34, 3, ackCheck()));
  out.push(label(640, y + 64, 'ack check', { anchor: 'middle' }));
  y += 84;
  out.push(label(24, y, 'PENDING (cap 2)', { size: 10 }));
  const stacks: [string, MessageKind[]][] = [
    ['1', ['work']],
    ['2', ['work', 'question']],
    ['5, +3', ['work', 'question', 'status', 'other', 'work']],
  ];
  stacks.forEach(([name, list], i) => {
    const x = 190 + i * 150;
    out.push(at(x, y + 100, 3, [...agentGlyph({ status: 'idle' }), ...pending(list, 2, 1)]));
    out.push(label(x, y + 124, name, { anchor: 'middle' }));
  });
  out.push(at(640, y + 100, 3, [...agentGlyph({ status: 'idle' }), ...pending(['work', 'status'], 2, 1, { acked: 0 })]));
  out.push(label(640, y + 124, 'acked slot 0', { anchor: 'middle' }));
  out.push(at(790, y + 100, 3, [...agentGlyph({ status: 'idle' }), ...pending([], 2, 1, { unknown: true })]));
  out.push(label(790, y + 124, 'count unknown', { anchor: 'middle' }));
  y += 144;
  out.push(rule(y - 4, SHEET_WIDTH));
  y += 18;

  // 4. chips
  out.push(label(24, y, 'TASK CHIP', { size: 10 }));
  const statuses: TaskStatus[] = ['queued', 'leased', 'running', 'completed', 'failed', 'cancelled'];
  statuses.forEach((st, i) => {
    const x = 110 + i * 135;
    out.push(at(x, y + 26, 2, taskChip('PAN-101', st)));
    out.push(label(x, y + 56, st === 'queued' ? 'queued (not drawn)' : st === 'cancelled' ? 'cancelled (fades)' : st, { anchor: 'middle' }));
  });
  out.push(label(24, y + 76, `width = 22 + 5.75 x chars (PAN-101 = ${chipWidth('PAN-101')} px), height 15`));
  y += 96;
  out.push(rule(y - 4, SHEET_WIDTH));
  y += 18;

  // 5. badges
  out.push(label(24, y, 'CLUSTER BADGE', { size: 10 }));
  ['+1', '+4', '+12', '+?'].forEach((t, i) => {
    out.push(at(190 + i * 120, y + 22, 3, plusBadge(t)));
    out.push(label(190 + i * 120, y + 54, t === '+?' ? '+? (count unknown)' : t, { anchor: 'middle' }));
  });
  out.push(label(24, y + 74, 'never +0'));
  y += 94;

  return toSvgDocument(out, { width: SHEET_WIDTH, height: y, theme, css });
}
