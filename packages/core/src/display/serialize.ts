/**
 * DisplayList -> SVG markup string. Used for jsdom snapshot tests, contact
 * sheets compared against docs/design/swarmviz/reference, and static output.
 * Paint tokens become var(--svz-<token>). Commander-owned seam (ADR 0005).
 */
import type { DisplayItem, DisplayList, Paint, Transform } from './types.js';

const n = (v: number): string => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function paintAttrs(p: Paint): string {
  const a: string[] = [];
  a.push(`fill="${p.fill ? `var(--svz-${p.fill})` : 'none'}"`);
  if (p.stroke) {
    a.push(`stroke="var(--svz-${p.stroke})"`);
    a.push(`stroke-width="${n(p.width ?? 1)}"`);
    if (p.dash?.length) a.push(`stroke-dasharray="${p.dash.map(n).join(' ')}"`);
    if (p.linecap) a.push(`stroke-linecap="${p.linecap}"`);
    if (p.linejoin) a.push(`stroke-linejoin="${p.linejoin}"`);
    if (p.strokeOpacity !== undefined) a.push(`stroke-opacity="${n(p.strokeOpacity)}"`);
  }
  if (p.fillOpacity !== undefined) a.push(`fill-opacity="${n(p.fillOpacity)}"`);
  if (p.opacity !== undefined) a.push(`opacity="${n(p.opacity)}"`);
  return a.join(' ');
}

export function transformAttr(t: Transform | undefined): string {
  if (!t) return '';
  const parts: string[] = [];
  if (t.tx || t.ty) parts.push(`translate(${n(t.tx ?? 0)} ${n(t.ty ?? 0)})`);
  if (t.rotate) parts.push(`rotate(${n(t.rotate)} ${n(t.originX ?? 0)} ${n(t.originY ?? 0)})`);
  if (t.scale !== undefined && t.scale !== 1) parts.push(`scale(${n(t.scale)})`);
  return parts.length ? ` transform="${parts.join(' ')}"` : '';
}

function item(it: DisplayItem): string {
  switch (it.kind) {
    case 'path':
      return `<path d="${esc(it.d)}" ${paintAttrs(it)}/>`;
    case 'polyline':
    case 'polygon':
      return `<${it.kind} points="${it.points.map(n).join(' ')}" ${paintAttrs(it)}/>`;
    case 'circle':
      return `<circle cx="${n(it.cx)}" cy="${n(it.cy)}" r="${n(it.r)}" ${paintAttrs(it)}/>`;
    case 'ellipse':
      return `<ellipse cx="${n(it.cx)}" cy="${n(it.cy)}" rx="${n(it.rx)}" ry="${n(it.ry)}" ${paintAttrs(it)}/>`;
    case 'rect':
      return `<rect x="${n(it.x)}" y="${n(it.y)}" width="${n(it.w)}" height="${n(it.h)}"${it.rx ? ` rx="${n(it.rx)}"` : ''} ${paintAttrs(it)}/>`;
    case 'text': {
      const font = it.font === 'mono' ? 'var(--svz-font-mono)' : 'var(--svz-font-sans)';
      const extra = [
        `font-family="${font}"`,
        `font-size="${n(it.size)}"`,
        it.weight ? `font-weight="${it.weight}"` : '',
        it.anchor && it.anchor !== 'start' ? `text-anchor="${it.anchor}"` : '',
        it.letterSpacing ? `letter-spacing="${n(it.letterSpacing)}em"` : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `<text x="${n(it.x)}" y="${n(it.y)}" ${extra} ${paintAttrs({ fill: 'ink', ...it })}>${esc(it.text)}</text>`;
    }
    case 'group': {
      const attrs = [
        it.key ? ` data-key="${esc(it.key)}"` : '',
        it.className ? ` class="${esc(it.className)}"` : '',
        it.opacity !== undefined ? ` opacity="${n(it.opacity)}"` : '',
        transformAttr(it.transform),
      ].join('');
      return `<g${attrs}>${it.items.map(item).join('')}</g>`;
    }
  }
}

/** Serialize a display list to SVG element markup (no <svg> wrapper). */
export function toSvgMarkup(list: DisplayList): string {
  return list.map(item).join('');
}

/** A standalone SVG document, e.g. for a contact sheet. Theme via the .svz classes from tokens.css. */
export function toSvgDocument(
  list: DisplayList,
  opts: { width: number; height: number; theme?: 'dark' | 'light'; css?: string },
): string {
  const theme = opts.theme ?? 'dark';
  const style = opts.css ? `<style>${opts.css}</style>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="svz svz-${theme}" width="${opts.width}" height="${opts.height}" ` +
    `viewBox="0 0 ${opts.width} ${opts.height}">${style}` +
    `<rect width="100%" height="100%" fill="var(--svz-ground)"/>${toSvgMarkup(list)}</svg>`
  );
}
