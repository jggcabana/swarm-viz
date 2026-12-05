/**
 * Declarative `<svz-machine>` / `<svz-agent>` children -> FleetData (ADR 0001 amendment).
 * Unknown or absent attributes stay absent: nothing is defaulted here (normalize owns defaults).
 */
import type {
  AgentData,
  AgentStatus,
  FleetData,
  MachineData,
  MachineForm,
  MachineStatus,
} from '@swarmviz/core';

export const MACHINE_TAG = 'svz-machine';
export const AGENT_TAG = 'svz-agent';

export const MACHINE_ATTRIBUTES = ['id', 'label', 'form', 'status', 'simulated', 'last-seen-at'] as const;
export const AGENT_ATTRIBUTES = [
  'id',
  'label',
  'role',
  'status',
  'provider',
  'model',
  'harness',
  'effort',
  'runtime-label',
] as const;

const FORMS: readonly string[] = ['box', 'tower', 'mini', 'slab'] satisfies MachineForm[];
const MACHINE_STATUSES: readonly string[] = ['online', 'offline', 'unknown'] satisfies MachineStatus[];
const AGENT_STATUSES: readonly string[] = [
  'idle',
  'busy',
  'awaiting-approval',
  'blocked',
  'stalled',
  'failed',
  'exhausted',
  'paused',
  'offline',
  'unknown',
] satisfies AgentStatus[];

/** Attribute text, or undefined when the attribute is absent (an empty value is kept as ''). */
const text = (el: Element, name: string): string | undefined => el.getAttribute(name) ?? undefined;

/** Value restricted to a vocabulary; anything else is treated as absent. */
const oneOf = <T extends string>(el: Element, name: string, allowed: readonly string[]): T | undefined => {
  const v = text(el, name);
  return v !== undefined && allowed.includes(v) ? (v as T) : undefined;
};

/** Boolean attribute: absent -> undefined; present -> true unless "false". */
const flag = (el: Element, name: string): boolean | undefined => {
  const v = text(el, name);
  return v === undefined ? undefined : v.trim().toLowerCase() !== 'false';
};

const childrenWithTag = (el: Element, tag: string): Element[] =>
  Array.from(el.children).filter((c) => c.localName === tag);

function readAgents(parent: Element): AgentData[] {
  const out: AgentData[] = [];
  for (const el of childrenWithTag(parent, AGENT_TAG)) {
    const a = readAgent(el);
    if (a) out.push(a);
  }
  return out;
}

export function readAgent(el: Element): AgentData | undefined {
  const id = text(el, 'id');
  if (!id) return undefined; // an agent without an id cannot be addressed
  const out: AgentData = { id };
  const label = text(el, 'label');
  if (label !== undefined) out.label = label;
  const status = oneOf<AgentStatus>(el, 'status', AGENT_STATUSES);
  if (status !== undefined) out.status = status;
  const provider = text(el, 'provider');
  if (provider !== undefined) out.provider = provider;
  const model = text(el, 'model');
  if (model !== undefined) out.model = model;
  const harness = text(el, 'harness');
  if (harness !== undefined) out.harness = harness;
  const effort = text(el, 'effort');
  if (effort !== undefined) out.effort = effort;
  const runtimeLabel = text(el, 'runtime-label');
  if (runtimeLabel !== undefined) out.runtimeLabel = runtimeLabel;
  const role = text(el, 'role');
  if (role !== undefined) out.roleLabel = role;
  const agents = readAgents(el);
  if (agents.length > 0) out.agents = agents;
  return out;
}

export function readMachine(el: Element): MachineData | undefined {
  const id = text(el, 'id');
  if (!id) return undefined;
  const out: MachineData = { id };
  const label = text(el, 'label');
  if (label !== undefined) out.label = label;
  const form = oneOf<MachineForm>(el, 'form', FORMS);
  if (form !== undefined) out.form = form;
  const status = oneOf<MachineStatus>(el, 'status', MACHINE_STATUSES);
  if (status !== undefined) out.status = status;
  const simulated = flag(el, 'simulated');
  if (simulated !== undefined) out.simulated = simulated;
  const lastSeenAt = text(el, 'last-seen-at');
  if (lastSeenAt !== undefined) out.lastSeenAt = lastSeenAt;
  const agents = readAgents(el);
  if (agents.length > 0) out.agents = agents;
  return out;
}

/** FleetData from the direct `<svz-machine>` children of `root`. */
export function readFleetData(root: Element): FleetData {
  const machines: MachineData[] = [];
  for (const el of childrenWithTag(root, MACHINE_TAG)) {
    const m = readMachine(el);
    if (m) machines.push(m);
  }
  return { machines };
}

const isDeclarative = (n: Node): boolean =>
  n instanceof Element && (n.localName === MACHINE_TAG || n.localName === AGENT_TAG);

/** True when a mutation record can change the declarative data (ignores the viz's own surface nodes). */
export function isDeclarativeMutation(root: Element, record: MutationRecord): boolean {
  const t = record.target;
  if (record.type === 'attributes') return isDeclarative(t);
  if (record.type !== 'childList') return false;
  if (t !== root && !isDeclarative(t)) return false;
  return Array.from(record.addedNodes).some(isDeclarative) || Array.from(record.removedNodes).some(isDeclarative);
}
