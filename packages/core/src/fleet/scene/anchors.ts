/** Screen anchors the motion planner needs, derived from the layout (SPEC §6, §7, §9, §12). */
import { makeProject } from '../iso.js';
import { HUB_HEIGHT, PEND, PENDING_CAP } from '../layout.js';
import type { FleetLayout } from '../layout.js';
import { plusAt } from '../motion/timelines/ack.js';
import type { MotionAnchors } from '../motion/types.js';

export function buildAnchors(l: FleetLayout): MotionAnchors {
  const mach = new Map(l.machines.map((m) => [m.id, m]));
  const road = new Map(l.roads.map((r) => [r.machineId, r]));
  const P = makeProject(l.S, l.origin);
  const ak = l.machines[0]?.agentScale ?? 1;
  return {
    agentScale: ak,
    hubCentre: P(0, 0),
    beacon: P(0, 0, HUB_HEIGHT),
    hubEnd: (id) => road.get(id)?.a ?? null,
    machineEnd: (id) => road.get(id)?.b ?? null,
    controllerFeet: (id) => mach.get(id)?.controller?.feet ?? null,
    pendingSlot: (id, i) => {
      const feet = mach.get(id)?.controller?.feet;
      const slot = PEND[i];
      if (!feet || !slot || i >= PENDING_CAP) return null;
      return { sx: feet.sx + slot[0] * ak, sy: feet.sy + slot[1] * ak };
    },
    pendingMore: (id) => {
      const feet = mach.get(id)?.controller?.feet;
      return feet ? plusAt(feet, ak) : null;
    },
    heartbeatRing: (id) => {
      const m = mach.get(id);
      if (!m) return null;
      const rx = 0.55 * l.S * Math.SQRT2;
      return { centre: P(m.x, m.y, m.h), rx, ry: rx / 2 };
    },
  };
}
