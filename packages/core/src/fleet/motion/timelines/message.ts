/** SPEC §12.1 message motion: walker, trail, drop; glide for Commander-sent; ADR 0005 §15.4/15.5. */
import { PENDING_CAP } from '../../layout.js';
import { COMMANDER_ID, type EntityId, type FleetState, type MessageData, type MessageKind } from '../../../model/types.js';
import type { MotionTokens } from '../../../runtime/types.js';
import type { ScreenPoint } from '../../iso.js';
import type { Easing } from '../ease.js';
import type { DrawKey, MotionAnchors, MotionFrame, MotionSprite, Timeline } from '../types.js';
import { countFrame, overflowCount, pendingIds } from './ack.js';
import { easesFor, legMs, lerpPt, makeTimeline, prog, type Eases } from './util.js';

/** Token falls this many px into its slot (SPEC §12.1). */
export const DROP_PX = 9;

/** Slot index a message takes at its receiver: its place among pending (unacked) messages, oldest first. */
export function pendingIndex(state: FleetState, msg: { id: EntityId; to: EntityId; sentAt: number }): number {
  let idx = 0;
  for (const m of state.messages.values()) {
    if (m.acked || m.to !== msg.to || m.id === msg.id) continue;
    if (m.sentAt < msg.sentAt || (m.sentAt === msg.sentAt && m.id < msg.id)) idx++;
  }
  return idx;
}

interface Seg {
  kind: 'hop' | 'leg' | 'cross' | 'drop';
  t0: number;
  t1: number;
  from: ScreenPoint;
  to: ScreenPoint;
  ease: Easing;
  facing: 1 | -1;
}

/** The "+N" badge rising when this message lands behind the two slots (SPEC §12.2 mirrored; SVZ-022); null when it does not. */
function arrival(after: FleetState, a: MotionAnchors, machineId: EntityId) {
  const to = overflowCount(after, machineId);
  const from = Math.max(0, pendingIds(after, machineId).length - 1 - PENDING_CAP);
  const at = a.pendingMore?.(machineId) ?? null;
  return to > from && at ? { machineId, from, to, at } : null;
}
type Arrival = ReturnType<typeof arrival>;

/** Merge the badge crossfade into a frame; `x` is progress through the landing (0 hides the static count). */
function withCount(f: MotionFrame, arr: Arrival, x: number): MotionFrame {
  if (!arr) return f;
  const c = countFrame(arr.machineId, arr.from, arr.to, arr.at, x);
  return { sprites: [...f.sprites, ...c.sprites], hide: [...f.hide, ...c.hide], ...(c.fade ? { fade: c.fade } : {}) };
}

function slotFor(a: MotionAnchors, machineId: EntityId, index: number): ScreenPoint | null {
  // Only two slots exist (SPEC §9); later tokens collapse into +N, so land on the last slot.
  return a.pendingSlot(machineId, Math.min(index, 1));
}

export function planMessageFull(
  message: MessageData,
  sentAt: number,
  after: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
): readonly Timeline[] {
  if (message.acked) return [];
  const e = easesFor(tokens);
  const { from, to } = message;
  if (to === '*') return broadcast(message, after, a, tokens, e);
  if (from === to) return [];
  if (from === COMMANDER_ID) {
    if (to === COMMANDER_ID) return [];
    return glide(message, sentAt, after, a, tokens, e, to);
  }
  return walk(message, sentAt, after, a, tokens, e);
}

// ---------------------------------------------------------------- walker

