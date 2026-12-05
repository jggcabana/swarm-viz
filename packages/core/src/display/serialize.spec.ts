import { describe, expect, it } from 'vitest';
import { toSvgDocument, toSvgMarkup } from './serialize.js';

describe('toSvgMarkup', () => {
  it('writes paint as CSS custom properties, never colours', () => {
    const svg = toSvgMarkup([{ kind: 'circle', cx: 1, cy: 2, r: 2.3, fill: 'state-success', stroke: 'edge-2', width: 1.2, dash: [3, 3] }]);
    expect(svg).toBe(
      '<circle cx="1" cy="2" r="2.3" fill="var(--svz-state-success)" stroke="var(--svz-edge-2)" stroke-width="1.2" stroke-dasharray="3 3"/>',
    );
  });

  it('defaults to no fill and escapes text', () => {
    expect(toSvgMarkup([{ kind: 'rect', x: 0, y: 0, w: 4, h: 4 }])).toContain('fill="none"');
    expect(toSvgMarkup([{ kind: 'text', x: 0, y: 0, text: '<a&b>', font: 'mono', size: 11 }])).toContain('&lt;a&amp;b&gt;');
  });

  it('keys groups and applies transforms', () => {
    const svg = toSvgMarkup([
      { kind: 'group', key: 'agent:x', className: 'svz-busy', transform: { tx: 3, ty: 4, rotate: -7 }, items: [] },
    ]);
    expect(svg).toBe('<g data-key="agent:x" class="svz-busy" transform="translate(3 4) rotate(-7 0 0)"></g>');
  });

  it('wraps a themed document', () => {
    expect(toSvgDocument([], { width: 10, height: 10, theme: 'light' })).toContain('class="svz svz-light"');
  });
});
