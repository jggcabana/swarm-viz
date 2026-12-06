/**
 * Fleet motion contract (SPEC §12, ADR 0005). Commander-owned.
 *
 * Timelines are pure: the planner turns one applied FleetEvent into zero or
 * more Timelines; sampling a Timeline at an elapsed time returns the transient
 * sprites to draw and the static draw keys to hide. No DOM, no wall clock,
 * no randomness. The SVG scene (SVZ-005) owns the frame loop and draws the
 * sprites with the SVZ-003 glyph builders.
 */
import type { EntityId, FleetEvent, FleetState, MessageKind, Millis } from '../../model/types.js';
import type { EffectiveMotion, MotionTokens } from '../../runtime/types.js';
import type { ScreenPoint } from '../iso.js';

/** Screen px in the stage's coordinate space (the layout's ScreenPoint, SVZ-001). */
export type { ScreenPoint };

/**
 * Screen anchors the planner needs, supplied by the scene from layoutFleet
 * (SVZ-001). Every lookup returns null for an id the layout does not hold.
 */
export interface MotionAnchors {
  /** Agent scale k for the stage (1, or 0.8 at density; SPEC §3). */
  readonly agentScale: number;
  /** The hub's ground centre (messages to the Commander end here; SPEC §12.1). */
  readonly hubCentre: ScreenPoint;
  /** The hub beacon (lease chips start 24 px above it; SPEC §12.4). */
  readonly beacon: ScreenPoint;
  /** Road endpoint on the hub side for a machine's road (SPEC §6). */
  hubEnd(machineId: EntityId): ScreenPoint | null;
  /** Road endpoint on the machine side (SPEC §6). */
  machineEnd(machineId: EntityId): ScreenPoint | null;
  /** The machine controller's feet on its top face (SPEC §7). */
  controllerFeet(machineId: EntityId): ScreenPoint | null;
  /** Pending slot `index` at a machine controller's feet (SPEC §9). */
  pendingSlot(machineId: EntityId, index: number): ScreenPoint | null;
  /** Centre and radii (px) of the heartbeat ring on the box top (SPEC §12.3). */
  heartbeatRing(machineId: EntityId): { centre: ScreenPoint; rx: number; ry: number } | null;
  /** Where the "+N" pending badge sits (and the overflow token slides from) at a machine, whether or not it is drawn now (SPEC §9, §12.2).
   * Optional only because scene/anchors.ts (outside SVZ-022's write_paths) builds the base set; the scene supplies it. */
  pendingMore?(machineId: EntityId): ScreenPoint | null;
}

/** Transient things drawn on top of the static stage while a timeline runs. */
export type MotionSprite =
  /** A controller's walking copy (SPEC §12.1). */
  | {
      kind: 'walker';
      agentId: EntityId;
      at: ScreenPoint;
      facing: 1 | -1;
      /** Kind of the token held at the carry point, if any. */
      carrying?: MessageKind;
    }
  /** The walker's dotted trail off the road (SPEC §6). Flat [x0, y0, x1, y1, ...]. */
  | { kind: 'trail'; agentId: EntityId; points: readonly number[] }
  /** A message token not held by a walker (falling, gliding, fading, sliding). */
  | {
      kind: 'token';
      messageId: EntityId;
      msgKind: MessageKind;
      at: ScreenPoint;
      opacity: number;
    }
  /** Ack check badge (SPEC §12.2). */
  | { kind: 'check'; messageId: EntityId; at: ScreenPoint; scale: number; opacity: number }
  /** The "+N" pending badge at its old count while its crossfade to the new count runs (SPEC §12.2). */
  | { kind: 'badge'; machineId: EntityId; at: ScreenPoint; count: number; opacity: number }
  /** Heartbeat ring (SPEC §12.3). */
  | {
      kind: 'ring';
      machineId: EntityId;
      centre: ScreenPoint;
      rx: number;
      ry: number;
      scale: number;
      opacity: number;
    }
  /**
   * Task chip in flight or changing state (SPEC §10, §12.4). `at` is the chip
   * position, as the layout's chip anchor; the scene draws the dotted leader
   * from `at` down to the controller's feet.
   */
  | {
      kind: 'chip';
      agentId: EntityId;
      taskId: EntityId;
      at: ScreenPoint;
      opacity: number;
      rotate: number;
      state: 'running' | 'completed' | 'failed';
      /** 0..1 progress of the failure crack line. */
      crack: number;
    };

/**
 * Static draw keys a running timeline hides, e.g. while the home controller
 * walks (`agent:<id>`), while a token is in flight to a pending slot
 * (`pending:<messageId>`), while a chip travels (`chip:<taskId>`) or while the
 * "+N" badge shows its old count (`pending-more:<machineId>`).
 */
export type DrawKey = `agent:${string}` | `pending:${string}` | `chip:${string}` | `pending-more:${string}`;

export interface MotionFrame {
  sprites: readonly MotionSprite[];
  hide: readonly DrawKey[];
  /** Static draw keys faded during a reduced-motion crossfade: key -> opacity 0..1. */
  fade?: Readonly<Record<string, number>>;
}

export interface Timeline {
  /**
   * The entity this motion animates (e.g. `message:<id>`, `machine:<id>`,
   * `task:<id>`). A newer timeline on the same target jumps the running one
   * to its end (motion never queues; SPEC §12).
   */
  readonly target: string;
  readonly duration: Millis;
  /** Pure: same elapsed gives the same frame. Clamps elapsed to [0, duration]. */
  sample(elapsed: Millis): MotionFrame;
}

/**
 * Plan the motion for one applied event. `before` and `after` are the states
 * on either side of reduce(). Returns [] for `off`, for events with no motion
 * and for events whose anchors are missing; never throws.
 */
export type PlanMotion = (
  event: FleetEvent,
  before: FleetState,
  after: FleetState,
  anchors: MotionAnchors,
  tokens: MotionTokens,
  motion: EffectiveMotion,
) => readonly Timeline[];

/** A started timeline: `startedAt` is the frame time (ms, monotonic) when it began. */
export interface RunningTimeline {
  readonly timeline: Timeline;
  readonly startedAt: Millis;
}
