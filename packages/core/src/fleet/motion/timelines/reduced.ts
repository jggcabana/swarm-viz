/** SPEC §12.6 reduced motion: one xfade crossfade per event to its end state. Nothing travels. */
import { COMMANDER_ID, type FleetEvent, type FleetState } from '../../../model/types.js';
import type { MotionTokens } from '../../../runtime/types.js';
import type { MotionAnchors, MotionSprite, Timeline } from '../types.js';
import { pendingIds, planCountXfade } from './ack.js';
import { pendingIndex } from './message.js';
import { CHIP_DROP, CHIP_REST_ABOVE, FAIL_TILT, taskOwner } from './task.js';
import { linear } from '../ease.js';
import { makeTimeline, prog } from './util.js';

/** Reduced motion: the event's own crossfade, plus the "+N" count crossfade when the event changes it (SPEC §12.6, SVZ-022). */
export function planReduced(
  event: FleetEvent,
  before: FleetState,
  after: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
): readonly Timeline[] {
  return [...planReducedEvent(event, before, after, a, tokens), ...planCountXfade(event, before, after, a, tokens)];
}

function planReducedEvent(
  event: FleetEvent,
  before: FleetState,
  after: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
): readonly Timeline[] {
  const d = tokens.xfade;
  const u = (t: number): number => linear(prog(t, 0, d));
  switch (event.type) {
    case 'message': {
      const m = event.message;
      if (m.acked || m.to === '*' || m.to === COMMANDER_ID || !after.machines.has(m.to)) return [];
      const sentAt = after.messages.get(m.id)?.sentAt ?? Date.parse(m.sentAt);
      const slot = a.pendingSlot(m.to, Math.min(pendingIndex(after, { id: m.id, to: m.to, sentAt }), 1));
      if (!slot) return [];
      return [makeTimeline(`message:${m.id}`, d, (t) => ({ sprites: [], hide: [], fade: { [`pending:${m.id}`]: u(t) } }))];
    }
    case 'message-ack': {
      const m = before.messages.get(event.messageId);
      if (!m || m.acked || m.to === '*' || m.to === COMMANDER_ID || !before.machines.has(m.to)) return [];
      const idx = pendingIds(before, m.to).indexOf(m.id);
      const slot = idx >= 0 && idx <= 1 ? a.pendingSlot(m.to, idx) : null;
      if (!slot) return [];
      return [
        makeTimeline(`message:${m.id}`, d, (t) => ({
          sprites: [{ kind: 'token', messageId: m.id, msgKind: m.kind, at: slot, opacity: 1 - u(t) }],
          hide: [],
        })),
      ];
    }
    case 'lease': {
      const ag = after.agents.get(event.agentId);
      if (!ag || after.machines.get(ag.machineId)?.agentIds[0] !== ag.id || !a.controllerFeet(ag.machineId)) return [];
      return [makeTimeline(`task:${event.task.id}`, d, (t) => ({ sprites: [], hide: [], fade: { [`chip:${event.task.id}`]: u(t) } }))];
    }
    case 'complete':
    case 'fail':
    case 'cancel':
    case 'requeue': {
      const owner = taskOwner(before, event.taskId);
      const ag = owner !== undefined ? before.agents.get(owner) : undefined;
      if (!ag || before.machines.get(ag.machineId)?.agentIds[0] !== ag.id) return [];
      const feet = a.controllerFeet(ag.machineId);
      if (!feet) return [];
      const k = a.agentScale;
      const base = { kind: 'chip' as const, agentId: ag.id, taskId: event.taskId };
      const gone = event.type === 'cancel' || event.type === 'requeue';
      const failed = event.type === 'fail';
      const from = { sx: feet.sx, sy: feet.sy - CHIP_REST_ABOVE * k };
      const end = { sx: feet.sx, sy: feet.sy - (CHIP_REST_ABOVE - CHIP_DROP) * k };
      return [
        makeTimeline(`task:${event.taskId}`, d, (t): { sprites: MotionSprite[]; hide: [`chip:${string}`] } => {
          const x = u(t);
          const sprites: MotionSprite[] = [{ ...base, at: from, opacity: 1 - x, rotate: 0, state: 'running', crack: 0 }];
          if (!gone) {
            sprites.push({
              ...base,
              at: end,
              opacity: x,
              rotate: failed ? FAIL_TILT : 0,
              state: failed ? 'failed' : 'completed',
              crack: failed ? 1 : 0,
            });
          }
          return { sprites, hide: [`chip:${event.taskId}`] };
        }),
      ];
    }
    default:
      return [];
  }
}
