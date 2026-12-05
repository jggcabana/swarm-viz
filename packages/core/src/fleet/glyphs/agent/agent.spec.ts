import { describe, expect, it } from 'vitest';
import { toSvgMarkup } from '../../../display/serialize.js';
import type { DisplayItem } from '../../../display/types.js';
import type { AgentStatus } from '../../../model/types.js';
import { agentGlyph, STATUS_TOKEN } from './agent.js';

const STATUSES = Object.keys(STATUS_TOKEN) as AgentStatus[];
const svg = (o: Parameters<typeof agentGlyph>[0]) => toSvgMarkup(agentGlyph(o));
/** Markup with every colour token blanked, to compare shape and pose only. */
const shapeOnly = (o: Parameters<typeof agentGlyph>[0]) => svg(o).replace(/var\(--svz-[a-z0-9-]+\)/g, 'T');

function* walk(items: readonly DisplayItem[]): Generator<DisplayItem> {
  for (const it of items) {
    yield it;
    if (it.kind === 'group') yield* walk(it.items);
  }
}
const classes = (o: Parameters<typeof agentGlyph>[0]) =>
  [...walk(agentGlyph(o))].flatMap((i) => (i.kind === 'group' && i.className ? [i.className] : []));

describe('agentGlyph anatomy (lib.py agent, hand-derived)', () => {
  it('busy controller: stands, body y -18, eyes at y -11.9, ears above', () => {
    const s = svg({ status: 'busy' });
    expect(s).toContain('<ellipse cx="0" cy="0" rx="8.5" ry="2.8" fill="var(--svz-ink)" opacity="0.12"/>');
    expect(s).toContain('<path d="M-3.4 -4V0M3.4 -4V0"');
    expect(s).toContain('<rect x="-8" y="-18" width="16" height="14" rx="4.5" fill="var(--svz-ground-2)"/>');
    expect(s).toContain('<rect x="-8" y="-18" width="16" height="14" rx="4.5" fill="none" stroke="var(--svz-state-running)" stroke-width="1.35"/>');
    // lx = -3.8 + 0.9 facing; pill x = lx - 0.9 = -3.8, y = -11.9 - 1.7 = -13.6
    expect(s).toContain('<rect x="-3.8" y="-13.6" width="1.8" height="3.4" rx="0.9" fill="var(--svz-ink)"/>');
    expect(s).toContain('<g transform="translate(-6.6 -21.6)">');
    expect(s).toContain('<g transform="translate(7.2 -21.2)"><circle cx="0" cy="0" r="5.6" fill="var(--svz-ground-2)" stroke="var(--svz-state-running)" stroke-width="1.15"/>');
  });

  it('idle sits: body +2 px, short horizontal legs, eyes and ears follow', () => {
    const s = svg({ status: 'idle' });
    expect(s).toContain('<path d="M-6 -1.2H-2.6M2.6 -1.2H6"');
    expect(s).toContain('<rect x="-8" y="-16" width="16" height="14" rx="4.5" fill="var(--svz-ground-2)"/>');
    expect(s).toContain('<rect x="-3.8" y="-11.6" width="1.8" height="3.4"');
    expect(s).toContain('translate(-6.6 -19.6)');
    expect(s).toContain('translate(7.2 -19.2)');
  });

  it('facing mirrors the eye offset: -1 puts the centre at -4.7', () => {
    expect(svg({ status: 'busy', facing: -1 })).toContain('<rect x="-5.6" y="-13.6"');
    expect(svg({ status: 'busy', facing: -1 })).toContain('<rect x="2" y="-13.6"');
  });

  it('k scales the whole creature about its feet', () => {
    const s = svg({ status: 'busy', k: 0.62 });
    expect(s.startsWith('<g transform="scale(0.62)">')).toBe(true);
  });

  it('selection draws the ellipse rx 13 ry 4.6 in ink 1.2 px', () => {
    expect(svg({ status: 'idle', selected: true })).toContain('<ellipse cx="0" cy="0" rx="13" ry="4.6" fill="none" stroke="var(--svz-ink)" stroke-width="1.2"/>');
    expect(svg({ status: 'idle' })).not.toContain('rx="13"');
  });

  it('sub-agents drop the mark slot; idle and busy also drop the badge; strokes thicken', () => {
    const sub = svg({ status: 'idle', sub: true, k: 0.62 });
    expect(sub).not.toContain('translate(-6.6');
    expect(sub).not.toContain('r="5.6"');
    expect(sub).toContain('stroke-width="1.9"');
    const sub2 = svg({ status: 'failed', sub: true, k: 0.62 });
    expect(sub2).not.toContain('translate(-6.6');
    expect(sub2).toContain('r="5.6"');
    expect(sub2).toContain('stroke-width="1.6"'); // badge stroke
  });

  it('mark slot takes the provider, set and a host override', () => {
    expect(svg({ status: 'idle', mark: { provider: 'openai', set: 'ascii' } })).toContain('>oai</text>');
    expect(svg({ status: 'idle' })).toContain('>?</text>');
    const over = svg({ status: 'idle', mark: { provider: 'anthropic', inner: [{ kind: 'circle', cx: 0, cy: 0, r: 4.4, fill: 'ink' }] } });
    expect(over).toContain('r="4.4"');
    expect(over).not.toContain('r="3.1"');
  });
});

