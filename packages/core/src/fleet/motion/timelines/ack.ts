/** SPEC §12.2 acknowledgement (1120 ms at default tokens). */
import { COMMANDER_ID, type EntityId, type FleetEvent, type FleetState } from '../../../model/types.js';
import type { MotionTokens } from '../../../runtime/types.js';
import { PEND_PLUS, PENDING_CAP } from '../../layout.js';
import { linear } from '../ease.js';
import type { DrawKey, MotionAnchors, MotionFrame, MotionSprite, ScreenPoint, Timeline } from '../types.js';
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

/** Where the "+N" badge sits for a controller standing at `feet` (the layout's pendingMore position, SPEC §9). */
export function plusAt(feet: ScreenPoint, k: number): ScreenPoint {
  return { sx: feet.sx + PEND_PLUS.dx * k + PEND_PLUS.pad, sy: feet.sy + PEND_PLUS.dy * k };
}

/** How many pending messages at a machine sit behind the two slots: the "+N" count. */
export function overflowCount(state: FleetState, machineId: EntityId): number {
  return Math.max(0, pendingIds(state, machineId).length - PENDING_CAP);
}

/**
 * The "+N" badge crossfading from count `from` to count `to` at progress `x` (0..1): the old count is a sprite fading
 * out, the static new count (the scene draws it from the after-state) fades in, and it stays hidden until `x` > 0.
 * 0 means no badge, so 0 -> n fades in and n -> 0 fades out (SPEC §12.2).
 */
export function countFrame(machineId: EntityId, from: number, to: number, at: ScreenPoint | null, x: number): MotionFrame {
  if (!at || from === to) return { sprites: [], hide: [] };
  const key: DrawKey = `pending-more:${machineId}`;
  const sprites: MotionSprite[] = from > 0 ? [{ kind: 'badge', machineId, at, count: from, opacity: 1 - x }] : [];
  return x > 0 ? { sprites, hide: [], fade: { [key]: x } } : { sprites, hide: [key] };
}

/**
 * Reduced motion (SPEC §12.6): the "+N" count change is one xfade crossfade. The reduced planner does not carry it,
 * so the scene adds this timeline beside it. Targets `pending-more:<id>`; never replaces the token's own timeline.
 */
export function planCountXfade(
  event: FleetEvent,
  before: FleetState,
  after: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
): readonly Timeline[] {
  let machineId: EntityId;
  if (event.type === 'message-ack') {
    const m = before.messages.get(event.messageId);
    if (!m || m.acked || !before.machines.has(m.to)) return [];
    machineId = m.to;
  } else if (event.type === 'message') {
    if (event.message.acked || !after.machines.has(event.message.to)) return [];
    machineId = event.message.to;
  } else return [];
  const from = overflowCount(before, machineId);
  const to = overflowCount(after, machineId);
  const at = a.pendingMore(machineId);
  if (from === to || !at) return [];
  const d = tokens.xfade;
  return [makeTimeline(`pending-more:${machineId}`, d, (t) => countFrame(machineId, from, to, at, linear(prog(t, 0, d))))];
}

/** An overflow token acked: no slot to free, so only the "+N" count crossfades down, in the usual ack window (SPEC §12.2). */
function planOverflowAck(machineId: EntityId, before: FleetState, a: MotionAnchors, tokens: MotionTokens): readonly Timeline[] {
  const at = a.pendingMore(machineId);
  const from = overflowCount(before, machineId);
  if (!at || from < 1) return [];
  const e = easesFor(tokens);
  const t3 = tokens.check + tokens.hold + tokens.fade;
  const t4 = t3 + tokens.settle;
  return [makeTimeline(`pending-more:${machineId}`, t4, (t) => countFrame(machineId, from, from - 1, at, e.settle(prog(t, t3, t4))))];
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
  if (idx < 0) return [];
  if (idx > 1) return planOverflowAck(msg.to, before, a, tokens); // an overflow token lives in "+N": no slot, only the count moves
  const slot = a.pendingSlot(msg.to, idx);
  if (!slot) return [];
  const nextId = idx === 0 ? ids[1] : undefined;
  const nextFrom = nextId !== undefined ? a.pendingSlot(msg.to, 1) : null;
  const nextTo = nextId !== undefined ? a.pendingSlot(msg.to, 0) : null;
  const slides = nextId !== undefined && nextFrom !== null && nextTo !== null;
  const nextMsg = nextId !== undefined ? before.messages.get(nextId) : undefined;

  // SPEC §12.2: with more than the cap pending, the first "+N" token slides into slot 1 as it frees up: slot 0 acked
  // (its neighbour slides in first) or slot 1 acked (SVZ-022); the "+N" count crossfades down in the same window.
  const overId = ids.length > PENDING_CAP && (idx === 1 || slides) ? ids[PENDING_CAP] : undefined;
  const overMsg = overId !== undefined ? before.messages.get(overId) : undefined;
  const overFrom = overId !== undefined ? a.pendingMore(msg.to) : null;
  const overTo = overId !== undefined ? a.pendingSlot(msg.to, 1) : null;
  const overSlides = overId !== undefined && overMsg !== undefined && overFrom !== null && overTo !== null;
  const k = a.agentScale;
  const count = overId !== undefined ? overflowCount(before, msg.to) : 0;

  const e = easesFor(tokens);
  const t1 = tokens.check;
  const t2 = t1 + tokens.hold;
  const t3 = t2 + tokens.fade;
  const t4 = t3 + (slides || overSlides ? tokens.settle : 0);
  const check = { sx: slot.sx + CHECK_DX * k, sy: slot.sy + CHECK_DY * k };

  return [
    makeTimeline(`message:${messageId}`, t4, (t) => {
      const fadeOut = 1 - e.fade(prog(t, t2, t3));
      const sprites: MotionSprite[] = [
        { kind: 'token', messageId, msgKind: msg.kind, at: slot, opacity: fadeOut },
        { kind: 'check', messageId, at: check, scale: 0.6 + 0.4 * e.settle(prog(t, 0, t1)), opacity: fadeOut },
      ];
      const hide: DrawKey[] = [];
      const x = e.settle(prog(t, t3, t4));
      if (slides && nextId !== undefined && nextMsg && nextFrom && nextTo) {
        sprites.push({
          kind: 'token',
          messageId: nextId,
          msgKind: nextMsg.kind,
          at: lerpPt(nextFrom, nextTo, x),
          opacity: 1,
        });
        hide.push(`pending:${nextId}`);
      }
      if (overSlides && overId !== undefined && overMsg && overFrom && overTo) {
        sprites.push({ kind: 'token', messageId: overId, msgKind: overMsg.kind, at: lerpPt(overFrom, overTo, x), opacity: 1 });
        hide.push(`pending:${overId}`);
        const c = countFrame(msg.to, count, count - 1, overFrom, x);
        sprites.push(...c.sprites);
        hide.push(...c.hide);
        if (c.fade) return { sprites, hide, fade: c.fade };
      }
      return { sprites, hide };
    }),
  ];
}
