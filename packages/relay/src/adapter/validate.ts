import type { Classification, RelayEnvelope, ValidationResult } from './types.js';

type Obj = Record<string, unknown>;
type Rule = (p: Obj) => string | undefined;
type IdField = 'machineId' | 'agentId' | 'taskId' | 'attemptId';

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const nonblank = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const present = (p: Obj, k: string): boolean => p[k] !== undefined;

// ---------------------------------------------------------------- timestamps (no clock, no Date)

const TS = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?Z$/;

function daysInMonth(y: number, m: number): number {
  if (m === 2) return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

/** Sortable key for a valid UTC timestamp, or undefined. Calendar-checked. */
function timeKey(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const m = TS.exec(v);
  if (!m) return undefined;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6]].map(Number) as [number, number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo) || h > 23 || mi > 59 || s > 59) return undefined;
  return `${m[1]}${m[2]}${m[3]}${m[4]}${m[5]}${m[6]}.${(m[7] ?? '').padEnd(9, '0')}`;
}

// ---------------------------------------------------------------- field rules

const text = (k: string): Rule => (p) => (nonblank(p[k]) ? undefined : `${k} must be a nonblank string`);
const optText = (k: string): Rule => (p) => (!present(p, k) || nonblank(p[k]) ? undefined : `${k} must be a nonblank string when supplied`);
const bool = (k: string): Rule => (p) => (typeof p[k] === 'boolean' ? undefined : `${k} must be a boolean`);
const optBool = (k: string): Rule => (p) => (!present(p, k) || typeof p[k] === 'boolean' ? undefined : `${k} must be a boolean when supplied`);
const ts = (k: string): Rule => (p) => (timeKey(p[k]) ? undefined : `${k} must be a UTC timestamp`);
const optTs = (k: string): Rule => (p) => (p[k] === undefined || p[k] === null || timeKey(p[k]) ? undefined : `${k} must be a UTC timestamp`);
const oneOf = (k: string, values: readonly string[]): Rule => (p) =>
  typeof p[k] === 'string' && values.includes(p[k]) ? undefined : `${k} must be one of ${values.join(', ')}`;
const inRange = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
/** Unknown measurement: absent or null is fine; present must be a 0..100 number. */
const pct = (k: string): Rule => (p) => (p[k] === undefined || p[k] === null || inRange(p[k]) ? undefined : `${k} must be 0..100`);
const count = (k: string): Rule => (p) =>
  p[k] === undefined || p[k] === null || (Number.isSafeInteger(p[k]) && (p[k] as number) >= 0) ? undefined : `${k} must be a nonnegative integer`;
const strings = (k: string): Rule => (p) =>
  Array.isArray(p[k]) && (p[k] as unknown[]).every(nonblank) ? undefined : `${k} must be an array of nonblank strings`;

