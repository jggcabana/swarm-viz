/** SPEC §12.4 lease / complete / fail, plus cancel and requeue fades. */
import type { EntityId, FleetEvent, FleetState } from '../../../model/types.js';
import type { MotionTokens } from '../../../runtime/types.js';
import type { ScreenPoint } from '../../iso.js';
import type { DrawKey, MotionAnchors, MotionSprite, Timeline } from '../types.js';
import { easesFor, lerp, lerpPt, makeTimeline, prog } from './util.js';

export const CHIP_START_ABOVE_BEACON = 24;
export const CHIP_TRAVEL_ABOVE = 50;
export const CHIP_REST_ABOVE = 44.5;
export const CHIP_DROP = 3.5;
export const FAIL_TILT = -4;

const SETTLED: Record<string, string | undefined> = { complete: 'completed', fail: 'failed', cancel: 'cancelled' };

interface Located {
  agentId: EntityId;
  machineId: EntityId;
  feet: ScreenPoint;
}

/** The chip rides only on a machine's controller (SPEC §10). */
function locate(state: FleetState, agentId: EntityId, a: MotionAnchors): Located | null {
  const agent = state.agents.get(agentId);
  if (!agent) return null;
  if (state.machines.get(agent.machineId)?.agentIds[0] !== agentId) return null;
  const feet = a.controllerFeet(agent.machineId);
  return feet ? { agentId, machineId: agent.machineId, feet } : null;
}

export function taskOwner(state: FleetState, taskId: EntityId): EntityId | undefined {
  for (const ag of state.agents.values()) if (ag.task?.id === taskId) return ag.id;
  return undefined;
}

export function planTask(
  event: FleetEvent,
  before: FleetState,
  after: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
): readonly Timeline[] {
  switch (event.type) {
    case 'lease': {
      // Only a real transition: re-upserting the same task on the same agent with the same status is no motion.
      const was = before.agents.get(event.agentId)?.task;
      const now = after.agents.get(event.agentId)?.task;
      if (was && was.id === event.task.id && now && was.status === now.status) return [];
      const loc = locate(after, event.agentId, a);
      return loc ? lease(event.task.id, loc, a, tokens) : [];
    }
    case 'complete':
    case 'fail':
    case 'cancel':
    case 'requeue': {
      const owner = taskOwner(before, event.taskId);
      // ADR 0002 fencing: the model ignores an event for another agent's attempt, so no motion either.
      if (event.agentId !== undefined && owner !== event.agentId) return [];
      // Nor for a settle that changes nothing (the model returns the state unchanged).
      const held = owner !== undefined ? before.agents.get(owner)?.task : undefined;
      if (held && held.status === SETTLED[event.type]) return [];
      const loc = owner !== undefined ? locate(before, owner, a) : null;
      return loc ? settle(event.type, event.taskId, loc, a, tokens) : [];
    }
    default:
      return [];
  }
}

function rest(feet: ScreenPoint, k: number, drop = 0): ScreenPoint {
  return { sx: feet.sx, sy: feet.sy - (CHIP_REST_ABOVE - drop) * k };
}

function lease(taskId: EntityId, loc: Located, a: MotionAnchors, tokens: MotionTokens): readonly Timeline[] {
  const e = easesFor(tokens);
  const k = a.agentScale;
  const c0 = { sx: a.beacon.sx, sy: a.beacon.sy - CHIP_START_ABOVE_BEACON };
  const c1 = { sx: loc.feet.sx, sy: loc.feet.sy - CHIP_TRAVEL_ABOVE * k };
  const c2 = rest(loc.feet, k);
  const t1 = tokens.xfade;
  const t2 = t1 + tokens.chip;
  const t3 = t2 + tokens.settle;
  return [
    makeTimeline(`task:${taskId}`, t3, (t) => {
      let at: ScreenPoint;
      if (t < t1) at = c0;
      else if (t < t2) at = lerpPt(c0, c1, e.travel(prog(t, t1, t2)));
      else at = lerpPt(c1, c2, e.settle(prog(t, t2, t3)));
      const chip: MotionSprite = {
        kind: 'chip',
        agentId: loc.agentId,
        taskId,
        at,
        opacity: prog(t, 0, t1),
        rotate: 0,
        state: 'running',
        crack: 0,
      };
      return { sprites: [chip], hide: [`chip:${taskId}`] };
    }),
  ];
}

function settle(
  type: 'complete' | 'fail' | 'cancel' | 'requeue',
  taskId: EntityId,
  loc: Located,
  a: MotionAnchors,
  tokens: MotionTokens,
): readonly Timeline[] {
  const e = easesFor(tokens);
  const k = a.agentScale;
  const key: DrawKey = `chip:${taskId}`;
  const base = { kind: 'chip' as const, agentId: loc.agentId, taskId };
  if (type === 'cancel' || type === 'requeue') {
    return [
      makeTimeline(`task:${taskId}`, tokens.fade, (t) => ({
        sprites: [{ ...base, at: rest(loc.feet, k), opacity: 1 - e.fade(prog(t, 0, tokens.fade)), rotate: 0, state: 'running', crack: 0 }],
        hide: [key],
      })),
    ];
  }
  const failed = type === 'fail';
  const t1 = failed ? tokens.crack : tokens.xfade;
  const t2 = t1 + tokens.settle;
  return [
    makeTimeline(`task:${taskId}`, t2, (t) => {
      const x = prog(t, 0, t1);
      const u = e.settle(prog(t, t1, t2));
      const at = rest(loc.feet, k, lerp(0, CHIP_DROP, u));
      const sprites: MotionSprite[] = [
        { ...base, at: rest(loc.feet, k), opacity: 1 - x, rotate: 0, state: 'running', crack: 0 },
        {
          ...base,
          at,
          opacity: x,
          rotate: failed ? lerp(0, FAIL_TILT, u) : 0,
          state: failed ? 'failed' : 'completed',
          crack: failed ? x : 0,
        },
      ];
      return { sprites, hide: [key] };
    }),
  ];
}
