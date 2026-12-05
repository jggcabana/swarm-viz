import { describe, expect, it } from 'vitest';
import { normalize } from '../../model/normalize.js';
import type { AgentData } from '../../model/types.js';
import type { SceneOptions } from '../../runtime/types.js';
import { layoutFleet } from '../layout.js';
import type { FleetOptions } from '../types.js';
import { renderCard } from './card.js';

function render(agents: AgentData[], id: string, compact = false): HTMLElement {
  const state = normalize({ machines: [{ id: 'm1', label: 'Box', agents }] });
  const layout = layoutFleet(state, { width: 900, height: 600, staleIds: new Set() });
  const overlay = document.createElement('div');
  const opts = { now: () => 0, marks: 'logo' } as unknown as SceneOptions & FleetOptions;
  renderCard(overlay, { id, compact }, { state, layout, now: 0, stale: new Set(), opts });
  return overlay;
}
const title = (o: HTMLElement): string => o.querySelector('.svz-card-title')?.textContent ?? '';
const usageRow = (o: HTMLElement): string => {
  const keys = [...o.querySelectorAll('.svz-card-k')];
  const k = keys.find((e) => e.textContent === 'usage');
  return k?.nextElementSibling?.textContent ?? '';
};

describe('card header role (SPEC §11)', () => {
  const tree: AgentData[] = [{ id: 'c', label: 'Atlas', agents: [{ id: 's', label: 'Scout' }] }, { id: 'x', label: 'Extra' }];
  it('falls back to the structural role word, never the agent label', () => {
    expect(title(render(tree, 'c'))).toBe('Box / controller');
    expect(title(render(tree, 's'))).toBe('Box / sub-agent');
    expect(title(render(tree, 'x'))).toBe('Box / agent');
  });
  it('shows roleLabel verbatim when the source gives one', () => {
    expect(title(render([{ id: 'c', label: 'Atlas', roleLabel: 'mock' }], 'c'))).toBe('Box / mock');
  });
});

describe('card usage row (SPEC §11)', () => {
  it('marks a simulated reading', () => {
    expect(usageRow(render([{ id: 'c', usage: { windowPercent: 42, simulated: true } }], 'c'))).toBe('42% · simulated');
    expect(usageRow(render([{ id: 'c', usage: { simulated: true } }], 'c'))).toContain('· simulated');
  });
  it('shows nothing extra for a real or unstated reading', () => {
    expect(usageRow(render([{ id: 'c', usage: { windowPercent: 42 } }], 'c'))).toBe('42%');
    expect(usageRow(render([{ id: 'c', usage: { windowPercent: 42, simulated: false } }], 'c'))).toBe('42%');
  });
});
