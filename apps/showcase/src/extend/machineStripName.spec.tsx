import { afterEach, describe, expect, it } from 'vitest';
import { createViz } from '@swarmviz/core';
import type { VizHandle } from '@swarmviz/core';
import { createMachineStrip } from './machineStrip';
import { HERO, NOW } from '../data/synthetic';

let handle: VizHandle | undefined;
afterEach(() => handle?.dispose());

describe('Machine strip accessible name', () => {
  it('reads "waiting for data" on mount, before setData, then names the machines', () => {
    const host = document.createElement('div');
    handle = createViz(host, createMachineStrip, { now: () => NOW, motion: 'off' });
    expect(host.getAttribute('aria-label')).toBe('Machine strip: waiting for data.');
    handle.setData(HERO);
    expect(host.getAttribute('aria-label')).toMatch(/^Machine strip: 3 machines\./);
  });
});
