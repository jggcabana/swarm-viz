import { describe, expect, it } from 'vitest';
import { toSvgMarkup } from '../display/serialize.js';
import type { DisplayList } from '../display/types.js';
import { patch } from './render.js';

const NS = 'http://www.w3.org/2000/svg';
const mount = (): SVGSVGElement => document.createElementNS(NS, 'svg');

const list = (x: number): DisplayList => [
  { kind: 'path', d: 'M0 0L4 4', stroke: 'ink-2', width: 1.2, dash: [6, 5], opacity: 0.5 },
  {
    kind: 'group',
    key: 'agent:a',
    className: 'svz-busy',
    transform: { tx: x, ty: 2, rotate: 4, originX: 1, originY: 1, scale: 0.5 },
    items: [
      { kind: 'circle', cx: 1, cy: 2, r: 3, fill: 'state-running' },
      { kind: 'text', x: 0, y: 0, text: 'a<b', font: 'mono', size: 9, anchor: 'middle', letterSpacing: 0.1 },
      { kind: 'rect', x: 0, y: 0, w: 4, h: 3, rx: 1, fill: 'ground-2', stroke: 'edge-2' },
      { kind: 'polygon', points: [0, 0, 1, 1, 2, 0], fill: 'face-top' },
    ],
  },
];

describe('svg patch', () => {
  it('renders exactly what toSvgMarkup serializes', () => {
    const svg = mount();
    patch(svg, list(5));
    const ref = mount();
    ref.innerHTML = toSvgMarkup(list(5));
    expect(svg.innerHTML).toBe(ref.innerHTML);
    expect(svg.innerHTML).toContain('stroke="var(--svz-ink-2)"');
    expect(svg.innerHTML).toContain('stroke-dasharray="6 5"');
  });

  it('reuses keyed groups and patches their attributes and children', () => {
    const svg = mount();
    patch(svg, list(5));
    const g = svg.querySelector('[data-key="agent:a"]')!;
    const circle = g.firstElementChild;
    patch(svg, list(9));
    expect(svg.querySelector('[data-key="agent:a"]')).toBe(g);
    expect(g.getAttribute('transform')).toContain('translate(9 2)');
    expect(g.firstElementChild).not.toBe(circle); // unkeyed children are replaced
    const ref = mount();
    ref.innerHTML = toSvgMarkup(list(9));
    expect(svg.innerHTML).toBe(ref.innerHTML);
  });

  it('replaces unkeyed items and removes dropped keys', () => {
    const svg = mount();
    patch(svg, list(5));
    const path = svg.firstElementChild;
    patch(svg, list(5));
    expect(svg.firstElementChild).not.toBe(path);
    patch(svg, [{ kind: 'group', key: 'other', items: [] }]);
    expect(svg.querySelector('[data-key="agent:a"]')).toBeNull();
    expect(svg.children).toHaveLength(1);
  });

  it('keeps scene-set attributes on reused groups and follows the new order', () => {
    const svg = mount();
    const g = (key: string): DisplayList[number] => ({ kind: 'group', key, items: [] });
    patch(svg, [g('a'), g('b')]);
    const a = svg.querySelector('[data-key="a"]')!;
    a.setAttribute('tabindex', '0');
    patch(svg, [g('b'), g('a')]);
    expect(svg.querySelector('[data-key="a"]')).toBe(a);
    expect(a.getAttribute('tabindex')).toBe('0');
    expect(Array.from(svg.children).map((c) => c.getAttribute('data-key'))).toEqual(['b', 'a']);
  });
});
