/**
 * Pure Fleet stage layout (SPEC §3, §5, §6, §7, §9, §10). No DOM, no clock, no randomness.
 * Numbers come from SPEC.md and geometry/lib.py (FORMS, road_geom, PEND) and geometry/fleet.py (CLUSTER, PLUS_AT).
 */
import { COMMANDER_ID } from '../model/types.js';
import type { AgentState, EntityId, FleetState, MachineForm, MachineState, MessageKind } from '../model/types.js';
import { project } from './iso.js';
import type { IsoOrigin, ScreenPoint } from './iso.js';

// ---------------------------------------------------------------- constants

/** Half-width, half-depth, height in u (SPEC §5, lib.py FORMS). */
export const FORMS: Readonly<Record<MachineForm, readonly [number, number, number]>> = {
  box: [0.72, 0.72, 0.95],
  tower: [0.6, 0.6, 1.75],
  mini: [0.62, 0.62, 0.55],
  slab: [0.86, 0.66, 0.3],
};

export const HUB_HALF = 1.1;
/** Hub plinth + mast height in u (SPEC §4), used for bounds. */
export const HUB_HEIGHT = 3.06;
export const MAX_SCALE = 48;
export const PADDING = 48;
export const DENSITY_MACHINES = 12;
export const DENSITY_MACHINE_SCALE = 0.82;
export const DENSITY_AGENT_SCALE = 0.8;
export const SUB_SCALE = 0.62;
export const SUB_CAP = 3;
export const PENDING_CAP = 2;

/** px at agent scale 1, from the controller's feet (fleet.py). */
export const CLUSTER: readonly (readonly [number, number])[] = [
  [-19, -4],
  [19, -4],
  [-35, -10],
];
export const PLUS_AT: readonly [number, number] = [34, -13];
/** lib.py PEND. */
export const PEND: readonly (readonly [number, number])[] = [
  [-4, 6.5],
  [5, 6.5],
];
export const PEND_PLUS = { dx: 11, dy: 6.5, pad: 10 } as const;
export const CHIP_ABOVE = 44.5;
export const NAME_BELOW = 19;
export const STATE_BELOW = 14;

/** Fixed px reserved around the projected bounds for glyphs and labels that do not scale with S. */
const EXTRA = { top: 70, bottom: 40, side: 30 } as const;

// ---------------------------------------------------------------- types

export interface LayoutView {
  readonly width: number;
  readonly height: number;
  /** Machines whose data is stale at render time (now - lastSeenAt > staleAfterMs). */
  readonly staleIds: ReadonlySet<string>;
  /** Optional: fixed stage scale instead of fitting (storyboards, tests). Additive; not in SPEC. */
  readonly scale?: number;
  /** Optional: fixed world positions per machine id (hand-tuned sample fleets). Additive; not in SPEC. */
  readonly positions?: ReadonlyMap<string, { readonly x: number; readonly y: number }>;
  /** SVZ-018: 'hide' draws no Commander (no hub, labels or roads); a lone worker sits at the ring centre. Default 'show'. */
  readonly hub?: 'show' | 'hide';
}

export interface PendingToken {
  readonly messageId: EntityId;
  readonly kind: MessageKind;
  readonly at: ScreenPoint;
}

export interface AgentPlacement {
  readonly agentId: EntityId;
  readonly role: 'controller' | 'sub';
  /** Feet position, px. */
  readonly feet: ScreenPoint;
  /** Agent scale (controller k; sub k * 0.62). */
  readonly scale: number;
}

export interface PlusPlacement {
  readonly at: ScreenPoint;
  /** Hidden-agent count; null = unknown (+?). */
  readonly count: number | null;
}

export interface MachineLayout {
  readonly id: EntityId;
  readonly form: MachineForm;
  /** World position of the footprint centre, u. */
  readonly x: number;
  readonly y: number;
  /** Footprint half-width, half-depth and height after machine scale, u. */
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly machineScale: number;
  readonly agentScale: number;
  readonly stale: boolean;
  /** Road is quiet (stale, offline or unknown). */
  readonly quiet: boolean;
  readonly showStateLine: boolean;
  /** Front-bottom corner (x + w, y + d, 0). */
  readonly anchor: ScreenPoint;
  readonly nameAnchor: ScreenPoint;
  readonly stateAnchor: ScreenPoint;
  readonly controller: AgentPlacement | undefined;
  readonly subs: readonly AgentPlacement[];
  readonly plus: PlusPlacement | undefined;
  readonly pending: readonly PendingToken[];
  /** Overflow of pending tokens past the cap. */
  readonly pendingMore: { readonly count: number; readonly at: ScreenPoint } | undefined;
  /** Task chip anchor (44.5 px above the controller's feet), when the controller holds a drawn task. */
  readonly chip: { readonly taskId: EntityId; readonly at: ScreenPoint } | undefined;
}