describe('agentGlyph status table (SPEC §7)', () => {
  const tok = (s: AgentStatus) => `var(--svz-${STATUS_TOKEN[s]})`;

  it('colour tokens follow the table', () => {
    expect(STATUS_TOKEN).toEqual({
      idle: 'ink-2', busy: 'state-running', 'awaiting-approval': 'state-attention', blocked: 'state-attention',
      stalled: 'state-attention', failed: 'state-error', exhausted: 'state-warning', paused: 'ink-2',
      offline: 'ink-2', unknown: 'state-unknown',
    });
    for (const s of STATUSES) expect(svg({ status: s })).toContain(`stroke="${tok(s)}"`);
  });

  it('badge glyphs', () => {
    expect(svg({ status: 'busy' })).toContain('<circle cx="0" cy="0" r="2.3" fill="var(--svz-state-running)"/>');
    expect(svg({ status: 'idle' })).toContain('r="2.1"');
    expect(svg({ status: 'awaiting-approval' })).toContain('M-1.9 -3.2L2.9 -1.8L-1.9 -0.3Z');
    expect(svg({ status: 'blocked' })).toContain('<path d="M-2.9 0H2.9"');
    expect(svg({ status: 'stalled' })).toContain('M-2.3 -3H2.3L-2.3 3H2.3Z');
    expect(svg({ status: 'exhausted' })).toContain('<rect x="2.6" y="-0.9" width="1.1" height="1.8"');
    expect(svg({ status: 'paused' })).toContain('M-1.3 -2.5V2.5M1.3 -2.5V2.5');
    expect(svg({ status: 'offline' })).toContain('M-2 -1.8A2.7 2.7 0 1 0 2 -1.8M0 -3.3V-0.3');
    expect(svg({ status: 'unknown' })).toContain('<text x="0" y="2.9"');
  });

  it('awaiting-approval raises brows and lifts eyes 0.8; blocked narrows to 2.2 and slants brows', () => {
    // cy = -18 + 6.1 = -11.9; pill y = cy - 0.8 - 1.7 = -14.4
    expect(svg({ status: 'awaiting-approval' })).toContain('<rect x="-3.8" y="-14.4" width="1.8" height="3.4"');
    // narrowed: h 2.2, centre cy + 0.5 = -11.4, y = -12.5
    expect(svg({ status: 'blocked' })).toContain('<rect x="-3.8" y="-12.5" width="1.8" height="2.2"');
    expect(svg({ status: 'blocked' })).toContain('M-4.9 -15.5L-1.4 -14.1');
  });

  it('stalled: round r 1.45 stare, mid-step legs, dashed ground ring rx 12 dash 3/2.5, still standing', () => {
    const s = svg({ status: 'stalled' });
    expect(s).toContain('r="1.45"');
    expect(s).toContain('<path d="M-3.4 -4L-5.6 0M3.4 -4L4.6 -1.2"');
    expect(s).toContain('<ellipse cx="0" cy="0" rx="12" ry="4.2" fill="none" stroke="var(--svz-state-attention)" stroke-width="1" stroke-dasharray="3 2.5"/>');
    expect(s).toContain('y="-18"');
  });

  it('failed: tilts 9 degrees, 16% error tint, 1.6 px outline, crack, X X eyes, solid badge, ground cross', () => {
    const s = svg({ status: 'failed' });
    expect(s).toContain('transform="rotate(9 0 0)"');
    expect(s).toContain('fill="var(--svz-state-error)" fill-opacity="0.16"');
    expect(s).toContain('stroke="var(--svz-state-error)" stroke-width="1.6"');
    expect(s).toContain('<path d="M-1 -18L1.2 -13.5L-1.2 -10.5L1 -4"');
    expect(s).toContain('<circle cx="0" cy="0" r="5.6" fill="var(--svz-state-error)"');
    expect(s).toContain('<path d="M-2.2 -2.2L2.2 2.2M2.2 -2.2L-2.2 2.2" fill="none" stroke="var(--svz-ground)" stroke-width="1.6"');
    // X X eye strokes at lx = -2.9, d = 1.35: M-4.3 -13.3
    expect(s).toContain('M-4.3 -13.3L-1.6 -10.6');
  });

  it('offline sits with a ground body, flat eyes and dimmed legs; unknown is a dashed hollow body with no eyes', () => {
    const off = svg({ status: 'offline' });
    expect(off).toContain('<rect x="-8" y="-16" width="16" height="14" rx="4.5" fill="var(--svz-ground)"/>');
    expect(off).toContain('M-4.2 -9.9h2.6M3.4 -9.9h2.6');
    expect(off).toContain('stroke-opacity="0.6"');
    const unk = svg({ status: 'unknown' });
    expect(unk).toContain('stroke="var(--svz-state-unknown)" stroke-width="1.35" stroke-dasharray="2.6 2"');
    expect(unk).not.toContain('<rect x="-3.8"');
    expect(unk).toContain('stroke-dasharray="2 1.5"'); // badge
  });
});

