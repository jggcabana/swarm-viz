/** The Fleet domain, injected into the generic runtime (ADR 0006). */
import { normalize } from '../../model/normalize.js';
import { reduce } from '../../model/reduce.js';
import type { FleetData, FleetEvent, FleetState } from '../../model/types.js';
import type { VizModel } from '../../runtime/types.js';

export const fleetModel: VizModel<FleetData, FleetState, FleetEvent> = {
  normalize: (data) => normalize(data),
  reduce: (state, event) => reduce(state, event),
  empty: () => normalize({ machines: [] }),
  *staleDeadlines(state, staleAfterMs) {
    for (const m of state.machines.values()) {
      if (m.lastSeenAt !== undefined) yield m.lastSeenAt + staleAfterMs + 1; // isStale is strictly greater than staleAfterMs
    }
  },
};