/** Where the hub label sits: SPEC default under the front corner, else beside or above the hub (SVZ-014). */
export type HubLabelSide = 'below' | 'right' | 'left' | 'above';

export interface HubLayout {
  readonly half: number;
  readonly anchor: ScreenPoint;
  readonly nameAnchor: ScreenPoint;
  readonly stateAnchor: ScreenPoint;
  /** Side the label block is on; `nameAnchor` is the centre of the block's name line for that side. */
  readonly labelSide: HubLabelSide;
  readonly roadCount: number;
}

export interface RoadLayout {
  readonly machineId: EntityId;
  readonly quiet: boolean;
  /** World endpoints, 0.05 u inside each footprint. */
  readonly from: { readonly x: number; readonly y: number };
  readonly to: { readonly x: number; readonly y: number };
  readonly a: ScreenPoint;
  readonly b: ScreenPoint;
}

export type DrawEntry =
  | { readonly kind: 'road'; readonly machineId: EntityId }
  | { readonly kind: 'hub' }
  | { readonly kind: 'machine'; readonly id: EntityId }
  | { readonly kind: 'agent'; readonly id: EntityId }
  | { readonly kind: 'pending'; readonly machineId: EntityId };

export type LabelEntry = { readonly kind: 'hub' } | { readonly kind: 'machine'; readonly id: EntityId };

export interface FleetLayout {
  readonly width: number;
  readonly height: number;
  /** Stage scale, px per u. */
  readonly S: number;
  readonly origin: IsoOrigin;
  readonly hub: HubLayout | undefined;
  readonly machines: readonly MachineLayout[];
  readonly roads: readonly RoadLayout[];
  /** Painter's order, far first (SPEC §3). World layer only. */
  readonly order: readonly DrawEntry[];
  /** Trailing layers, drawn after `order`: travellers then labels. */
  readonly layers: readonly ['world', 'travellers', 'labels'];
  /** Hub and machines, far first; the label layer follows this order. */
  readonly labelOrder: readonly LabelEntry[];
}

// ---------------------------------------------------------------- helpers

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** lib.py road(): ends 0.05 u inside each footprint. The hub is at the origin. */
function roadEnds(x1: number, y1: number, r0: number, r1: number) {
  const L = Math.hypot(x1, y1);
  const ux = x1 / L;
  const uy = y1 / L;
  const m = Math.max(Math.abs(ux), Math.abs(uy));
  const s0 = r0 ? Math.max(0, r0 / m - 0.05) : 0;
  const s1 = r1 ? Math.max(0, r1 / m - 0.05) : 0;
  return { from: { x: ux * s0, y: uy * s0 }, to: { x: x1 - ux * s1, y: y1 - uy * s1 } };
}

