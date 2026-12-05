/**
 * Fleet display lists per layer (SPEC §3): ground, roads, world (painter's order), travellers, labels.
 * Pure: layout + state in, DisplayLists out. Glyphs come from the SVZ-002/003 builders only.
 */
import type { DisplayItem, DisplayList } from '../../display/types.js';
import type { AgentState, EntityRef, FleetState, MachineState } from '../../model/types.js';
import type { SceneOptions } from '../../runtime/types.js';
import {
  agentGlyph,
  groundDots,
  hub,
  hubLabel,
  machine,
  machineLabel,
  plusBadge,
  road,
  taskChip,
  tokenAt,
  ackCheckAt,
} from '../glyphs/index.js';
import type { LabelState, MachineVisualState } from '../glyphs/index.js';
import { project } from '../iso.js';
import { NAME_BELOW } from '../layout.js';
import type { AgentPlacement, FleetLayout, MachineLayout } from '../layout.js';
import type { MotionSprite } from '../motion/types.js';
import type { FleetOptions } from '../types.js';
import { CHIP_HEIGHT } from '../glyphs/index.js';

export interface DrawInput {
  layout: FleetLayout;
  state: FleetState;
  opts: SceneOptions & FleetOptions;
  selected: EntityRef | null;
  /** Static draw keys a running timeline hides. */
  hide: ReadonlySet<string>;
  /** Static draw keys mid-crossfade: key -> opacity. */
  fade: Readonly<Record<string, number>>;
}

const group = (key: string, items: DisplayList, d: DrawInput, tx?: number, ty?: number): DisplayItem => {
  const o = d.fade[key];
  return {
    kind: 'group',
    key,
    items,
    ...(tx !== undefined && ty !== undefined ? { transform: { tx, ty } } : {}),
    ...(o !== undefined ? { opacity: o } : {}),
  };
};

const projector = (l: FleetLayout) => (x: number, y: number, z = 0) => project(x, y, z, l.S, l.origin);
const dotted = (x0: number, y0: number, x1: number, y1: number): DisplayItem => ({
  kind: 'path',
  d: `M${x0} ${y0}L${x1} ${y1}`,
  stroke: 'ink-2',
  width: 1,
  dash: [1, 3],
  linecap: 'round',
});

export const visualState = (m: MachineState, stale: boolean): MachineVisualState => (stale ? 'stale' : m.status);

export function drawGround(l: FleetLayout): DisplayList {
  return groundDots({ x0: 0, y0: 0, x1: l.width, y1: l.height }, projector(l));
}

export function drawRoads(l: FleetLayout): DisplayList {
  const P = projector(l);
  return l.roads.flatMap((r) => road(P, r.from, r.to, { quiet: r.quiet }));
}

const taskRef = (a: AgentState | undefined, taskId: string): string => a?.task?.ref ?? taskId;

export function drawWorld(d: DrawInput): DisplayList {
  const { layout: l, state, opts } = d;
  const P = projector(l);
  const byMachine = new Map(l.machines.map((m) => [m.id, m]));
  const place = new Map<string, { p: AgentPlacement; ml: MachineLayout }>();
  for (const ml of l.machines) for (const p of [ml.controller, ...ml.subs]) if (p) place.set(p.agentId, { p, ml });
  const set = opts.marks ?? 'logo';
  const out: DisplayItem[] = [];

  for (const e of l.order) {
    if (e.kind === 'hub') out.push(group('hub', hub(P).list, d));
    else if (e.kind === 'machine') {
      const ml = byMachine.get(e.id) as MachineLayout;
      const m = state.machines.get(e.id) as MachineState;
      const glyph = machine(P, ml.x, ml.y, {
        form: ml.form,
        state: visualState(m, ml.stale),
        simulated: m.simulated,
        scale: ml.machineScale,
      });
      out.push(group(`machine:${e.id}`, glyph.list, d));
      if (ml.plus) {
        const text = ml.plus.count === null ? '+?' : `+${ml.plus.count}`;
        out.push(group(`plus:${e.id}`, plusBadge(text), d, ml.plus.at.sx, ml.plus.at.sy));
      }
    } else if (e.kind === 'agent') {
      const hit = place.get(e.id);
      const a = state.agents.get(e.id);
      if (!hit || !a) continue;
      const { p, ml } = hit;
      const key = `agent:${e.id}`;
      if (p.role === 'controller' && ml.chip && !d.hide.has(`chip:${ml.chip.taskId}`)) {
        const c = ml.chip.at;
        out.push(group(`leader:${e.id}`, [dotted(c.sx, c.sy + CHIP_HEIGHT / 2, p.feet.sx, p.feet.sy)], d));
      }
      if (d.hide.has(key)) {
        out.push(group(key, [], d));
        continue;
      }
      const mark =
        p.role === 'controller'
          ? { ...(a.provider !== undefined ? { provider: a.provider } : {}), set, inner: opts.renderMark?.(a.provider, set) ?? null }
          : undefined;
      const items = agentGlyph({
        status: a.status,
        sub: p.role === 'sub',
        stale: ml.stale,
        k: p.scale,
        ...(mark ? { mark } : {}),
        selected: d.selected?.kind === 'agent' && d.selected.id === e.id,
      });
      out.push(group(key, items, d, p.feet.sx, p.feet.sy));
    } else if (e.kind === 'pending') {
      const ml = byMachine.get(e.machineId) as MachineLayout;
      for (const t of ml.pending) {
        const key = `pending:${t.messageId}`;
        if (!d.hide.has(key)) out.push(group(key, tokenAt(t.kind, t.at.sx, t.at.sy, 7 * ml.agentScale), d));
      }
      if (ml.pendingMore) {
        const m = ml.pendingMore;
        out.push(group(`pending-more:${e.machineId}`, plusBadge(`+${m.count}`), d, m.at.sx, m.at.sy));
      }
    }
  }
  return out;
}

