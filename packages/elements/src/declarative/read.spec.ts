import { describe, expect, it } from 'vitest';
import { readFleetData } from './read.js';

const root = (html: string): HTMLElement => {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
};

describe('readFleetData', () => {
  it('builds machines with nested agents and sub-agents', () => {
    const data = readFleetData(
      root(`
      <svz-machine id="m1" label="Alpha" form="tower" status="online" simulated last-seen-at="2026-12-06T10:00:00Z">
        <svz-agent id="a1" label="Ctl" role="controller" status="busy" provider="anthropic" model="claude-opus-5-5"
                   harness="claude-code" effort="medium" runtime-label="opus medium (simulated)">
          <svz-agent id="a2" status="idle"></svz-agent>
        </svz-agent>
      </svz-machine>`),
    );
    expect(data).toEqual({
      machines: [
        {
          id: 'm1',
          label: 'Alpha',
          form: 'tower',
          status: 'online',
          simulated: true,
          lastSeenAt: '2026-12-06T10:00:00Z',
          agents: [
            {
              id: 'a1',
              label: 'Ctl',
              roleLabel: 'controller',
              status: 'busy',
              provider: 'anthropic',
              model: 'claude-opus-5-5',
              harness: 'claude-code',
              effort: 'medium',
              runtimeLabel: 'opus medium (simulated)',
              agents: [{ id: 'a2', status: 'idle' }],
            },
          ],
        },
      ],
    });
  });

  it('keeps absent attributes absent', () => {
    const data = readFleetData(root('<svz-machine id="m1"><svz-agent id="a1"></svz-agent></svz-machine>'));
    const m = data.machines[0]!;
    expect(Object.keys(m).sort()).toEqual(['agents', 'id']);
    expect(Object.keys(m.agents![0]!)).toEqual(['id']);
  });

  it('treats unknown vocabulary values as absent and skips id-less elements', () => {
    const data = readFleetData(
      root(
        '<svz-machine id="m1" status="sleeping" form="cube" simulated="false"></svz-machine><svz-machine label="x"></svz-machine>',
      ),
    );
    expect(data.machines).toEqual([{ id: 'm1', simulated: false }]);
  });

  it('only reads direct children', () => {
    const data = readFleetData(root('<div><svz-machine id="m1"></svz-machine></div>'));
    expect(data.machines).toEqual([]);
  });
});
