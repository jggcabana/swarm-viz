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
  ageText,
  controllerOf,
  createSvgSurface,
  isStale,
  machine,
  machineLabel,
  makeProject,
  patch,
  statusWord,
  visualState,
} from '@swarmviz/core';
import type {
  DisplayItem,
  EntityRef,
  FleetState,
  LabelState,
  MachineState,
  SceneContext,
  SvgSurface,
  VizScene,
} from '@swarmviz/core';

/** Width used before the runtime has measured the host (jsdom, first paint). */
const FALLBACK = { width: 640, height: 220 };
/** SPEC §5 label block: NAME_BELOW and STATE_BELOW are exported; the status line goes one STATE_BELOW lower again. */
const STATUS_BELOW = NAME_BELOW + STATE_BELOW + STATE_BELOW;

interface Row {
  m: MachineState;
  visual: LabelState;
  meta: string;
  status: string;
}

const rows = (s: FleetState, c: SceneContext): Row[] => {
  const now = c.options.now();
  const out: Row[] = [];
  for (const m of s.machines.values()) {
    if (m.role === 'commander') continue;
    const stale = isStale(m, now, c.options.staleAfterMs);
    const visual: LabelState = visualState(m, stale);
    const meta = stale && m.lastSeenAt !== undefined ? `stale · ${ageText(now - m.lastSeenAt)}` : visual;
    const ctl = controllerOf(s, m.id);
    out.push({ m, visual, meta, status: ctl ? `${ctl.label}: ${statusWord(ctl.status)}` : 'no controller reported' });
  }
  return out;
};

export function createMachineStrip(): VizScene {
  let surface: SvgSurface | undefined;
  let ctx: SceneContext | undefined;
  let state: FleetState | undefined;
  let focused: string | null = null;

  const draw = (): void => {
    if (!surface || !ctx || !state) return;
    const { width, height } = surface.fit();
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
        const p = makeProject(S, { x: cx, y: oy });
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
    patch(surface.svg, list);
  };

  return {
    mount(c) {
      ctx = c;
      // Not interactive, so an image with a name from describe(); the svg itself is hidden from assistive tech.
      surface = createSvgSurface(c, { className: 'svz-strip', role: 'img', decorative: true, fallback: FALLBACK });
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
    waiting: () => 'Machine strip: waiting for data.',
    // `c` is the runtime's context. The fallback to the last one seen exists only because the existing strip
    // spec still calls describe(state) with one argument (handoff: proposal to drop it).
    describe(s, c = ctx as SceneContext) {
      const rs = rows(s, c);
      if (rs.length === 0) return 'Machine strip: no machines.';
      const parts = rs.map((r) => `${r.m.label} ${r.visual === 'stale' ? r.meta : r.visual}, ${r.status}`);
      return `Machine strip: ${rs.length} ${rs.length === 1 ? 'machine' : 'machines'}. ${parts.join('; ')}.`;
    },
    dispose() {
      surface?.dispose();
      surface = undefined;
      ctx = undefined;
      state = undefined;
    },
  };
}
