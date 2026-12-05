/** SPEC §12.3 heartbeat: one ring, scale 0.45 -> 1, opacity 0.6 -> 0, ease-settle. */
import type { EntityId, FleetState } from '../../../model/types.js';
import type { MotionTokens } from '../../../runtime/types.js';
import type { MotionAnchors, Timeline } from '../types.js';
import { easesFor, lerp, makeTimeline, prog } from './util.js';

export function planHeartbeat(
  machineId: EntityId,
  after: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
): readonly Timeline[] {
  if (!after.machines.has(machineId)) return [];
  const ring = a.heartbeatRing(machineId);
  if (!ring) return [];
  const e = easesFor(tokens);
  return [
    makeTimeline(`machine:${machineId}`, tokens.blip, (t) => {
      const u = e.settle(prog(t, 0, tokens.blip));
      return {
        sprites: [
          {
            kind: 'ring',
            machineId,
            centre: ring.centre,
            rx: ring.rx,
            ry: ring.ry,
            scale: lerp(0.45, 1, u),
            opacity: lerp(0.6, 0, u),
          },
        ],
        hide: [],
      };
    }),
  ];
}
