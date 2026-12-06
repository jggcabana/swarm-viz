/**
 * createSvgSurface (ADR 0006): the `<svg>` every SVG scene needs, sized to the host, with the role set and
 * restored. The scene still draws into it with `patch` and calls `dispose()` from its own dispose().
 */
import type { SceneContext } from '../runtime/types.js';

/** What the surface needs from the scene context; any SceneContext fits. */
export type SurfaceContext = Pick<SceneContext, 'host' | 'size'>;

const NS = 'http://www.w3.org/2000/svg';

export interface SvgSurfaceOptions {
  /** `class` of the svg element. */
  className: string;
  /** Role set on the host while the surface is mounted: 'img' for a static picture, 'group' when children are focusable. */
  role: string;
  /** Mark the svg `aria-hidden` (a static picture named by the host). Default false. */
  decorative?: boolean;
  /** Size used until the host has been measured (no ResizeObserver, first paint). */
  fallback: { width: number; height: number };
}

export interface SvgSurface {
  readonly svg: SVGSVGElement;
  /** Set the viewBox to the host size (or the fallback while it is 0x0) and return that size. */
  fit(): { width: number; height: number };
  /** Remove the svg and restore the host's previous role and position. Idempotent. */
  dispose(): void;
}

export function createSvgSurface(ctx: SurfaceContext, options: SvgSurfaceOptions): SvgSurface {
  const host = ctx.host;
  const prevRole = host.getAttribute('role');
  const prevPos = host.style.position;
  host.setAttribute('role', options.role);
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', options.className);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.style.display = 'block';
  if (options.decorative) svg.setAttribute('aria-hidden', 'true');
  host.append(svg);

  let done = false;
  return {
    svg,
    fit() {
      const { width, height } = ctx.size.width > 0 && ctx.size.height > 0 ? ctx.size : options.fallback;
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      return { width, height };
    },
    dispose() {
      if (done) return;
      done = true;
      svg.remove();
      if (prevRole === null) host.removeAttribute('role');
      else host.setAttribute('role', prevRole);
      host.style.position = prevPos;
    },
  };
}