const PATH_SHAPED = /(?:^|[\s([{"'`=])(?:[A-Za-z]:[\\/]|\\|\.{1,2}[\\/]|~[\\/]|\/(?=\S))/;
const singleLine = (s: string): boolean => !/[\r\n]/.test(s);
/** Opaque pointer: nonblank, single line, not filesystem-path shaped. */
const pointerOk = (v: unknown): boolean => nonblank(v) && singleLine(v) && !PATH_SHAPED.test(v);
const optPointer = (k: string): Rule => (p) => (!present(p, k) || pointerOk(p[k]) ? undefined : `${k} must be an opaque single-line pointer`);

function utf8Length(s: string): number {
  let n = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0) as number;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

const all =
  (...rules: Rule[]): Rule =>
  (p) => {
    for (const r of rules) {
      const e = r(p);
      if (e) return e;
    }
    return undefined;
  };

// ---------------------------------------------------------------- compound payloads

const INT31 = 2147483647;
const int31 = (v: unknown): boolean => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= INT31;

const loadRule: Rule = (p) => {
  if (!present(p, 'load')) return undefined;
  const l = p.load;
  if (!isObj(l)) return 'load must be an object';
  if (!int31(l.activeSubagents) || !int31(l.assignedTasks)) return 'load counts must be integers 0..2147483647';
  if (!Array.isArray(l.subagents)) return 'load.subagents must be an array';
  const seen = new Set<string>();
  for (const e of l.subagents) {
    if (!isObj(e) || !nonblank(e.subagentId) || !nonblank(e.runtime) || !nonblank(e.taskId) || !nonblank(e.state)) return 'load.subagents entries need nonblank strings';
    if (seen.has(e.subagentId)) return 'load.subagents ids must be unique';
    seen.add(e.subagentId);
  }
  return undefined;
};

function renewalRule(env: Obj): Rule {
  return (p) => {
    if (present(p, 'renewal') && present(p, 'renewals')) return 'renewal and renewals are mutually exclusive';
    if (present(p, 'renewal')) {
      const r = p.renewal;
      if (!isObj(r) || !nonblank(r.leaseId) || !timeKey(r.expiresAt)) return 'renewal needs leaseId and expiresAt';
      for (const k of ['agentId', 'taskId', 'attemptId']) if (!nonblank(env[k])) return `renewal requires envelope ${k}`;
    }
    if (present(p, 'renewals')) {
      if (!Array.isArray(p.renewals)) return 'renewals must be an array';
      if (!nonblank(env.agentId)) return 'renewals require envelope agentId';
      const ids = new Set<string>();
      for (const r of p.renewals) {
        if (!isObj(r) || !nonblank(r.leaseId) || !nonblank(r.taskId) || !nonblank(r.attemptId) || !timeKey(r.expiresAt)) return 'renewals entries need leaseId, taskId, attemptId and expiresAt';
        if (ids.has(r.leaseId)) return 'renewals lease ids must be unique';
        ids.add(r.leaseId);
      }
    }
    return undefined;
  };
}

const HEX_COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const verificationRule: Rule = (p) => {
  if (!Array.isArray(p.verification)) return 'verification must be an array';
  for (const v of p.verification) {
    if (!isObj(v) || !nonblank(v.command) || typeof v.status !== 'string' || !['PASS', 'FAIL', 'NOT-RUN'].includes(v.status)) return 'verification entries need command and status';
    if (v.reason !== undefined && !nonblank(v.reason)) return 'verification reason must be nonblank';
    if (v.status !== 'PASS' && !nonblank(v.reason)) return `a ${v.status} verification leg requires a reason`;
  }
  return undefined;
};

const usageRule: Rule = (p) => {
  const a = timeKey(p.intervalStart);
  const b = timeKey(p.intervalEnd);
  if (!a || !b) return 'interval bounds must be UTC timestamps';
  if (a >= b) return 'intervalStart must precede intervalEnd';
  if (typeof p.source !== 'string' || !['runner', 'statusline', 'transcript', 'simulated', 'unknown'].includes(p.source)) return 'source is not recognized';
  if (p.source === 'unknown') {
    for (const k of ['inputTokens', 'outputTokens', 'windowPercent']) if (p[k] !== undefined && p[k] !== null) return `${k} must be null or absent when source is unknown`;
  }
  return undefined;
};

const MESSAGE_TYPES = ['WORK', 'QUESTION', 'STATUS'];
const FLEET_FIELDS = ['messageId', 'senderId', 'type', 'taskId', 'boardRef', 'senderMachineId'];

/** Legacy three-field shape, or the full fleet shape (ADR 0003). Any fleet field selects the fleet shape. */
function messageRule(env: Obj): Rule {
  return (p) => {
    if (!nonblank(p.recipientType) || !nonblank(p.recipientId) || !nonblank(p.summary)) return 'recipientType, recipientId and summary are required';
    if (!FLEET_FIELDS.some((k) => present(p, k))) return undefined;
    const e = all(text('messageId'), text('senderId'), oneOf('type', MESSAGE_TYPES), optPointer('taskId'), optPointer('boardRef'), optPointer('senderMachineId'))(p);
    if (e) return e;
    if (!pointerOk(p.messageId) || !pointerOk(p.senderId)) return 'messageId and senderId must be opaque single-line ids';
    if (!['machine', 'commander', 'broadcast'].includes(p.recipientType as string)) return 'recipientType must be machine, commander or broadcast';
    if (p.recipientType === 'commander' && p.recipientId !== 'commander') return 'a commander recipient must be "commander"';
    if (p.recipientType === 'broadcast' && p.recipientId !== 'broadcast') return 'a broadcast recipient must be "broadcast"';
    const summary = p.summary as string;
    if (!singleLine(summary)) return 'summary must be a single line';
    if (utf8Length(summary) > 2048) return 'summary exceeds 2048 UTF-8 bytes';
    if (p.type === 'WORK' && !present(p, 'taskId') && !present(p, 'boardRef')) return 'WORK requires a taskId or boardRef pointer';
    if (p.senderId === 'commander') {
      if (env.machineId !== 'commander' || env.agentId !== 'commander') return 'commander sends require envelope machineId and agentId "commander"';
    } else if (!nonblank(env.machineId) || !nonblank(env.agentId)) return 'worker sends require envelope machine and agent context';
    if (present(p, 'senderMachineId') && p.senderMachineId !== env.machineId) return 'senderMachineId must match the envelope machineId';
    return undefined;
  };
}

// ---------------------------------------------------------------- per-event specs

interface Spec {
  ids: readonly IdField[];
  rule: (env: Obj) => Rule;
}
const M: IdField[] = ['machineId'];
const MA: IdField[] = ['machineId', 'agentId'];
const MATA: IdField[] = ['machineId', 'agentId', 'taskId', 'attemptId'];
const T: IdField[] = ['taskId'];
const fixed = (ids: readonly IdField[], ...rules: Rule[]): Spec => ({ ids, rule: () => all(...rules) });

const SPECS: Readonly<Record<string, Spec>> = {
  MachineRegistered: fixed(M, text('name'), strings('capabilities')),
  AgentRegistered: fixed(MA, text('role'), text('runtime'), strings('capabilities'), (p) =>
    !present(p, 'leaseCapacity') || (Number.isInteger(p.leaseCapacity) && (p.leaseCapacity as number) >= 1 && (p.leaseCapacity as number) <= 16)
      ? undefined
      : 'leaseCapacity must be an integer 1..16',
  ),
  HeartbeatReceived: {
    ids: M,
    rule: (env) => all(bool('simulated'), pct('cpuPercent'), pct('ramPercent'), optBool('exhausted'), loadRule, renewalRule(env)),
  },
  MachineDisconnected: fixed(M, text('reason')),
  AgentStatusChanged: fixed(MA, text('status'), optText('reason')),
  TaskCreated: fixed(T, text('title'), strings('dependsOn'), strings('requiredCapabilities'), optPointer('boardRef')),
  TaskAssigned: fixed(MATA, text('leaseId'), ts('expiresAt')),
  TaskStarted: fixed(MATA, text('leaseId')),
  TaskProgressReported: fixed(MATA, text('summary'), pct('progressPercent'), optPointer('subagentId')),
  TaskCompleted: fixed(MATA, text('summary'), (p) => (!present(p, 'headCommit') || (typeof p.headCommit === 'string' && HEX_COMMIT.test(p.headCommit)) ? undefined : 'headCommit must be a full lowercase git object id'), verificationRule),
  TaskFailed: fixed(MATA, text('reason'), bool('retryable')),
  TaskPoisoned: fixed(T, (p) => (Number.isSafeInteger(p.attempts) && (p.attempts as number) > 0 ? undefined : 'attempts must be a positive integer'), text('lastReason')),
  TaskExpired: fixed(T, ts('deadline')),
  ResultRejected: fixed(MATA, oneOf('code', ['stale-attempt', 'stale-base', 'duplicate']), text('summary')),
  WorkerStateChanged: fixed(MA, oneOf('state', ['online', 'paused', 'draining', 'exhausted', 'offline']), optText('reason')),
  ControlIssued: fixed(M, oneOf('action', ['pause', 'drain', 'resume']), text('operatorId')),
  TaskLeaseExpired: fixed(MATA, text('leaseId'), bool('willRetry')),
  TaskRequeued: fixed(T, text('reason')),
  TaskCancelled: fixed(T, text('reason')),
  AgentMessageSent: { ids: MA, rule: messageRule },
  ApprovalRequested: fixed(T, text('approvalId'), text('category'), text('summary'), text('impact'), optBool('simulated')),
  ApprovalResolved: fixed(T, text('approvalId'), text('decision'), text('operatorId'), optBool('simulated')),
  PolicyViolationDetected: fixed(T, text('ruleId'), text('summary'), text('severity')),
  UsageReported: fixed(MA, usageRule, optTs('resetsAt'), count('inputTokens'), count('outputTokens'), pct('windowPercent')),
  MessageAcknowledged: {
    ids: [],
    rule: (env) => (p) => {
      const e = all(text('messageId'), text('recipientId'))(p);
      if (e) return e;
      // The contract says a commander ack omits machine and agent; the recorded runs carry "commander" there, so only machine recipients are checked.
      if (p.recipientId !== 'commander' && (!nonblank(env.machineId) || !nonblank(env.agentId))) return 'a machine acknowledgement requires machine and agent context';
      return undefined;
    },
  },
};

// ---------------------------------------------------------------- envelope

const refuse = (outcome: Classification, reason: string): ValidationResult => ({ outcome, reason });

/** Classifies one untrusted envelope per docs/contracts/event-v0.1.md. Pure; reads no clock. */
export function validateEnvelope(input: unknown): ValidationResult {
  if (!isObj(input)) return refuse('invalid-envelope', 'envelope must be an object');
  if (typeof input.schemaVersion !== 'number' || !Number.isInteger(input.schemaVersion)) return refuse('invalid-envelope', 'schemaVersion must be an integer');
  if (input.schemaVersion !== 1) return refuse('unsupported-version', `schemaVersion ${input.schemaVersion} needs a compatible reader`);
  for (const k of ['streamId', 'eventId', 'eventType']) if (!nonblank(input[k])) return refuse('invalid-envelope', `${k} must be a nonblank string`);
  if (typeof input.sequence !== 'number' || !Number.isSafeInteger(input.sequence) || input.sequence < 1) return refuse('invalid-envelope', 'sequence must be a positive safe integer');
  if (!timeKey(input.timestamp)) return refuse('invalid-envelope', 'timestamp must be a UTC ISO 8601 date-time with a Z suffix');
  for (const k of ['machineId', 'agentId', 'taskId', 'attemptId', 'correlationId']) {
    if (input[k] !== undefined && input[k] !== null && !nonblank(input[k])) return refuse('invalid-envelope', `${k} must be absent, null or a nonblank string`);
  }
  if (!isObj(input.payload)) return refuse('invalid-envelope', 'payload must be an object');
  const envelope = input as unknown as RelayEnvelope;
  const spec = SPECS[envelope.eventType];
  if (!spec) return { outcome: 'skip-unknown-event', envelope };
  for (const id of spec.ids) if (!nonblank(input[id])) return { ...refuse('invalid-payload', `${envelope.eventType} requires ${id}`) };
  const error = spec.rule(input)(input.payload);
  return error ? refuse('invalid-payload', `${envelope.eventType}: ${error}`) : { outcome: 'accept', envelope };
}

export const KNOWN_EVENT_TYPES: readonly string[] = Object.keys(SPECS);
