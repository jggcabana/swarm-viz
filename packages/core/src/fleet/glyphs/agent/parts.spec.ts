import { describe, expect, it } from 'vitest';
import { toSvgMarkup } from '../../../display/serialize.js';
import type { MessageKind, TaskStatus } from '../../../model/types.js';
import { chipWidth, taskChip } from './chip.js';
import { markTile } from './marks.js';
import { ackCheck, pending, plusBadge, token } from './tokens.js';

const svg = toSvgMarkup;

describe('markTile (SPEC §8, lib.py mark_tile)', () => {
  it('logo tile is 11x11 r 1.5 on ground-2 with a 1px ink-2 rule', () => {
    expect(svg(markTile('anthropic', 'logo'))).toBe(
      '<rect x="-5.5" y="-5.5" width="11" height="11" rx="1.5" fill="var(--svz-ground-2)" stroke="var(--svz-ink-2)" stroke-width="1"/>' +
        '<circle cx="0" cy="0" r="3.1" fill="none" stroke="var(--svz-ink)" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="0" cy="0" r="1" fill="var(--svz-ink)"/>',
    );
  });

  it('placeholder table: logo, ascii and monogram per provider', () => {
    const table: [string, string, string][] = [
      ['anthropic', 'ant', 'A'], ['openai', 'oai', 'O'], ['deepseek', 'dsk', 'D'], ['qwen', 'qwn', 'Q'], ['google', 'ggl', 'G'],
    ];
    for (const [p, a, m] of table) {
      expect(svg(markTile(p, 'ascii'))).toContain(`>${a}</text>`);
      expect(svg(markTile(p, 'monogram'))).toContain(`>${m}</text>`);
    }
    expect(svg(markTile('openai', 'logo'))).toContain('M-2.9 2.6V0.4M0 2.6V-2.6M2.9 2.6V-1');
    expect(svg(markTile('google', 'logo'))).toContain('M0 -3L3.2 2.5H-3.2Z');
    expect(svg(markTile('deepseek', 'logo'))).toContain('M-1.6 -3A3 3 0 0 1 -1.6 3Z');
    expect(svg(markTile('qwen', 'logo')).match(/r="1.05"/g)).toHaveLength(4);
  });

  it('ascii grows to fit: 3 letters is 16.8 px (about 17), "?" stays 11', () => {
    expect(svg(markTile('anthropic', 'ascii'))).toContain('<rect x="-8.4" y="-5.5" width="16.8" height="11"');
    expect(svg(markTile(undefined, 'ascii'))).toContain('width="11"');
  });

  it('unknown or missing provider is a dashed tile with "?", in every set, never a state colour for known ones', () => {
    for (const set of ['logo', 'ascii', 'monogram'] as const) {
      for (const p of [undefined, 'unknown', 'mistral']) {
        const s = svg(markTile(p, set));
        expect(s).toContain('stroke="var(--svz-state-unknown)" stroke-width="1" stroke-dasharray="2 1.5"');
        expect(s).toContain('>?</text>');
      }
    }
    for (const p of ['anthropic', 'openai', 'deepseek', 'qwen', 'google'])
      expect(svg(markTile(p, 'logo'))).not.toMatch(/state-(running|success|warning|attention|error)/);
  });

  it('a renderMark override replaces the inner glyph but not the tile', () => {
    const s = svg(markTile('anthropic', 'logo', [{ kind: 'circle', cx: 0, cy: 0, r: 4, fill: 'ink' }]));
    expect(s).toContain('<rect');
    expect(s).toContain('r="4"');
    expect(s).not.toContain('r="3.1"');
    expect(svg(markTile('anthropic', 'logo', null))).toContain('r="3.1"');
  });
});

describe('token (SPEC §9, lib.py token)', () => {
  it('shapes and message colours with a 1.2 px ground outline', () => {
    expect(svg(token('work'))).toBe(
      '<rect x="-3.5" y="-3.5" width="7" height="7" rx="1" fill="var(--svz-msg-work)" stroke="var(--svz-ground)" stroke-width="1.2" stroke-linejoin="round"/>',
    );
    // diamond half-diagonal 0.66 * 7 = 4.62 -> 4.6
    expect(svg(token('question'))).toBe(
      '<polygon points="0 -4.6 4.6 0 0 4.6 -4.6 0" fill="var(--svz-msg-question)" stroke="var(--svz-ground)" stroke-width="1.2" stroke-linejoin="round"/>',
    );
    // circle r 0.55 * 7 = 3.85 -> 3.9
    expect(svg(token('status'))).toContain('r="3.9" fill="var(--svz-msg-status)" stroke="var(--svz-ground)" stroke-width="1.2"');
  });

  it('other is a hollow circle in ink-2 (ADR 0005)', () => {
    const s = svg(token('other'));
    expect(s).toContain('fill="none" stroke="var(--svz-ink-2)" stroke-width="1.2"');
    expect(s).not.toContain('msg-');
  });

  it('size scales the token (carry point 7.5)', () => {
    expect(svg(token('work', 7.5))).toContain('x="-3.8" y="-3.8" width="7.5" height="7.5"');
  });
});

