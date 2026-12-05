/**
 * SPEC §11 agent card: an HTML popover in the overlay. Text is set with textContent only; the two
 * small inline SVGs (mark, state badge) come from the glyph builders through toSvgMarkup.
 * Unknown renders as a dashed "?" box plus the word "unknown"; `runtimeLabel` is shown verbatim.
 */
import { toSvgMarkup } from '../../display/serialize.js';
import type { DisplayList } from '../../display/types.js';
import type { AgentState, FleetState } from '../../model/types.js';
import type { SceneOptions } from '../../runtime/types.js';
import { STATUS_TOKEN, markTile, stateGlyph } from '../glyphs/index.js';
import type { FleetLayout } from '../layout.js';
import type { FleetOptions } from '../types.js';
import { statusWord } from './describe.js';

export interface CardEnv {
  state: FleetState;
  layout: FleetLayout;
  now: number;
  stale: ReadonlySet<string>;
  opts: SceneOptions & FleetOptions;
}

const WIDTH = 300;
const COMPACT_WIDTH = 220;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function svgBox(list: DisplayList, half: number, size: number): HTMLElement {
  const wrap = el('span', 'svz-card-glyph');
  wrap.innerHTML =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-half} ${-half} ${half * 2} ${half * 2}" aria-hidden="true">` +
    `${toSvgMarkup(list)}</svg>`;
  return wrap;
}

const unknown = (): HTMLElement => {
  const w = el('span', 'svz-unknown');
  w.append(el('span', 'svz-unknown-box', '?'), document.createTextNode('unknown'));
  return w;
};

export function leaseText(expiresAt: number | undefined, now: number): string | undefined {
  if (expiresAt === undefined) return undefined;
  const ms = expiresAt - now;
  if (ms <= 0) return 'lease expired';
  const s = Math.ceil(ms / 1000);
  return `lease ${s < 60 ? `${s}s` : s < 3600 ? `${Math.ceil(s / 60)}m` : `${Math.floor(s / 3600)}h ${Math.ceil((s % 3600) / 60)}m`} left`;
}

function subLine(a: AgentState, state: FleetState): string {
  if (a.depth > 0) return `sub-agent of ${state.agents.get(a.parentId ?? '')?.label ?? a.parentId ?? 'unknown'}`;
  const kids = a.childIds.map((id) => state.agents.get(id)).filter((x): x is AgentState => x !== undefined);
  const stalled = kids.filter((k) => k.status === 'stalled').length;
  const count =
    a.activeSubAgents === undefined ? `${kids.length} listed sub-agents · active count unknown` : `${a.activeSubAgents} sub-agents`;
  return stalled > 0 ? `${count} · ${stalled} stalled` : count;
}

/** Render (or clear, when `target` is null) the card for an agent. Replaces the overlay's children. */
export function renderCard(overlay: HTMLElement, target: { id: string; compact: boolean } | null, env: CardEnv): void {
  overlay.replaceChildren();
  const a = target ? env.state.agents.get(target.id) : undefined;
  if (!target || !a) return;
  const machine = env.state.machines.get(a.machineId);
  const ml = env.layout.machines.find((m) => m.id === a.machineId);
  const place = [ml?.controller, ...(ml?.subs ?? [])].find((p) => p?.agentId === a.id);
  const isCtl = machine?.agentIds[0] === a.id;
  const stale = env.stale.has(a.machineId);
  const w = target.compact ? COMPACT_WIDTH : WIDTH;
  const set = env.opts.marks ?? 'logo';

  const card = el('div', `svz-card${target.compact ? ' svz-card-compact' : ''}`);
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', `${a.label} details`);
  const fx = place?.feet.sx ?? 0;
  const fy = place?.feet.sy ?? 0;
  card.style.cssText = `position:absolute;box-sizing:border-box;width:${w}px;pointer-events:auto;left:${Math.round(
    Math.max(8, Math.min(fx + 18, env.layout.width - w - 8)),
  )}px;top:${Math.round(Math.max(8, Math.min(fy - 90, env.layout.height - 210)))}px`;

  const pill = el('span', 'svz-card-pill');
  pill.style.color = `var(--svz-${STATUS_TOKEN[a.status]})`;
  pill.append(
    svgBox(
      [
        { kind: 'circle', cx: 0, cy: 0, r: 5.6, fill: 'ground-2', stroke: STATUS_TOKEN[a.status], width: 1.15 },
        ...stateGlyph(a.status),
      ],
      7,
      14,
    ),
    document.createTextNode(`${statusWord(a.status)}${stale ? ' · stale' : ''}`),
  );
  const head = el('div', 'svz-card-head');
  const titles = el('div', 'svz-card-titles');
  titles.append(el('div', 'svz-card-title', `${machine?.label ?? a.machineId} / ${isCtl ? 'controller' : a.label}`));
  if (!target.compact) titles.append(el('div', 'svz-card-sub', subLine(a, env.state)));
  head.append(...(isCtl && !target.compact ? [svgBox(markTile(a.provider, set, env.opts.renderMark?.(a.provider, set) ?? null), 6.5, 22)] : []), titles);
  if (!target.compact) head.append(pill);
  card.append(head);

  const task = a.task;
  const taskText = task ? [task.ref ?? task.id, leaseText(task.leaseExpiresAt, env.now)].filter(Boolean).join(' · ') : 'none';
  if (target.compact) {
    const row = el('div', 'svz-card-line');
    row.append(pill, document.createTextNode(` ${task ? taskText : ''}`));
    card.append(row, el('div', 'svz-card-line', a.runtimeLabel ?? [a.provider, a.modelLabel ?? a.model].filter(Boolean).join(' · ')));
  } else {
    const grid = el('div', 'svz-card-grid');
    const rows: [string, string | undefined][] = [
      ['provider', a.provider],
      ['model', a.modelLabel ?? a.model],
      ['harness', a.harness],
      ['effort', a.effort],
      ['task', taskText],
      ...(a.runtimeLabel !== undefined ? ([['runtime', a.runtimeLabel]] as [string, string][]) : []),
    ];
    for (const [k, v] of rows) {
      const val = el('span', 'svz-card-v');
      if (v === undefined) val.append(unknown());
      else val.textContent = v;
      grid.append(el('span', 'svz-card-k', k), val);
    }
    const pct = a.usage?.windowPercent;
    const bar = el('span', `svz-bar${pct === undefined ? ' svz-bar-unknown' : ''}`);
    if (pct !== undefined) {
      const fill = el('span', 'svz-bar-fill');
      fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      bar.append(fill);
    }
    const usage = el('span', 'svz-card-v');
    usage.append(bar, pct === undefined ? unknown() : document.createTextNode(`${Math.round(pct)}%`));
    grid.append(el('span', 'svz-card-k', 'usage'), usage);
    card.append(grid);
  }
  overlay.append(card);
}
