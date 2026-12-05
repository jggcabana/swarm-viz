/** Shared helpers for the pure SPEC §12 timelines. No DOM, no clock, no randomness. */
import type { Millis } from '../../../model/types.js';
import type { MotionTokens } from '../../../runtime/types.js';
import type { ScreenPoint } from '../../iso.js';
import { bezier, linear, type Easing } from '../ease.js';
import type { MotionFrame, Timeline } from '../types.js';

export interface Eases {
  travel: Easing;
  settle: Easing;
  fade: Easing;
  linear: Easing;
}

export function easesFor(tokens: MotionTokens): Eases {
  return {
    travel: bezier(tokens.easeTravel),
    settle: bezier(tokens.easeSettle),
    fade: bezier(tokens.easeFade),
    linear,
  };
}

export const EMPTY_FRAME: MotionFrame = { sprites: [], hide: [] };

export function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/** Progress 0..1 of `t` through [t0, t1]. */
export function prog(t: Millis, t0: Millis, t1: Millis): number {
  return t1 <= t0 ? (t >= t1 ? 1 : 0) : clamp01((t - t0) / (t1 - t0));
}

export function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

export function lerpPt(a: ScreenPoint, b: ScreenPoint, u: number): ScreenPoint {
  return { sx: lerp(a.sx, b.sx, u), sy: lerp(a.sy, b.sy, u) };
}

export function dist(a: ScreenPoint, b: ScreenPoint): number {
  return Math.hypot(b.sx - a.sx, b.sy - a.sy);
}

/** SPEC §12.1: clamp(length_px / crawlSpeed * 1000, legMin, legMax). */
export function legMs(a: ScreenPoint, b: ScreenPoint, t: MotionTokens): Millis {
  const ms = (dist(a, b) / t.crawlSpeed) * 1000;
  return Math.min(t.legMax, Math.max(t.legMin, ms));
}

/** Wrap a frame function as a Timeline that clamps elapsed to [0, duration]. */
export function makeTimeline(target: string, duration: Millis, frame: (t: Millis) => MotionFrame): Timeline {
  return {
    target,
    duration,
    sample(elapsed) {
      const t = Number.isFinite(elapsed) ? Math.min(duration, Math.max(0, elapsed)) : 0;
      return frame(t);
    },
  };
}