describe('ackCheck (lib.py ack_check)', () => {
  it('r 4: ground-2 disc with a success stroke and the check path', () => {
    expect(svg(ackCheck())).toBe(
      '<circle cx="0" cy="0" r="4" fill="var(--svz-ground-2)" stroke="var(--svz-state-success)" stroke-width="1.1"/>' +
        '<path d="M-1.8 0L-0.4 1.5L2 -1.5" fill="none" stroke="var(--svz-state-success)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    );
  });
});

describe('plusBadge (SPEC §7, lib.py plus_badge)', () => {
  it('+N: width 8 + 5.6 per char, ink-2 rule', () => {
    expect(svg(plusBadge('+12'))).toContain('<rect x="-12.4" y="-6.5" width="24.8" height="13" rx="2" fill="var(--svz-ground-2)" stroke="var(--svz-ink-2)" stroke-width="1"/>');
    expect(svg(plusBadge('+3'))).toContain('x="0" y="3.2"');
  });
  it('+? is dashed in state-unknown; +0 is never drawn', () => {
    const s = svg(plusBadge('+?'));
    expect(s).toContain('stroke="var(--svz-state-unknown)" stroke-width="1" stroke-dasharray="2 1.5"');
    expect(s).toContain('fill="var(--svz-state-unknown)"');
    expect(plusBadge('+0')).toEqual([]);
  });
});

describe('pending (SPEC §9, lib.py pending)', () => {
  it('two tokens sit in slots (-4, 6.5) and (5, 6.5), oldest first', () => {
    const s = svg(pending(['work', 'question'], 2, 1));
    expect(s).toContain('<rect x="-7.5" y="3" width="7" height="7"');
    expect(s).toContain('<polygon points="5 1.9 9.6 6.5 5 11.1 0.4 6.5"');
    expect(s).not.toContain('+');
  });

  it('past the cap the rest collapse into +N at (11k + 10, 6.5k)', () => {
    const s = svg(pending(['work', 'work', 'status', 'question', 'work'], 2, 1));
    expect(s).toContain('<g transform="translate(21 6.5)">');
    expect(s).toContain('>+3</text>');
    expect(svg(pending(['work', 'work', 'work'], 2, 0.62))).toContain('translate(16.8 4)');
  });

  it('k scales slots and token size; no tokens draws nothing', () => {
    expect(svg(pending(['work'], 2, 0.5))).toContain('<rect x="-3.8" y="1.5" width="3.5" height="3.5"');
    expect(pending([], 2, 1)).toEqual([]);
  });

  it('acked slot gains the check at (x + 5k, y - 4k) r 3.4k; unknown count adds +?', () => {
    const s = svg(pending(['work', 'status'], 2, 1, { acked: 0, unknown: true }));
    expect(s).toContain('cx="1" cy="2.5" r="3.4"');
    expect(s).toContain('translate(2 6.5)');
    expect(s).toContain('>+?</text>');
    expect(svg(pending(['work'], 2, 1, { faded: 0 }))).toContain('opacity="0.3"');
  });
});

describe('taskChip (SPEC §10, lib.py chip)', () => {
  it('width is 22 + 5.75 per character, height 15, r 2', () => {
    expect(chipWidth('PAN-101')).toBe(62.25);
    expect(chipWidth('A')).toBe(27.75);
    const s = svg(taskChip('PAN-101', 'running'));
    expect(s).toContain('<rect x="-31.1" y="-7.5" width="62.3" height="15" rx="2" fill="var(--svz-ground-2)"/>');
    expect(s).toContain('stroke="var(--svz-state-running)" stroke-width="1"');
    expect(s).toContain('<circle cx="-23.1" cy="0" r="2.4" fill="var(--svz-state-running)"/>');
    expect(s).toContain('<text x="-17.1" y="3.4"');
    expect(s).toContain('>PAN-101</text>');
  });

  it('leased and running look alike; completed has check + 18% success fill', () => {
    expect(svg(taskChip('X-1', 'leased'))).toBe(svg(taskChip('X-1', 'running')));
    const s = svg(taskChip('PAN-101', 'completed'));
    expect(s).toContain('fill="var(--svz-state-success)" fill-opacity="0.18"');
    expect(s).toContain('<path d="M-25.7 0L-23.7 2.2L-20.3 -2.2"');
  });

  it('failed: 12% error fill, cross, crack at 68% width, -4 degree tilt', () => {
    const s = svg(taskChip('PAN-101', 'failed'));
    expect(s.startsWith('<g transform="rotate(-4 0 0)">')).toBe(true);
    expect(s).toContain('fill="var(--svz-state-error)" fill-opacity="0.12"');
    expect(s).toContain('<path d="M-25.3 -2.2L-20.9 2.2M-20.9 -2.2L-25.3 2.2"');
    // x0 + 0.68 w = -31.125 + 42.33 = 11.2
    expect(s).toContain('<path d="M11.2 -7.5L8.7 -2L12.7 1L10.2 7.5"');
  });

  it('queued is not drawn on the Fleet stage; cancelled draws like leased for the renderer to fade', () => {
    expect(taskChip('PAN-101', 'queued')).toEqual([]);
    const statuses: TaskStatus[] = ['leased', 'running', 'completed', 'failed', 'cancelled'];
    for (const st of statuses) expect(taskChip('PAN-101', st).length).toBeGreaterThan(0);
    expect(svg(taskChip('A-1', 'cancelled'))).toBe(svg(taskChip('A-1', 'leased')));
  });
});

describe('snapshots', () => {
  it('parts', () => {
    const kinds: MessageKind[] = ['work', 'question', 'status', 'other'];
    expect(kinds.map((k) => svg(token(k))).join('\n')).toMatchSnapshot('tokens');
    expect(svg(pending(['work', 'question', 'status', 'other'], 2, 1, { acked: 1 }))).toMatchSnapshot('pending');
    expect((['leased', 'completed', 'failed'] as const).map((s) => svg(taskChip('PAN-101', s))).join('\n')).toMatchSnapshot('chips');
    expect(svg(plusBadge('+4')) + svg(plusBadge('+?'))).toMatchSnapshot('badges');
    expect(['logo', 'ascii', 'monogram'].map((s) => svg(markTile('qwen', s as 'logo'))).join('\n')).toMatchSnapshot('marks');
  });
});