function walk(
  message: MessageData,
  sentAt: number,
  after: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
  e: Eases,
): readonly Timeline[] {
  const { from, to } = message;
  const ctrlId = after.machines.get(from)?.agentIds[0];
  if (ctrlId === undefined || !after.agents.has(ctrlId)) return [];
  const p0 = a.controllerFeet(from);
  const p1 = a.machineEnd(from);
  const p2 = a.hubEnd(from);
  if (!p0 || !p1 || !p2) return [];
  const toCommander = to === COMMANDER_ID;
  let p3: ScreenPoint = a.hubCentre;
  let p4: ScreenPoint | null = null;
  let slot: ScreenPoint | null = null;
  if (!toCommander) {
    const h = a.hubEnd(to);
    const m = a.machineEnd(to);
    slot = slotFor(a, to, pendingIndex(after, { id: message.id, to, sentAt }));
    if (!h || !m || !slot) return [];
    p3 = h;
    p4 = m;
  }

  // Outbound steps, then the drop, then the reversed return (legs x returnRatio).
  type Step = { kind: 'hop' | 'leg' | 'cross'; from: ScreenPoint; to: ScreenPoint; ms: number; ease: Easing };
  const out: Step[] = [
    { kind: 'hop', from: p0, to: p1, ms: tokens.hop, ease: e.settle },
    { kind: 'leg', from: p1, to: p2, ms: legMs(p1, p2, tokens), ease: e.travel },
    { kind: 'cross', from: p2, to: p3, ms: tokens.pause, ease: e.linear },
  ];
  if (p4) out.push({ kind: 'leg', from: p3, to: p4, ms: legMs(p3, p4, tokens), ease: e.travel });
  const back: Step[] = [...out].reverse().map((s) => ({
    ...s,
    from: s.to,
    to: s.from,
    ms: s.kind === 'leg' ? s.ms * tokens.returnRatio : s.ms,
  }));

  const segs: Seg[] = [];
  let cursor = 0;
  let facing: 1 | -1 = 1;
  const push = (s: Step): void => {
    const dx = s.to.sx - s.from.sx;
    if (Math.abs(dx) > 0.5) facing = dx > 0 ? 1 : -1;
    segs.push({ kind: s.kind, t0: cursor, t1: cursor + s.ms, from: s.from, to: s.to, ease: s.ease, facing });
    cursor += s.ms;
  };
  out.forEach(push);
  const outEnd = cursor;
  const outSegs = segs.length;
  if (p4) {
    facing = facing === 1 ? -1 : 1; // the walker turns around
    const end = p4;
    segs.push({ kind: 'drop', t0: cursor, t1: cursor + tokens.drop, from: end, to: end, ease: e.settle, facing });
    cursor += tokens.drop;
  }
  const dropEnd = cursor;
  back.forEach(push);
  const duration = cursor;
  const agentKey: DrawKey = `agent:${ctrlId}`;
  const pendKey: DrawKey = `pending:${message.id}`;
  const msgKind: MessageKind = message.kind;
  const arr = p4 ? arrival(after, a, to) : null;

  return [
    makeTimeline(`message:${message.id}`, duration, (t) => {
      let i = segs.findIndex((s) => t < s.t1);
      if (i < 0) i = segs.length - 1;
      const s = segs[i] as Seg;
      const at = lerpPt(s.from, s.to, s.ease(prog(t, s.t0, s.t1)));
      const sprites: MotionSprite[] = [];
      const carrying = t < outEnd ? msgKind : undefined;
      sprites.push({ kind: 'walker', agentId: ctrlId, at, facing: s.facing, ...(carrying ? { carrying } : {}) });
      if (s.kind !== 'hop') {
        const pts: number[] = [];
        const add = (p: ScreenPoint): void => {
          const n = pts.length;
          if (n >= 2 && pts[n - 2] === p.sx && pts[n - 1] === p.sy) return;
          pts.push(p.sx, p.sy);
        };
        if (i < outSegs || s.kind === 'drop') {
          add(p1);
          for (let k = 0; k < i; k++) {
            const q = segs[k] as Seg;
            if (q.kind === 'leg' || q.kind === 'cross') add(q.to);
          }
          if (s.kind !== 'drop') add(at);
        } else {
          // SPEC §6: on the return leg the trail retracts; only the way still to walk home stays drawn.
          add(at);
          for (let k = i; k < segs.length; k++) {
            const q = segs[k] as Seg;
            if (q.kind === 'leg' || q.kind === 'cross') add(q.to);
          }
        }
        if (pts.length >= 4) sprites.push({ kind: 'trail', agentId: ctrlId, points: pts });
      }
      if (s.kind === 'drop' && slot) {
        const u = s.ease(prog(t, s.t0, s.t1));
        sprites.push({
          kind: 'token',
          messageId: message.id,
          msgKind,
          at: { sx: slot.sx, sy: slot.sy - DROP_PX * (1 - u) },
          opacity: 1,
        });
      }
      const hide: DrawKey[] = [agentKey];
      if (p4 && t < dropEnd) hide.push(pendKey);
      return withCount({ sprites, hide }, arr, e.settle(prog(t, outEnd, dropEnd)));
    }),
  ];
}

// ---------------------------------------------------------------- Commander-sent glide

function glideTimeline(
  target: string,
  message: MessageData,
  a: MotionAnchors,
  tokens: MotionTokens,
  e: Eases,
  machineId: EntityId,
  slot: ScreenPoint | null,
  arr: Arrival = null,
): Timeline | null {
  const h = a.hubEnd(machineId);
  const m = a.machineEnd(machineId);
  if (!h || !m) return null;
  const tCross = tokens.pause;
  const tLeg = tCross + legMs(h, m, tokens);
  const tEnd = tLeg + (slot ? tokens.drop : tokens.fade);
  const hub = a.hubCentre;
  const key: DrawKey = `pending:${message.id}`;
  return makeTimeline(target, tEnd, (t) => {
    let at: ScreenPoint;
    let opacity = 1;
    if (t < tCross) at = lerpPt(hub, h, e.linear(prog(t, 0, tCross)));
    else if (t < tLeg) at = lerpPt(h, m, e.travel(prog(t, tCross, tLeg)));
    else if (slot) {
      const u = e.settle(prog(t, tLeg, tEnd));
      at = { sx: slot.sx, sy: slot.sy - DROP_PX * (1 - u) };
    } else {
      at = m;
      opacity = 1 - e.fade(prog(t, tLeg, tEnd));
    }
    const f: MotionFrame = {
      sprites: [{ kind: 'token', messageId: message.id, msgKind: message.kind, at, opacity }],
      hide: slot ? [key] : [],
    };
    return withCount(f, arr, e.settle(prog(t, tLeg, tEnd)));
  });
}

function glide(
  message: MessageData,
  sentAt: number,
  after: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
  e: Eases,
  to: EntityId,
): readonly Timeline[] {
  const slot = slotFor(a, to, pendingIndex(after, { id: message.id, to, sentAt }));
  if (!slot) return [];
  const tl = glideTimeline(`message:${message.id}`, message, a, tokens, e, to, slot, arrival(after, a, to));
  return tl ? [tl] : [];
}

/** ADR 0005 §15.4: one gliding token per road, released together from the hub. */
function broadcast(
  message: MessageData,
  after: FleetState,
  a: MotionAnchors,
  tokens: MotionTokens,
  e: Eases,
): readonly Timeline[] {
  const out: Timeline[] = [];
  for (const id of after.machines.keys()) {
    if (id === message.from || after.machines.get(id)?.role === 'commander') continue;
    const tl = glideTimeline(`message:${message.id}@${id}`, message, a, tokens, e, id, null);
    if (tl) out.push(tl);
  }
  return out;
}
