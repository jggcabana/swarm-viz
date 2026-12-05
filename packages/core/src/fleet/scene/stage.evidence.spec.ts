/**
 * Visual evidence for the commander's comparison against docs/design/swarmviz/reference/. Renders the
 * SPEC §3 desktop sample through the real runtime and scene (jsdom) and writes
 * docs/handoffs/SVZ-005-stage-{dark,light}.svg with tokens.css inlined. Writes only when
 * SVZ_EVIDENCE=1; otherwise it just checks the serialization works.
 */
import { describe, expect, it } from 'vitest';
import type { FleetData, MachineData } from '../../model/types.js';
import { createViz } from '../../runtime/create-viz.js';
import type { MotionTokens } from '../../runtime/types.js';
import type { FleetOptions } from '../types.js';
import { createFleetScene } from './scene.js';

type Fs = { readFileSync: (p: string, enc: string) => string; writeFileSync: (p: string, data: string) => void };
type Path = { resolve: (...parts: string[]) => string; dirname: (p: string) => string };
type Url = { fileURLToPath: (url: string) => string };
// @ts-expect-error no Node typings in this package
const fs = (await import('node:fs')) as Fs;
// @ts-expect-error no Node typings in this package
const path = (await import('node:path')) as Path;
// @ts-expect-error no Node typings in this package
const url = (await import('node:url')) as Url;
const write = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SVZ_EVIDENCE === '1';

const NOW = Date.parse('2026-12-06T10:00:00Z');
const W = 1440;
const H = 900;

const sample = (): FleetData => {
  const machines: MachineData[] = [
    {
      id: 'den-tower',
      form: 'tower',
      status: 'online',
      lastSeenAt: '2026-12-06T09:59:50Z',
      agents: [
        {
          id: 'den-ctl',
          label: 'den controller',
          status: 'busy',
          provider: 'anthropic',
          task: { id: 't1', ref: 'PAN-101', status: 'running' },
          activeSubAgents: 3,
          agents: [
            { id: 'den-s1', status: 'busy' },
            { id: 'den-s2', status: 'stalled' },
            { id: 'den-s3', status: 'busy' },
          ],
        },
      ],
    },
    {
      id: 'shelf-mini',
      form: 'mini',
      status: 'online',
      lastSeenAt: '2026-12-06T09:59:55Z',
      agents: [
        {
          id: 'shelf-ctl',
          status: 'idle',
          provider: 'openai',
          activeSubAgents: 2,
          agents: [
            { id: 'shelf-s1', status: 'idle' },
            { id: 'shelf-s2', status: 'idle' },
          ],
        },
      ],
    },
    {
      id: 'attic-laptop',
      form: 'slab',
      status: 'online',
      lastSeenAt: '2026-12-06T09:54:00Z',
      agents: [{ id: 'attic-ctl', status: 'exhausted', provider: 'google', activeSubAgents: 0 }],
    },
  ];
  return {
    machines,
    messages: [{ id: 'm1', from: 'commander', to: 'den-tower', kind: 'work', sentAt: '2026-12-06T09:59:00Z', acked: false }],
  };
};

function stage(theme: 'dark' | 'light', css: string): string {
  const host = document.createElement('div');
  host.getBoundingClientRect = () => ({ width: W, height: H }) as DOMRect;
  document.body.append(host);
  const viz = createViz<FleetOptions>(
    host,
    createFleetScene({ planMotion: () => [] }),
    { now: () => NOW },
    { readMotionTokens: () => ({}) as MotionTokens },
  );
  viz.setData(sample());
  const inner = host.querySelector('svg')!.innerHTML;
  viz.dispose();
  host.remove();
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="svz svz-${theme}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<style>${css}</style><rect width="100%" height="100%" fill="var(--svz-ground)"/>${inner}</svg>\n`
  );
}

describe('SPEC §3 desktop sample stage', () => {
  it('serializes a themed standalone SVG (and writes the evidence files with SVZ_EVIDENCE=1)', () => {
    const here = path.dirname(url.fileURLToPath(import.meta.url));
    const css = fs.readFileSync(path.resolve(here, '../../../tokens.css'), 'utf8') + fs.readFileSync(path.resolve(here, '../../../styles.css'), 'utf8');
    for (const theme of ['dark', 'light'] as const) {
      const svg = stage(theme, css);
      expect(svg).toContain('data-key="agent:den-ctl"');
      expect(svg).toContain('PAN-101');
      expect(svg).not.toContain('<script');
      if (write) fs.writeFileSync(path.resolve(here, `../../../../../docs/handoffs/SVZ-005-stage-${theme}.svg`), svg);
    }
  });
});
