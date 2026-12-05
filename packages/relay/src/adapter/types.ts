import type { AgentStatus } from '@swarmviz/core';

/** A validated SwarmRelay v0.1 envelope (docs/contracts/event-v0.1.md). */
export interface RelayEnvelope {
  schemaVersion: 1;
  streamId: string;
  eventId: string;
  sequence: number;
  eventType: string;
  /** ISO 8601 UTC with a Z suffix. */
  timestamp: string;
  machineId?: string | null;
  agentId?: string | null;
  taskId?: string | null;
  attemptId?: string | null;
  correlationId?: string | null;
  payload: Record<string, unknown>;
}

/** The fixture vocabulary for classifying one envelope. */
export type Classification = 'accept' | 'skip-unknown-event' | 'invalid-envelope' | 'invalid-payload' | 'unsupported-version';

export interface ValidationResult {
  outcome: Classification;
  /** Why an invalid or unsupported envelope was refused. Absent on accept and skip. */
  reason?: string;
  /** Present when the envelope itself is well formed (accept and skip-unknown-event). */
  envelope?: RelayEnvelope;
}

export type RelayDiagnosticCode =
  | 'invalid-envelope'
  | 'invalid-payload'
  | 'unsupported-version'
  | 'unknown-event'
  | 'gap'
  | 'stream-replaced'
  | 'conflict'
  | 'result-rejected'
  | 'legacy-message'
  | 'stale-attempt'
  | 'unknown-status'
  | 'approval-unmatched'
  | 'unmapped-event';

export interface RelayDiagnostic {
  code: RelayDiagnosticCode;
  message: string;
  streamId?: string;
  eventId?: string;
  sequence?: number;
}

/**
 * Host hook (ADR 0005 section 15.2): identity of an agent from the relay's free-text
 * `runtime`. The adapter never guesses; without this hook the fields stay absent.
 */
export interface AgentIdentity {
  provider?: string;
  model?: string;
  modelLabel?: string;
  harness?: string;
  effort?: string;
}

export interface RelayAdapterOptions {
  identify?: (runtimeLabel: string) => AgentIdentity | undefined;
  onDiagnostic?: (diagnostic: RelayDiagnostic) => void;
}

export interface RelayCursor {
  streamId?: string;
  /** Last applied sequence; zero before the first event. */
  sequence: number;
}

export type { AgentStatus };
