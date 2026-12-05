/** Text for every SPEC §5 machine state and §7 agent status: color is never the only signal. */
import type { AgentStatus } from '@swarmviz/core';
import type { MachineState } from './synthetic';

export const MACHINE_TEXT: Record<MachineState | 'simulated', string> = {
  online: 'solid faces, filled LED, filled-dot label, dashed road',
  stale: 'top face hatched, hollow ring LED, clock label, dotted road',
  offline: 'ground-filled faces, no LED, power label, dotted road',
  unknown: 'dashed outline, no lid, dashed ring and ? label, dotted road',
  simulated: 'dotted side faces and a SIMULATED tag; combines with any state',
};

export const AGENT_TEXT: Record<AgentStatus, string> = {
  idle: 'hollow ring badge, open eyes, sits',
  busy: 'filled dot badge, open eyes, stands and breathes',
  'awaiting-approval': 'flag badge, raised brows, stands (needs a human)',
  blocked: 'bar badge, angry brows, narrowed eyes (needs a human)',
  stalled: 'hourglass badge, wide stare, frozen mid-step, dashed ground ring',
  failed: 'solid red badge with a cross, X eyes, tilted, cracked',
  exhausted: 'empty battery badge, drooping closed eyes, sits',
  paused: 'pause bars badge, half-lidded eyes, stands',
  offline: 'power badge, flat eyes, sits, ground-filled body',
  unknown: '? badge, no eyes, dashed hollow body',
};

export const TOKEN_GROUPS: Record<string, readonly string[]> = {
  structure: ['ground', 'ground-2', 'ink', 'ink-2', 'edge', 'edge-2', 'face-top', 'face-left', 'face-right'],
  state: ['state-running', 'state-success', 'state-warning', 'state-attention', 'state-error', 'state-unknown'],
  message: ['msg-work', 'msg-question', 'msg-status'],
};

export const EVENT_TYPES = [
  'machine-upsert',
  'machine-remove',
  'heartbeat',
  'agent-upsert',
  'agent-remove',
  'agent-status',
  'lease',
  'complete',
  'fail',
  'cancel',
  'requeue',
  'message',
  'message-ack',
] as const;
