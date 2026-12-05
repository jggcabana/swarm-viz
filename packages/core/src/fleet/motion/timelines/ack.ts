/** SPEC §12.2 acknowledgement (1120 ms at default tokens). */
import { COMMANDER_ID, type EntityId, type FleetState } from '../../../model/types.js';
import type { MotionTokens } from '../../../runtime/types.js';
import type { DrawKey, MotionAnchors, MotionSprite, Timeline } from '../types.js';
import { easesFor, lerpPt, makeTimeline, prog } from './util.js';

/** Check badge sits beside the token (geometry/boards_docs.py: +5, -4 at k). */
export const CHECK_DX = 5;
export const CHECK_DY = -4;

/** Pending message ids at a machine, oldest first (same order as the layout). */
export function pendingIds(state: FleetState, machineId: EntityId): string[] {
  return [...state.messages.values()]
    .filter((m) => !m.acked && m.to === machineId)
    .sort((x, y) => x.sentAt - y.sentAt || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
    .map((m) => m.id);
}

export function planAck(
  messageId: EntityId,
  before: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
): readonly Timeline[] {
  const msg = before.messages.get(messageId);
  if (!msg || msg.acked || msg.to === '*' || msg.to === COMMANDER_ID || !before.machines.has(msg.to)) return [];
  const ids = pendingIds(before, msg.to);
  const idx = ids.indexOf(messageId);
  if (idx < 0 || idx > 1) return []; // overflow tokens live in "+N"; no slot to animate
  const slot = a.pendingSlot(msg.to, idx);
  if (!slot) return [];
  const nextId = idx === 0 ? ids[1] : undefined;
  const nextFrom = nextId !== undefined ? a.pendingSlot(msg.to, 1) : null;
  const nextTo = nextId !== undefined ? a.pendingSlot(msg.to, 0) : null;
  const slides = nextId !== undefined && nextFrom !== null && nextTo !== null;
  const nextMsg = nextId !== undefined ? before.messages.get(nextId) : undefined;

  const e = easesFor(tokens);
  const k = a.agentScale;
  const t1 = tokens.check;
  const t2 = t1 + tokens.hold;
  const t3 = t2 + tokens.fade;
  const t4 = t3 + (slides ? tokens.settle : 0);
  const check = { sx: slot.sx + CHECK_DX * k, sy: slot.sy + CHECK_DY * k };

  return [
    makeTimeline(`message:${messageId}`, t4, (t) => {
      const fadeOut = 1 - e.fade(prog(t, t2, t3));
      const sprites: MotionSprite[] = [
        { kind: 'token', messageId, msgKind: msg.kind, at: slot, opacity: fadeOut },
        { kind: 'check', messageId, at: check, scale: 0.6 + 0.4 * e.settle(prog(t, 0, t1)), opacity: fadeOut },
      ];
      const hide: DrawKey[] = [];
      if (slides && nextId !== undefined && nextMsg && nextFrom && nextTo) {
        sprites.push({
          kind: 'token',
          messageId: nextId,
          msgKind: nextMsg.kind,
          at: lerpPt(nextFrom, nextTo, e.settle(prog(t, t3, t4))),
          opacity: 1,
        });
        hide.push(`pending:${nextId}`);
      }
      return { sprites, hide };
    }),
  ];
}
