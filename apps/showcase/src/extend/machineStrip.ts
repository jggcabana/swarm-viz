/**
 * "Machine strip": a second VizScene built only from the public `@swarmviz/core` entry point (SVZ-015).
 * One horizontal row of machines. Each shows the SPEC §4 machine glyph, its SPEC §5 state label and
 * its controller's SPEC §7 status text. No motion: frame() is always false. Paint is tokens only.
 */
import {
  FORMS,
  MAX_SCALE,
  NAME_BELOW,
  PADDING,
  STATE_BELOW,
  controllerOf,
  isStale,
  machine,
  machineLabel,
  patch,
  project,
} from '@swarmviz/core';
import type {
  DisplayItem,
  DisplayList,
  EntityRef,
  FleetState,
  LabelState,
  MachineState,
  SceneContext,
  VizScene,
} from '@swarmviz/core';

const NS = 'http://www.w3.org/2000/svg';
/** Width used before the runtime has measured the host (jsdom, first paint). */
const FALLBACK = { width: 640, height: 220 };
/** SPEC §5 label block: NAME_BELOW and STATE_BELOW are exported; the status line goes one STATE_BELOW lower again. */
const STATUS_BELOW = NAME_BELOW + STATE_BELOW + STATE_BELOW;

const word = (s: string): string => s.replace('-', ' ');

/** Same rule as the Fleet scene's age text (not exported by the library; see finding F4). */
const age = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`;
};

interface Row {
  m: MachineState;
  visual: LabelState;
  meta: string;
  status: string;
}

export function createMachineStrip(): VizScene {
  let svg: SVGSVGElement | undefined;
  let ctx: SceneContext | undefined;
  let state: FleetState | undefined;
  let focused: string | null = null;
  let prevRole: string | null = null;

  const rows = (s: FleetState, c: SceneContext): Row[] => {
    const now = c.options.now();
    const out: Row[] = [];
    for (const m of s.machines.values()) {
      if (m.role === 'commander') continue;
      const stale = isStale(m, now, c.options.staleAfterMs);
      const visual: LabelState = stale ? 'stale' : m.status;
      const meta = stale && m.lastSeenAt !== undefined ? `stale · ${age(now - m.lastSeenAt)}` : visual;
      const ctl = controllerOf(s, m.id);
      out.push({ m, visual, meta, status: ctl ? `${ctl.label}: ${word(ctl.status)}` : 'no controller reported' });
    }
    return out;
  };

  const draw = (): void => {
    if (!svg || !ctx || !state) return;
    const width = ctx.size.width || FALLBACK.width;
    const height = ctx.size.height || FALLBACK.height;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const list: DisplayItem[] = [];
    const rs = rows(state, ctx);
    if (rs.length > 0) {
      const cell = width / rs.length;
      // The widest form is 2 * (w + d) u across; fit it in a cell, never past the Fleet's own cap.
      const S = Math.min(MAX_SCALE, cell / 3.6);
      const extent = (m: MachineState) => {
        const [w, d, h] = FORMS[m.form];
        return { top: ((w + d) / 2 + h) * S, bottom: ((w + d) / 2) * S };
      };
      const top = Math.max(...rs.map((r) => extent(r.m).top));
      const bottom = Math.max(...rs.map((r) => extent(r.m).bottom));
      const blockH = top + bottom + (ctx.options.labels ? STATUS_BELOW + 4 : 0);
      const oy = Math.max(PADDING / 2, (height - blockH) / 2) + top;
      rs.forEach((r, i) => {
        const cx = cell * (i + 0.5);
        const p = (x: number, y: number, z = 0) => project(x, y, z, S, { x: cx, y: oy });
        const glyph = machine(p, 0, 0, { form: r.m.form, state: r.visual === 'hub' ? 'unknown' : r.visual, ...(r.m.simulated ? { simulated: true } : {}) });
        const items: DisplayItem[] = [...glyph.list];
        if (ctx!.options.labels) {
          const anchor = p(glyph.size.w, glyph.size.d, 0);
          items.push(...machineLabel(r.m.label, r.visual, r.meta, anchor));
          items.push({ kind: 'text', x: anchor.sx, y: anchor.sy + STATUS_BELOW, text: r.status, font: 'mono', size: 10, anchor: 'middle', fill: 'ink-2' });
        }
        if (focused === r.m.id) {
          items.push({ kind: 'rect', x: cx - cell / 2 + 2, y: 2, w: cell - 4, h: height - 4, rx: 2, stroke: 'ink', width: 1.2 });
        }
        list.push({ kind: 'group', key: `machine:${r.m.id}`, items });
      });
    }
    patch(svg, list satisfies DisplayList);
  };

  return {
    mount(c) {
      ctx = c;
      prevRole = c.host.getAttribute('role');
      // Not interactive (no pick helper is exported, finding F7), so an image with a name from describe().
      c.host.setAttribute('role', 'img');
      svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'svz-strip');
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');
      svg.setAttribute('aria-hidden', 'true');
      c.host.append(svg);
    },
    update(s, _cues, c) {
      state = s;
      ctx = c;
      draw();
    },
    frame() {
      return false;
    },
    resize(c) {
      ctx = c;
      draw();
    },
    restyle(c) {
      ctx = c;
      draw();
    },
    focus(ref: EntityRef | null) {
      focused = ref?.kind === 'machine' ? ref.id : null;
      draw();
    },
    describe(s) {
      // describe() gets only the state, so the stale rule needs the context captured in mount (finding F3).
      const rs = ctx ? rows(s, ctx) : [];
      if (rs.length === 0) return 'Machine strip: no machines.';
      const parts = rs.map((r) => `${r.m.label} ${r.visual === 'stale' ? r.meta : r.visual}, ${r.status}`);
      return `Machine strip: ${rs.length} ${rs.length === 1 ? 'machine' : 'machines'}. ${parts.join('; ')}.`;
    },
    dispose() {
      svg?.remove();
      svg = undefined;
      if (ctx) {
        if (prevRole === null) ctx.host.removeAttribute('role');
        else ctx.host.setAttribute('role', prevRole);
      }
      ctx = undefined;
      state = undefined;
    },
  };
}