/** Static chips (not hidden by a running timeline) plus the sprites of the running set. */
export function drawTravellers(d: DrawInput, sprites: readonly MotionSprite[]): DisplayList {
  const { layout: l, state } = d;
  const out: DisplayItem[] = [];
  for (const ml of l.machines) {
    if (!ml.chip || !ml.controller) continue;
    const key = `chip:${ml.chip.taskId}`;
    if (d.hide.has(key)) continue;
    const a = state.agents.get(ml.controller.agentId);
    if (!a?.task) continue;
    out.push(group(key, taskChip(taskRef(a, ml.chip.taskId), a.task.status), d, ml.chip.at.sx, ml.chip.at.sy));
  }
  for (const s of sprites) out.push(...drawSprite(d, s));
  return out;
}

function drawSprite(d: DrawInput, s: MotionSprite): DisplayItem[] {
  const { layout: l, state, opts } = d;
  switch (s.kind) {
    case 'walker': {
      const a = state.agents.get(s.agentId);
      const ml = a ? l.machines.find((m) => m.id === a.machineId) : undefined;
      if (!a || !ml) return [];
      const k = ml.agentScale;
      const set = opts.marks ?? 'logo';
      const items: DisplayItem[] = [
        ...agentGlyph({
          status: a.status,
          stale: ml.stale,
          facing: s.facing,
          k,
          mark: { ...(a.provider !== undefined ? { provider: a.provider } : {}), set, inner: opts.renderMark?.(a.provider, set) ?? null },
        }),
        ...(s.carrying ? tokenAt(s.carrying, 12.5 * s.facing * k, -11 * k, 7 * k) : []),
      ];
      return [{ kind: 'group', items, transform: { tx: s.at.sx, ty: s.at.sy } }];
    }
    case 'trail':
      if (s.points.length < 4) return [];
      return [
        {
          kind: 'path',
          d: s.points.reduce((acc, v, i) => acc + (i % 2 === 0 ? `${i === 0 ? 'M' : 'L'}${v}` : ` ${v}`), ''),
          stroke: 'ink-2',
          width: 1.4,
          dash: [0.1, 6],
          linecap: 'round',
        },
      ];
    case 'token': {
      const items = tokenAt(s.msgKind, s.at.sx, s.at.sy);
      return [{ kind: 'group', items, opacity: s.opacity }];
    }
    case 'check':
      return [{ kind: 'group', items: ackCheckAt(s.at.sx, s.at.sy, 3.4 * s.scale), opacity: s.opacity }];
    case 'ring':
      return [
        {
          kind: 'ellipse',
          cx: s.centre.sx,
          cy: s.centre.sy,
          rx: s.rx * s.scale,
          ry: s.ry * s.scale,
          stroke: 'state-success',
          width: 1.2,
          opacity: s.opacity,
        },
      ];
    case 'chip': {
      const a = state.agents.get(s.agentId);
      const feet = l.machines.find((m) => m.id === a?.machineId)?.controller?.feet;
      const out: DisplayItem[] = [];
      if (feet) out.push({ kind: 'group', items: [dotted(s.at.sx, s.at.sy + CHIP_HEIGHT / 2, feet.sx, feet.sy)], opacity: s.opacity });
      out.push({
        kind: 'group',
        items: taskChip(taskRef(a, s.taskId), s.state),
        transform: { tx: s.at.sx, ty: s.at.sy, ...(s.rotate ? { rotate: s.rotate } : {}) },
        opacity: s.opacity,
      });
      return out;
    }
  }
}

const age = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`;
};

export function drawLabels(d: DrawInput, now: number): DisplayList {
  if (!d.opts.labels) return [];
  const { layout: l, state } = d;
  const out: DisplayItem[] = [];
  for (const e of l.labelOrder) {
    if (e.kind === 'hub') {
      if (l.hub) {
        const items = hubLabel(projector(l), l.hub.roadCount);
        // SVZ-014: the layout may move the block to a clear side; shift it by the anchor's offset from the SPEC position.
        const tx = l.hub.nameAnchor.sx - l.hub.anchor.sx;
        const ty = l.hub.nameAnchor.sy - l.hub.anchor.sy - NAME_BELOW;
        out.push(...(tx === 0 && ty === 0 ? items : [{ kind: 'group' as const, transform: { tx, ty }, items }]));
      }
      continue;
    }
    const ml = l.machines.find((m) => m.id === e.id) as MachineLayout;
    const m = state.machines.get(e.id) as MachineState;
    const vs: LabelState = visualState(m, ml.stale);
    const meta = !ml.showStateLine
      ? ''
      : vs === 'stale' && m.lastSeenAt !== undefined
        ? `stale · ${age(now - m.lastSeenAt)}`
        : vs;
    out.push(...machineLabel(m.label, vs, meta, ml.anchor));
  }
  return out;
}
