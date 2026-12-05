/**
 * Declarative `<SwarmMachine>` / `<SwarmAgent>` children -> FleetData, the React counterpart of the
 * `<svz-machine>` / `<svz-agent>` elements. The components render nothing; `<SwarmFleet>` reads their
 * props. Props that are undefined stay absent (normalize owns defaults).
 */
import { Children, Fragment, isValidElement } from 'react';
import type { ReactNode } from 'react';
import type { AgentData, FleetData, MachineData } from '@swarmviz/core';

export type SwarmAgentProps = Omit<AgentData, 'agents'> & { children?: ReactNode };
export type SwarmMachineProps = Omit<MachineData, 'agents'> & { children?: ReactNode };

/** Declarative agent. Nest `<SwarmAgent>` children for sub-agents. Renders nothing. */
export function SwarmAgent(_props: SwarmAgentProps): null {
  return null;
}

/** Declarative machine. Put `<SwarmAgent>` children inside. Renders nothing. */
export function SwarmMachine(_props: SwarmMachineProps): null {
  return null;
}

/** Own props without `children`, dropping undefined values. */
function plain<T extends { children?: ReactNode }>(props: T): Omit<T, 'children'> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) if (k !== 'children' && v !== undefined) out[k] = v;
  return out as Omit<T, 'children'>;
}

/** Flatten arrays and fragments; keep only valid elements. */
function elementsOf(node: ReactNode): { type: unknown; props: Record<string, unknown> }[] {
  const out: { type: unknown; props: Record<string, unknown> }[] = [];
  for (const child of Children.toArray(node)) {
    if (!isValidElement(child)) continue;
    const props = child.props as Record<string, unknown>;
    if (child.type === Fragment) out.push(...elementsOf(props['children'] as ReactNode));
    else out.push({ type: child.type, props });
  }
  return out;
}

function agentsOf(node: ReactNode): AgentData[] {
  const out: AgentData[] = [];
  for (const el of elementsOf(node)) {
    if (el.type !== SwarmAgent) continue;
    const props = el.props as SwarmAgentProps;
    if (!props.id) continue;
    const agents = agentsOf(props.children);
    out.push({ ...plain(props), ...(agents.length > 0 ? { agents } : {}) } as AgentData);
  }
  return out;
}

/** FleetData from `<SwarmMachine>` children, or undefined when there are none. */
export function composeFleetData(children: ReactNode): FleetData | undefined {
  const machines: MachineData[] = [];
  for (const el of elementsOf(children)) {
    if (el.type !== SwarmMachine) continue;
    const props = el.props as SwarmMachineProps;
    if (!props.id) continue;
    const agents = agentsOf(props.children);
    machines.push({ ...plain(props), ...(agents.length > 0 ? { agents } : {}) } as MachineData);
  }
  return machines.length > 0 ? { machines } : undefined;
}
