// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createSvgSurface } from './surface.js';

const ctxOf = (host: HTMLElement, width = 0, height = 0) => ({ host, size: { width, height } });

describe('createSvgSurface', () => {
  it('appends a sized svg, sets the role and the viewBox from the host size', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const ctx = ctxOf(host, 300, 120);
    const s = createSvgSurface(ctx, { className: 'x', role: 'img', decorative: true, fallback: { width: 640, height: 220 } });
    expect(host.firstElementChild).toBe(s.svg);
    expect(s.svg.getAttribute('class')).toBe('x');
    expect(s.svg.getAttribute('aria-hidden')).toBe('true');
    expect(host.getAttribute('role')).toBe('img');
    expect(host.style.position).toBe('relative');
    expect(s.fit()).toEqual({ width: 300, height: 120 });
    expect(s.svg.getAttribute('viewBox')).toBe('0 0 300 120');
    host.remove();
  });

  it('falls back while the host is unmeasured', () => {
    const s = createSvgSurface(ctxOf(document.createElement('div')), {
      className: 'x',
      role: 'group',
      fallback: { width: 640, height: 220 },
    });
    expect(s.fit()).toEqual({ width: 640, height: 220 });
    expect(s.svg.hasAttribute('aria-hidden')).toBe(false);
  });

  it('dispose removes the svg and restores the previous role and position, once', () => {
    const host = document.createElement('div');
    host.setAttribute('role', 'region');
    host.style.position = 'absolute';
    const s = createSvgSurface(ctxOf(host), { className: 'x', role: 'img', fallback: { width: 1, height: 1 } });
    s.dispose();
    s.dispose();
    expect(host.childElementCount).toBe(0);
    expect(host.getAttribute('role')).toBe('region');
    expect(host.style.position).toBe('absolute');
    const bare = document.createElement('div');
    createSvgSurface(ctxOf(bare), { className: 'x', role: 'img', fallback: { width: 1, height: 1 } }).dispose();
    expect(bare.hasAttribute('role')).toBe(false);
  });
});