interface Proto {
  m: MachineState;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;

// ---------------------------------------------------------------- layout

/** Ring adjustment: rotation in degrees and a radius multiplier. The SPEC §3 ring is { rot: 0, rScale: 1 }. */
interface RingAdjust {
  readonly rot: number;
  readonly rScale: number;
  /** Vertical stretch (SVZ-019): ground y-radius / x-radius of the ring in the screen-aligned ground frame. 1 is the circle. */
  readonly yScale?: number | undefined;
}
const SPEC_RING: RingAdjust = { rot: 0, rScale: 1 };
const RING_SCALES = Array.from({ length: 11 }, (_, i) => 1 + i * 0.05);
const RING_ROTATIONS = 48;
/** Vertical stretch candidates (SVZ-019), tried only after every circular candidate failed. Capped at 1.6 (commander ruling). */
const RING_STRETCHES = [1.15, 1.3, 1.45, 1.6];
/** Stages narrower than this (px, shorter side) are phone stages: the only ones the clear-label rule adjusts. */
const PHONE_STAGE = 480;
/** Hub label sides in preference order: the SPEC position first. */
const HUB_LABEL_SIDES: readonly HubLabelSide[] = ['below', 'right', 'left', 'above'];

/**
 * SPEC §3 labels last and never covered. On a fitted phone stage (shorter side under 480 px, S < 48, no fixed scale or
 * positions, below the density threshold) the SPEC ring and label are kept when no glyph body covers a label or chip and
 * no two labels or chips collide. Otherwise candidates are laid out at the SPEC scales: ring rotation (one period in 48
 * steps) x radius multiplier (1 to 1.5) x hub label side (below, right, left, above). A candidate is eligible when it is
 * clash-free, keeps every machine anchor PADDING px inside the stage, keeps the hub label inside the stage, and has
 * S >= S0 (the SPEC ring's S). The eligible candidate with the smallest S wins; ties go to the earlier one (smaller
 * radius, nearer rotation, then side order). If none is eligible the SPEC ring and S stand and only the hub label moves,
 * to the first side where the label itself is clear (else it stays below). Pure and deterministic; never taken at S >= 48.
 */
export function layoutFleet(state: FleetState, view: LayoutView): FleetLayout {
  const base = layoutRing(state, view, SPEC_RING);
  const n = base.machines.length;
  if (view.scale !== undefined || view.positions !== undefined || base.S >= MAX_SCALE || n === 0 || n >= DENSITY_MACHINES) return base;
  if (Math.min(view.width, view.height) >= PHONE_STAGE) return base;
  if (clashes(base, state) === 0) return base;
  const search = (stretches: readonly (number | undefined)[]): FleetLayout | undefined => {
    let best: FleetLayout | undefined;
    for (const yScale of stretches)
      for (const rScale of RING_SCALES)
        for (let k = 0; k < RING_ROTATIONS; k++) {
          // Nearest to the SPEC angle first: 0, +1, -1, +2, ...
          const step = k === 0 ? 0 : k % 2 === 1 ? (k + 1) / 2 : -k / 2;
          const ring = layoutRing(state, view, { rot: (step * 360) / n / RING_ROTATIONS, rScale, yScale });
          if (ring.S < base.S || (best !== undefined && ring.S >= best.S)) continue;
          if (!ring.machines.every((m) => m.anchor.sx >= PADDING && m.anchor.sx <= view.width - PADDING)) continue;
          if (yScale !== undefined && !ring.machines.every((m) => m.anchor.sy >= PADDING && m.anchor.sy <= view.height - PADDING)) continue;
          for (const side of HUB_LABEL_SIDES) {
            const l = withHubLabelSide(ring, side);
            if (l.hub && !inStage(labelBox(l.hub.nameAnchor, 'commander', `hub · ${l.hub.roadCount} roads`), view)) continue;
            if (clashes(l, state) === 0) {
              best = l;
              break;
            }
          }
        }
    return best;
  };
  // Circular candidates first; the vertical stretch is a later tier, used only when none of them is clear.
  const best = search([undefined]) ?? (view.height > view.width ? search(RING_STRETCHES) : undefined);
  if (best) return best;
  // No fully clear candidate: keep the SPEC ring and S, and move only the hub label to the first side where it is itself clear.
  for (const side of HUB_LABEL_SIDES) {
    const l = withHubLabelSide(base, side);
    if (l.hub && inStage(labelBox(l.hub.nameAnchor, 'commander', `hub · ${l.hub.roadCount} roads`), view) && clashes(l, state, '#hub') === 0) return l;
  }
  return base;
}

const inStage = (b: Box, v: LayoutView): boolean => b[0] >= 0 && b[1] >= 0 && b[2] <= v.width && b[3] <= v.height;

/** Hub plinth, mast and dishes extents (SPEC §4; geometry/lib.py hub()) as screen boxes at this S. */
function hubBoxes(S: number, origin: IsoOrigin): Box[] {
  const P = (x: number, y: number, z: number): ScreenPoint => project(x, y, z, S, origin);
  const tip = P(0, 0, HUB_HEIGHT);
  const plinth = CORNERS.flatMap(([dx, dy]) => [P(dx * HUB_HALF, dy * HUB_HALF, 0), P(dx * HUB_HALF, dy * HUB_HALF, 0.32)]);
  const mastTop = tip.sy - 6;
  const mastBase = P(0, 0, 0.56).sy;
  const half = Math.max(0.6 * S, 0.14 * S + 5);
  const big = P(-0.42, 0.3, 0.9);
  const small = P(0.12, 0.05, 1.92);
  return [
    bounds(plinth),
    around(tip.sx, (mastTop + mastBase) / 2, half, (mastBase - mastTop) / 2),
    around(big.sx, big.sy, 0.5 * S, 0.5 * S),
    around(small.sx + 0.12 * S, small.sy, 0.24 * S, 0.24 * S),
  ];
}

/** Same layout with the hub label block on `side` (pure). Right and left sit beside the plinth on the SPEC row, above clears the beacon. */
function withHubLabelSide(l: FleetLayout, side: HubLabelSide): FleetLayout {
  const hub = l.hub;
  if (!hub || side === 'below') return l;
  const boxes = hubBoxes(l.S, l.origin);
  const w = labelBox(hub.nameAnchor, 'commander', `hub · ${hub.roadCount} roads`);
  const half = (w[2] - w[0]) / 2;
  const name: ScreenPoint =
    side === 'right'
      ? { sx: boxes[0]![2] + half, sy: hub.nameAnchor.sy }
      : side === 'left'
        ? { sx: boxes[0]![0] - half, sy: hub.nameAnchor.sy }
        : { sx: hub.nameAnchor.sx, sy: Math.min(...boxes.map((b) => b[1])) - (w[3] - w[1]) + LABEL_TOP_PAD };
  return { ...l, hub: { ...hub, labelSide: side, nameAnchor: name, stateAnchor: { sx: name.sx, sy: name.sy + STATE_BELOW } } };
}
// ---------------------------------------------------------------- label and body clearance

/** Px the name block's box reaches above its name anchor (labelBox top pad); the above-side placement reuses it. */
const LABEL_TOP_PAD = 8;
type Box = readonly [x0: number, y0: number, x1: number, y1: number];
interface Owned {
  readonly owner: string;
  readonly box: Box;
  /** Task chips draw above glyph bodies (SPEC draw order), so a chip over another entity's body is legible (SVZ-019). */
  readonly chip?: true;
}
const hit = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const around = (cx: number, cy: number, rx: number, ry: number): Box => [cx - rx, cy - ry, cx + rx, cy + ry];
const bounds = (pts: readonly ScreenPoint[]): Box => [
  Math.min(...pts.map((p) => p.sx)),
  Math.min(...pts.map((p) => p.sy)),
  Math.max(...pts.map((p) => p.sx)),
  Math.max(...pts.map((p) => p.sy)),
];

/** Name block: mono 11 name at 6.6 px/char, mono 10 state line at 6 px/char + 12 px glyph, 4 px slack each side. */
function labelBox(a: ScreenPoint, name: string, stateText: string | undefined): Box {
  const w = Math.max(name.length * 6.6, stateText === undefined ? 0 : stateText.length * 6 + 12) + 8;
  return [a.sx - w / 2, a.sy - LABEL_TOP_PAD, a.sx + w / 2, a.sy + (stateText === undefined ? 0 : STATE_BELOW) + 5];
}

/**
 * Count pairs that would collide: labels and chips against each other, and glyph bodies (SPEC §4 hub, §5 machine,
 * §6/§7 agent cluster; extents from geometry/lib.py at this S) against another entity's labels. A chip over a body is
 * not a clash: chips draw above bodies (SPEC draw order; SVZ-019 ruling). A machine's own chip stands on its lid by
 * design, so same-owner pairs are skipped.
 */
function clashes(l: FleetLayout, state: FleetState, only?: string): number {
  const marks: Owned[] = [];
  const bodies: Owned[] = [];
  const P = (x: number, y: number, z: number): ScreenPoint => project(x, y, z, l.S, l.origin);
  if (l.hub) {
    marks.push({ owner: '#hub', box: labelBox(l.hub.nameAnchor, 'commander', `hub · ${l.hub.roadCount} roads`) });
    for (const box of hubBoxes(l.S, l.origin))
      bodies.push({ owner: '#hub', box });
  }
  for (const m of l.machines) {
    const ms = state.machines.get(m.id);
    marks.push({ owner: m.id, box: labelBox(m.nameAnchor, ms?.label ?? m.id, m.showStateLine ? (m.stale ? 'stale · 59m' : (ms?.status ?? 'unknown')) : undefined) });
    if (m.chip) {
      const ref = state.agents.get(m.controller?.agentId ?? '')?.task?.ref ?? m.chip.taskId;
      marks.push({ owner: m.id, box: around(m.chip.at.sx, m.chip.at.sy, (22 + 5.75 * ref.length) / 2, 7.5), chip: true });
    }
    bodies.push({ owner: m.id, box: bounds(CORNERS.flatMap(([dx, dy]) => [P(m.x + dx * m.w, m.y + dy * m.d, 0), P(m.x + dx * m.w, m.y + dy * m.d, m.h)])) });
    // Agent cluster: x +-13, y -28..+5 around the feet (scaled by k); +N badge r 7; pending tokens r 4 (+N pad 10).
    const cl: ScreenPoint[] = [];
    for (const a of [m.controller, ...m.subs]) {
      if (!a) continue;
      cl.push({ sx: a.feet.sx - 13 * a.scale, sy: a.feet.sy - 28 * a.scale }, { sx: a.feet.sx + 13 * a.scale, sy: a.feet.sy + 5 * a.scale });
    }
    if (m.plus) cl.push({ sx: m.plus.at.sx - 7, sy: m.plus.at.sy - 7 }, { sx: m.plus.at.sx + 7, sy: m.plus.at.sy + 7 });
    for (const t of m.pending) cl.push({ sx: t.at.sx - 4, sy: t.at.sy - 4 }, { sx: t.at.sx + 4, sy: t.at.sy + 4 });
    if (m.pendingMore) cl.push({ sx: m.pendingMore.at.sx - 10, sy: m.pendingMore.at.sy - 4 }, { sx: m.pendingMore.at.sx + 10, sy: m.pendingMore.at.sy + 4 });
    if (cl.length > 0) bodies.push({ owner: m.id, box: bounds(cl) });
  }
  let n = 0;
  for (let i = 0; i < marks.length; i++) {
    const a = marks[i]!;
    for (let j = i + 1; j < marks.length; j++) if ((only === undefined || a.owner === only || marks[j]!.owner === only) && hit(a.box, marks[j]!.box)) n++;
    if (only === undefined || a.owner === only) for (const b of bodies) if (!a.chip && b.owner !== a.owner && hit(b.box, a.box)) n++;
  }
  return n;
}

function layoutRing(state: FleetState, view: LayoutView, adj: RingAdjust): FleetLayout {
  const all = [...state.machines.values()].sort((a, b) => cmp(a.id, b.id));
  const workers = all.filter((m) => m.role !== 'commander');
  const N = workers.length;
  const hideHub = view.hub === 'hide';
  let hubPresent = !hideHub && N > 0;
  if (!hubPresent && !hideHub) {
    for (const msg of state.messages.values()) {
      if (msg.from === COMMANDER_ID || msg.to === COMMANDER_ID) {
        hubPresent = true;
        break;
      }
    }
  }

  const dense = N >= DENSITY_MACHINES;
  const ms = dense ? DENSITY_MACHINE_SCALE : 1;
  const ak = dense ? DENSITY_AGENT_SCALE : 1;
  const R = clamp(2.2 + 0.65 * N, 6.5, 10) * adj.rScale;

  const protos: Proto[] = workers.map((m, i) => {
    const fixed = view.positions?.get(m.id);
    // One worker with no hub is the subject of the stage: it sits at the ring centre.
    if (hideHub && N === 1 && !fixed) {
      const [cw, cd, ch] = FORMS[m.form];
      return { m, x: 0, y: 0, w: cw * ms, d: cd * ms, h: ch * ms };
    }
    const ang = ((-30 + adj.rot + (i * 360) / N) * Math.PI) / 180;
    // Stretch in the screen-aligned ground frame: a = (x - y) / sqrt2 is screen-x, b = (x + y) / sqrt2 is screen-y.
    const ya = adj.yScale ?? 1;
    const ga = R * Math.cos(ang);
    const gb = R * ya * Math.sin(ang);
    const gx = ya === 1 ? R * Math.cos(ang) : (ga + gb) * Math.SQRT1_2;
    const gy = ya === 1 ? R * Math.sin(ang) : (gb - ga) * Math.SQRT1_2;
    const [fw, fd, fh] = FORMS[m.form];
    return {
      m,
      x: fixed ? fixed.x : gx,
      y: fixed ? fixed.y : gy,
      w: fw * ms,
      d: fd * ms,
      h: fh * ms,
    };
  });

  // Bounds at S = 1, origin 0.
  const O0: IsoOrigin = { x: 0, y: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const grow = (p: ScreenPoint): void => {
    minX = Math.min(minX, p.sx);
    maxX = Math.max(maxX, p.sx);
    minY = Math.min(minY, p.sy);
    maxY = Math.max(maxY, p.sy);
  };
  if (hubPresent) {
    for (const [dx, dy] of CORNERS) grow(project(dx * HUB_HALF, dy * HUB_HALF, 0, 1, O0));
    grow(project(0, 0, HUB_HEIGHT, 1, O0));
  }
  for (const p of protos) {
    for (const [dx, dy] of CORNERS) {
      grow(project(p.x + dx * p.w, p.y + dy * p.d, 0, 1, O0));
      grow(project(p.x + dx * p.w, p.y + dy * p.d, p.h, 1, O0));
    }
  }
  const has = Number.isFinite(minX);
  const wu = has ? maxX - minX : 0;
  const hu = has ? maxY - minY : 0;

  let S: number;
  if (view.scale !== undefined) {
    S = view.scale;
  } else if (!has) {
    S = MAX_SCALE;
  } else {
    // Padding and label margins are desktop px at S = MAX_SCALE and shrink in proportion below it, so
    // S * (units + margin units) = viewport. At S = 48 this equals the fixed-px fit.
    const fitW = view.width / (wu + (2 * PADDING + 2 * EXTRA.side) / MAX_SCALE);
    const fitH = view.height / (hu + (2 * PADDING + EXTRA.top + EXTRA.bottom) / MAX_SCALE);
    S = clamp(Math.min(MAX_SCALE, fitW, fitH), 1, MAX_SCALE);
  }
  const cx = has ? (minX + maxX) / 2 : 0;
  const originX = view.width / 2 - cx * S;
  const mScale = Math.min(1, S / MAX_SCALE);
  const contentTop = (view.height - (hu * S + (EXTRA.top + EXTRA.bottom) * mScale)) / 2 + EXTRA.top * mScale;
  const originY = has ? contentTop - minY * S : view.height / 2;
  const origin: IsoOrigin = { x: originX, y: originY };
  const P = (x: number, y: number, z = 0): ScreenPoint => project(x, y, z, S, origin);

  // Pending (unacked) messages by receiving machine, oldest first.
  const pendingBy = new Map<EntityId, { id: EntityId; kind: MessageKind; sentAt: number }[]>();
  for (const msg of state.messages.values()) {
    if (msg.acked || !state.machines.has(msg.to)) continue;
    const list = pendingBy.get(msg.to) ?? [];
    list.push({ id: msg.id, kind: msg.kind, sentAt: msg.sentAt });
    pendingBy.set(msg.to, list);
  }

  const machines: MachineLayout[] = protos.map(({ m, x, y, w, d, h }) => {
    const stale = view.staleIds.has(m.id);
    const quiet = stale || m.status !== 'online';
    const anchor = P(x + w, y + d, 0);
    const feet = P(x + 0.16, y + 0.16, h);
    const firstId = m.agentIds[0];
    const ctrlAgent: AgentState | undefined = firstId !== undefined ? state.agents.get(firstId) : undefined;

    let controller: AgentPlacement | undefined;
    const subs: AgentPlacement[] = [];
    let plus: PlusPlacement | undefined;
    let chip: MachineLayout['chip'];
    if (ctrlAgent) {
      controller = { agentId: ctrlAgent.id, role: 'controller', feet, scale: ak };
      const members = [...ctrlAgent.childIds, ...m.agentIds.slice(1)];
      members.slice(0, SUB_CAP).forEach((id, i) => {
        const [ox, oy] = CLUSTER[i] as readonly [number, number];
        subs.push({
          agentId: id,
          role: 'sub',
          feet: { sx: feet.sx + ox * ak, sy: feet.sy + oy * ak },
          scale: ak * SUB_SCALE,
        });
      });
      const reported = ctrlAgent.activeSubAgents;
      const total = Math.max(members.length, reported ?? 0);
      const at = { sx: feet.sx + PLUS_AT[0] * ak, sy: feet.sy + PLUS_AT[1] * ak };
      if (total > SUB_CAP) plus = { at, count: total - SUB_CAP };
      else if (reported === undefined) plus = { at, count: null };
      const task = ctrlAgent.task;
      if (task && task.status !== 'queued') {
        chip = { taskId: task.id, at: { sx: feet.sx, sy: feet.sy - CHIP_ABOVE * ak } };
      }
    }

    const pend = (pendingBy.get(m.id) ?? []).sort((a, b) => a.sentAt - b.sentAt || cmp(a.id, b.id));
    const pending: PendingToken[] = pend.slice(0, PENDING_CAP).map((t, i) => {
      const [ox, oy] = PEND[i] as readonly [number, number];
      return { messageId: t.id, kind: t.kind, at: { sx: feet.sx + ox * ak, sy: feet.sy + oy * ak } };
    });
    const extra = pend.length - PENDING_CAP;
    const pendingMore =
      extra > 0
        ? { count: extra, at: { sx: feet.sx + PEND_PLUS.dx * ak + PEND_PLUS.pad, sy: feet.sy + PEND_PLUS.dy * ak } }
        : undefined;

    return {
      id: m.id,
      form: m.form,
      x,
      y,
      w,
      d,
      h,
      machineScale: ms,
      agentScale: ak,
      stale,
      quiet,
      showStateLine: !(dense && m.status === 'online' && !stale),
      anchor,
      nameAnchor: { sx: anchor.sx, sy: anchor.sy + NAME_BELOW },
      stateAnchor: { sx: anchor.sx, sy: anchor.sy + NAME_BELOW + STATE_BELOW },
      controller,
      subs,
      plus,
      pending,
      pendingMore,
      chip,
    };
  });

  const roads: RoadLayout[] = hubPresent
    ? machines.map((ml) => {
        const e = roadEnds(ml.x, ml.y, HUB_HALF, ml.w);
        return { machineId: ml.id, quiet: ml.quiet, ...e, a: P(e.from.x, e.from.y), b: P(e.to.x, e.to.y) };
      })
    : [];

  let hub: HubLayout | undefined;
  if (hubPresent) {
    const a = P(HUB_HALF, HUB_HALF, 0);
    hub = {
      half: HUB_HALF,
      anchor: a,
      nameAnchor: { sx: a.sx, sy: a.sy + NAME_BELOW },
      stateAnchor: { sx: a.sx, sy: a.sy + NAME_BELOW + STATE_BELOW },
      labelSide: 'below',
      roadCount: roads.length,
    };
  }

  // Painter's order: far first by x + y; roads under everything.
  interface Node {
    key: number;
    id: string;
    entries: DrawEntry[];
    label: LabelEntry;
  }
  const nodes: Node[] = machines.map((ml) => {
    const entries: DrawEntry[] = [{ kind: 'machine', id: ml.id }];
    if (ml.controller) entries.push({ kind: 'agent', id: ml.controller.agentId });
    for (const s of ml.subs) entries.push({ kind: 'agent', id: s.agentId });
    if (ml.pending.length > 0) entries.push({ kind: 'pending', machineId: ml.id });
    return { key: ml.x + ml.y, id: ml.id, entries, label: { kind: 'machine', id: ml.id } };
  });
  if (hub) nodes.push({ key: 0, id: '\u0000hub', entries: [{ kind: 'hub' }], label: { kind: 'hub' } });
  nodes.sort((a, b) => a.key - b.key || cmp(a.id, b.id));

  const order: DrawEntry[] = [
    ...roads.map((r): DrawEntry => ({ kind: 'road', machineId: r.machineId })),
    ...nodes.flatMap((n) => n.entries),
  ];

  return {
    width: view.width,
    height: view.height,
    S,
    origin,
    hub,
    machines,
    roads,
    order,
    layers: ['world', 'travellers', 'labels'],
    labelOrder: nodes.map((n) => n.label),
  };
}