describe('agentGlyph stale pose (SPEC §7)', () => {
  const s = svg({ status: 'busy', stale: true });

  it('tilts -7, hatches the body, dashes the outline 4/2, flattens eyes, mid-step legs, clock tag', () => {
    expect(s).toContain('transform="rotate(-7 0 0)"');
    expect(s).toContain('stroke="var(--svz-ink-2)" stroke-width="0.9" opacity="0.7"');
    expect(s).toContain('stroke-dasharray="4 2"');
    expect(s).toContain('M-4.2 -11.9h2.6M3.4 -11.9h2.6');
    expect(s).toContain('<path d="M-3.4 -4L-5.6 0M3.4 -4L4.6 -1.2"');
    expect(s).toContain('<g transform="translate(-12.5 -5)"><circle cx="0" cy="0" r="4.6"');
    // the last-known badge stays
    expect(s).toContain('r="5.6"');
  });

  it('stands (does not sit) when stale, and never loops', () => {
    expect(svg({ status: 'idle', stale: true })).toContain('y="-18"');
    expect(classes({ status: 'busy', stale: true })).toEqual([]);
  });

  it('hatch lines are 45 degrees at a 3 px pitch and stay inside the body', () => {
    const d = [...walk(agentGlyph({ status: 'idle', stale: true }))].find((i) => i.kind === 'path' && i.width === 0.9);
    expect(d?.kind === 'path').toBe(true);
    const segs = (d as { d: string }).d.split('M').filter(Boolean);
    expect(segs.length).toBeGreaterThan(5);
    const xs: number[] = [];
    for (const seg of segs) {
      const [a, b] = seg.split('L').map((p) => p.split(' ').map(Number)) as [number[], number[]];
      expect(Math.abs(Math.abs(b[1]! - a[1]!) - Math.abs(b[0]! - a[0]!))).toBeLessThan(0.35);
      for (const [x, y] of [a, b] as [number, number][]) {
        expect(x).toBeGreaterThanOrEqual(-8.1);
        expect(x).toBeLessThanOrEqual(8.1);
        expect(y).toBeGreaterThanOrEqual(-18.1);
        expect(y).toBeLessThanOrEqual(-3.9);
      }
      xs.push((a[0]! + a[1]!) / Math.SQRT2);
    }
    // adjacent lines are 3 px apart along the normal
    const sorted = [...xs].sort((p, q) => p - q);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]! - sorted[i - 1]!).toBeCloseTo(3, 0);
  });
});

describe('svz-busy hook (SPEC §12.5)', () => {
  it('only a busy, non-stale agent carries the loop class, once, around body and eyes', () => {
    for (const status of STATUSES) {
      const c = classes({ status });
      expect(c).toEqual(status === 'busy' ? ['svz-busy'] : []);
    }
    expect(classes({ status: 'busy', sub: true, k: 0.62 })).toEqual(['svz-busy']);
    const busy = [...walk(agentGlyph({ status: 'busy' }))].find((i) => i.kind === 'group' && i.className === 'svz-busy');
    const inner = toSvgMarkup(busy && busy.kind === 'group' ? busy.items : []);
    expect(inner).toContain('<rect x="-8" y="-18"');
    expect(inner).toContain('width="1.8"');
    expect(inner).not.toContain('r="5.6"'); // badge stays outside the loop group
  });
});

describe('SPEC §1 never colour alone', () => {
  it('every status is a distinct shape or pose once colour tokens are blanked', () => {
    const shapes = STATUSES.map((status) => shapeOnly({ status }));
    expect(new Set(shapes).size).toBe(STATUSES.length);
    const stale = STATUSES.map((status) => shapeOnly({ status, stale: true }));
    expect(new Set(stale).size).toBe(STATUSES.length);
    const sub = STATUSES.filter((s) => s !== 'idle' && s !== 'busy').map((status) => shapeOnly({ status, sub: true }));
    expect(new Set(sub).size).toBe(sub.length);
  });

  it('is deterministic (no randomness, no clock)', () => {
    expect(svg({ status: 'blocked', stale: true })).toBe(svg({ status: 'blocked', stale: true }));
  });
});

describe('snapshots', () => {
  for (const status of STATUSES) {
    it(`${status} controller, sub-agent and stale`, () => {
      expect(svg({ status, mark: { provider: 'anthropic' } })).toMatchSnapshot('controller');
      expect(svg({ status, sub: true, k: 0.62 })).toMatchSnapshot('sub');
      expect(svg({ status, stale: true, selected: true })).toMatchSnapshot('stale');
    });
  }
});
