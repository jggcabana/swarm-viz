/**
 * Renderer-neutral display list (ADR 0005). Commander-owned contract.
 *
 * Glyph builders (pure ports of docs/design/swarmviz/geometry/lib.py) return
 * DisplayLists; renderers (SVG in v0.1) draw them. Coordinates are px in the
 * glyph's local space unless a builder documents otherwise. Paint is always a
 * token name, never a colour: the SVG renderer writes var(--svz-<token>).
 * Dashes and hatching are precomputed geometry or dash arrays, never shaders.
 */

/** Every colour token in docs/design/swarmviz/tokens.css, without the --svz- prefix. */
export type PaintToken =
  | 'ground'
  | 'ground-2'
  | 'ink'
  | 'ink-2'
  | 'edge'
  | 'edge-2'
  | 'face-top'
  | 'face-left'
  | 'face-right'
  | 'state-running'
  | 'state-success'
  | 'state-warning'
  | 'state-attention'
  | 'state-error'
  | 'state-unknown'
  | 'msg-work'
  | 'msg-question'
  | 'msg-status';

export interface Paint {
  /** Absent = no fill. */
  fill?: PaintToken;
  /** Absent = no stroke. */
  stroke?: PaintToken;
  /** Stroke width in CSS px. Default 1. */
  width?: number;
  /** Dash array in CSS px, e.g. [6, 5]. */
  dash?: readonly number[];
  opacity?: number;
  fillOpacity?: number;
  strokeOpacity?: number;
  linecap?: 'butt' | 'round' | 'square';
  linejoin?: 'miter' | 'round' | 'bevel';
}

export interface Transform {
  tx?: number;
  ty?: number;
  /** Degrees, clockwise, about (originX, originY). */
  rotate?: number;
  scale?: number;
  originX?: number;
  originY?: number;
}

export type TextFont = 'mono' | 'sans';

export type DisplayItem =
  /** SVG path data (also valid for Canvas Path2D). */
  | ({ kind: 'path'; d: string } & Paint)
  /** Flat [x0, y0, x1, y1, ...]. */
  | ({ kind: 'polyline'; points: readonly number[] } & Paint)
  | ({ kind: 'polygon'; points: readonly number[] } & Paint)
  | ({ kind: 'circle'; cx: number; cy: number; r: number } & Paint)
  | ({ kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number } & Paint)
  | ({ kind: 'rect'; x: number; y: number; w: number; h: number; rx?: number } & Paint)
  | ({
      kind: 'text';
      x: number;
      y: number;
      text: string;
      font: TextFont;
      /** px */
      size: number;
      weight?: number;
      anchor?: 'start' | 'middle' | 'end';
      /** em */
      letterSpacing?: number;
    } & Paint)
  | {
      kind: 'group';
      items: readonly DisplayItem[];
      transform?: Transform;
      opacity?: number;
      /** Stable identity for keyed diffing, e.g. "agent:den-tower/controller". */
      key?: string;
      /** Renderer hooks, e.g. "svz-busy" for the CSS busy loop (SPEC §12.5). */
      className?: string;
    };

export type DisplayList = readonly DisplayItem[];
