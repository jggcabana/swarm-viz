/**
 * `<svz-fleet>`: the Fleet scene as a Custom Element (ADR 0001), built on `defineVizElement` (ADR 0006)
 * with declarative `<svz-machine>` / `<svz-agent>` children. Rendering belongs to core.
 */
import { createFleetScene, fleetModel } from '@swarmviz/core';
import type { EntityRef, FleetData, FleetEvent, FleetOptions, FleetState, MarkSet, VizOptions } from '@swarmviz/core';
import { MACHINE_ATTRIBUTES, AGENT_ATTRIBUTES, isDeclarativeMutation, readFleetData } from '../declarative/read.js';
import { commonOptionsFromAttributes, createVizElementClass } from '../viz/viz-element.js';
import type { VizElementConfig } from '../viz/viz-element.js';

export type SvzFleetOptions = VizOptions & FleetOptions;

const MARKS: readonly string[] = ['logo', 'ascii', 'monogram'] satisfies MarkSet[];

/** Options carried by attributes. Absent or invalid attributes contribute nothing. */
export function optionsFromAttributes(el: Element): SvzFleetOptions {
  const out: SvzFleetOptions = commonOptionsFromAttributes(el);
  const marks = el.getAttribute('marks');
  if (marks !== null && MARKS.includes(marks)) out.marks = marks as MarkSet;
  const hub = el.getAttribute('hub');
  if (hub === 'show' || hub === 'hide') out.hub = hub;
  return out;
}

const fleetOnly = (el: Element): Partial<SvzFleetOptions> => {
  const { marks, hub } = optionsFromAttributes(el);
  return { ...(marks !== undefined ? { marks } : {}), ...(hub !== undefined ? { hub } : {}) };
};

export const FLEET_ELEMENT_CONFIG: VizElementConfig<FleetOptions, FleetData, EntityRef> = {
  attributes: ['marks', 'hub'],
  optionsFromAttributes: fleetOnly,
  // No `<svz-machine>` children yet: stay 'waiting for data' rather than claim an empty fleet.
  readData: (el, initial) => {
    const data = readFleetData(el);
    return initial && data.machines.length === 0 ? undefined : data;
  },
  content: {
    attributeFilter: [...new Set<string>([...MACHINE_ATTRIBUTES, ...AGENT_ATTRIBUTES])],
    changes: isDeclarativeMutation,
  },
  isRef: (v): v is EntityRef => typeof v === 'object' && v !== null && 'kind' in v,
};

const FleetElementBase = createVizElementClass<FleetOptions, FleetData, FleetState, FleetEvent, EntityRef>(
  createFleetScene(),
  fleetModel,
  FLEET_ELEMENT_CONFIG,
);

export class SvzFleetElement extends FleetElementBase {}
