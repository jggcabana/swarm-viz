/** Stale and status helpers shared by the Fleet scene and any scene built on the public exports (SPEC §5, §7). */
import type { MachineState } from '../../model/types.js';
import type { MachineVisualState } from '../glyphs/index.js';

/** The visual state of a machine: stale (decided by the caller from `isStale`) wins over its reported status. */
export const visualState = (m: MachineState, stale: boolean): MachineVisualState => (stale ? 'stale' : m.status);

/** Age text for a stale label: `12s`, `6m`, `3h`. Negative input reads as 0s. */
export const ageText = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`;
};
