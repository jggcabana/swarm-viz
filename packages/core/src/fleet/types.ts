/**
 * Fleet scene options (ADR 0005, SPEC §15.7). Commander-owned contract.
 */
import type { DisplayList } from '../display/types.js';

/** SPEC §8. Independent of the light/dark theme. */
export type MarkSet = 'logo' | 'ascii' | 'monogram';

export interface FleetOptions {
  /** Default 'logo' (placeholder shapes; the library ships no brand artwork). */
  marks?: MarkSet;
  /**
   * Host hook for real provider marks (artwork and usage per each provider's
   * brand guidelines). Return a display list drawn inside the 11x11 slot
   * (origin at the slot centre), or null to use the built-in placeholder.
   */
  renderMark?: (provider: string | undefined, set: MarkSet) => DisplayList | null;
  /** Pending tokens at a controller's feet before +N. Default 2 (--svz-pending-cap). */
  pendingCap?: number;
  /** Sub-agents drawn before +N. Default 3 (--svz-subagent-cap). */
  subAgentCap?: number;
}
