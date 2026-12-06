/**
 * The landing page's hero script: a deterministic, looping demo of a four-machine fleet. It follows the
 * product rules: no inbox (a message waits at the receiver's feet until acked), WORK is only ever sent
 * Commander -> worker and never delivered to the Commander, and anything not stated stays unknown.
 *
 * Pure and clock-free: every event time is a fixed offset from `HERO_BASE`, so the same loop always
 * produces the same events. The player below owns the one timer and stops it when told to.
 */
import { COMMANDER_ID } from '@swarmviz/core';
import type { FleetData, FleetEvent, MachineForm, MessageData, TaskRef } from '@swarmviz/core';
import { NOW, controller, iso } from '../data/synthetic';

export const HERO_BASE = NOW;
/** One loop. Every SPEC §12 motion appears inside it. */
export const HERO_PERIOD_MS = 60_000;

const DEN = 'den-tower';
const SHELF = 'shelf-mini';
const ATTIC = 'attic-slab';
const RACK = 'rack-box';
const ctl = (machine: string): string => `${machine}-c`;

export interface HeroStep {
  /** ms after the start of the loop; strictly increasing within a loop, all > 0. */
  offset: number;
  event: FleetEvent;
}

/** Fleet data at the start of loop `n`: all four machines online and idle, nothing in flight. */
export function heroData(n: number, narrow = false): FleetData {
  const seen = iso(HERO_BASE + n * HERO_PERIOD_MS);
  const machine = (id: string, form: MachineForm, provider: string) => ({
    id,
    form,
    status: 'online' as const,
    lastSeenAt: seen,
    agents: [controller(ctl(id), 'idle', provider, { activeSubAgents: 0 })],
  });
  return {
    asOf: seen,
    source: 'demo',
    synthetic: true,
    machines: [
      machine(DEN, 'tower', 'anthropic'),
      machine(SHELF, 'mini', 'openai'),
      machine(ATTIC, 'slab', 'google'),
      ...(narrow ? [] : [machine(RACK, 'box', 'deepseek')]),
    ],
  };
}

/**
 * The narrow-screen loop: three machines, so the ring is drawn large enough to read on a phone. rack-box's
 * heartbeats are dropped and its one job (the reassigned DEMO-103) goes to den-tower, which is idle by then.
 */
export function narrowSteps(steps: readonly HeroStep[]): HeroStep[] {
  return steps
    .filter((st) => !(st.event.type === 'heartbeat' && st.event.machineId === RACK))
    .map((st) => ({ offset: st.offset, event: JSON.parse(JSON.stringify(st.event).replaceAll(RACK, DEN)) as FleetEvent }));
}

/** The events of loop `n`, oldest first. */
export function heroSteps(n: number): HeroStep[] {
  const base = HERO_BASE + n * HERO_PERIOD_MS;
  const s = (sec: number, event: (at: string) => FleetEvent): HeroStep => ({ offset: sec * 1000, event: event(iso(base + sec * 1000)) });
  const task = (id: string, ref: string, sec: number, status: TaskRef['status'] = 'leased'): TaskRef => ({
    id,
    ref,
    status,
    leaseExpiresAt: iso(base + sec * 1000 + 10 * 60_000),
  });
  const msg = (id: string, from: string, to: string, kind: MessageData['kind'], sec: number, summary: string): MessageData => ({
    id,
    from,
    to,
    kind,
    sentAt: iso(base + sec * 1000),
    acked: false,
    summary,
  });
  const beat = (sec: number): HeroStep[] => [DEN, SHELF, ATTIC, RACK].map((m, i) => s(sec + i * 0.5, (at) => ({ type: 'heartbeat', at, machineId: m })));

  return [
    // Work is carried from the Commander to den-tower and acked at the controller's feet, then leased and started.
    s(1, (at) => ({ type: 'message', at, message: msg('w1', COMMANDER_ID, DEN, 'work', 1, 'DEMO-101') })),
    s(4.5, (at) => ({ type: 'message-ack', at, messageId: 'w1' })),
    s(5, (at) => ({ type: 'lease', at, agentId: ctl(DEN), task: task('t1', 'DEMO-101', 5) })),
    s(6, (at) => ({ type: 'agent-upsert', at, machineId: DEN, agent: { id: ctl(DEN), status: 'busy', task: task('t1', 'DEMO-101', 5, 'running') } })),
    ...beat(7),
    // A second machine, same shape.
    s(9, (at) => ({ type: 'message', at, message: msg('w2', COMMANDER_ID, SHELF, 'work', 9, 'DEMO-102') })),
    s(12.5, (at) => ({ type: 'message-ack', at, messageId: 'w2' })),
    s(13, (at) => ({ type: 'lease', at, agentId: ctl(SHELF), task: task('t2', 'DEMO-102', 13) })),
    s(14, (at) => ({ type: 'agent-upsert', at, machineId: SHELF, agent: { id: ctl(SHELF), status: 'busy', task: task('t2', 'DEMO-102', 13, 'running') } })),
    // A sub-agent appears under den-tower's controller.
    s(15, (at) => ({ type: 'agent-upsert', at, machineId: DEN, parentId: ctl(DEN), agent: { id: 'den-s1', label: 'sub 1', status: 'busy' } })),
    s(15.5, (at) => ({ type: 'agent-upsert', at, machineId: DEN, agent: { id: ctl(DEN), activeSubAgents: 1 } })),
    // A question goes up to the Commander (a question, not work); its sender waits on an answer.
    s(17, (at) => ({ type: 'message', at, message: msg('q1', SHELF, COMMANDER_ID, 'question', 17, 'which branch?') })),
    s(17.5, (at) => ({ type: 'agent-status', at, agentId: ctl(SHELF), status: 'awaiting-approval', statusLabel: 'waiting on an answer' })),
    s(20.5, (at) => ({ type: 'message-ack', at, messageId: 'q1' })),
    s(21, (at) => ({ type: 'agent-status', at, agentId: ctl(SHELF), status: 'busy' })),
    // den-tower finishes; the sub-agent goes away.
    s(22, (at) => ({ type: 'complete', at, taskId: 't1', agentId: ctl(DEN) })),
    s(22.5, (at) => ({ type: 'agent-remove', at, agentId: 'den-s1' })),
    s(23, (at) => ({ type: 'agent-upsert', at, machineId: DEN, agent: { id: ctl(DEN), activeSubAgents: 0, status: 'idle' } })),
    // A third machine takes work and spawns two sub-agents.
    s(24, (at) => ({ type: 'message', at, message: msg('w3', COMMANDER_ID, ATTIC, 'work', 24, 'DEMO-103') })),
    s(27.5, (at) => ({ type: 'message-ack', at, messageId: 'w3' })),
    s(28, (at) => ({ type: 'lease', at, agentId: ctl(ATTIC), task: task('t3', 'DEMO-103', 28) })),
    s(29, (at) => ({ type: 'agent-upsert', at, machineId: ATTIC, agent: { id: ctl(ATTIC), status: 'busy', task: task('t3', 'DEMO-103', 28, 'running') } })),
    ...beat(30),
    s(32, (at) => ({ type: 'agent-upsert', at, machineId: ATTIC, parentId: ctl(ATTIC), agent: { id: 'attic-s1', label: 'sub 1', status: 'busy' } })),
    s(33, (at) => ({ type: 'agent-upsert', at, machineId: ATTIC, parentId: ctl(ATTIC), agent: { id: 'attic-s2', label: 'sub 2', status: 'busy' } })),
    s(33.5, (at) => ({ type: 'agent-upsert', at, machineId: ATTIC, agent: { id: ctl(ATTIC), activeSubAgents: 2 } })),
    // A status report travels up and is acked.
    s(36, (at) => ({ type: 'message', at, message: msg('s1', DEN, COMMANDER_ID, 'status', 36, 'DEMO-101 done') })),
    s(39, (at) => ({ type: 'message-ack', at, messageId: 's1' })),
    // The occasional failure: attic-slab fails and asks; the task is requeued and reassigned.
    s(40, (at) => ({ type: 'fail', at, taskId: 't3', agentId: ctl(ATTIC) })),
    s(40.5, (at) => ({ type: 'agent-status', at, agentId: ctl(ATTIC), status: 'failed', statusLabel: 'task failed' })),
    s(41, (at) => ({ type: 'message', at, message: msg('q2', ATTIC, COMMANDER_ID, 'question', 41, 'retry elsewhere?') })),
    s(44, (at) => ({ type: 'message-ack', at, messageId: 'q2' })),
    s(45, (at) => ({ type: 'requeue', at, taskId: 't3', agentId: ctl(ATTIC) })),
    s(45.5, (at) => ({ type: 'agent-remove', at, agentId: 'attic-s1' })),
    s(45.7, (at) => ({ type: 'agent-remove', at, agentId: 'attic-s2' })),
    s(46, (at) => ({ type: 'agent-upsert', at, machineId: ATTIC, agent: { id: ctl(ATTIC), activeSubAgents: 0 } })),
    s(46.5, (at) => ({ type: 'agent-status', at, agentId: ctl(ATTIC), status: 'idle' })),
    s(47, (at) => ({ type: 'message', at, message: msg('w4', COMMANDER_ID, RACK, 'work', 47, 'DEMO-103') })),
    s(50.5, (at) => ({ type: 'message-ack', at, messageId: 'w4' })),
    s(51, (at) => ({ type: 'lease', at, agentId: ctl(RACK), task: task('t3', 'DEMO-103', 51) })),
    s(52, (at) => ({ type: 'agent-upsert', at, machineId: RACK, agent: { id: ctl(RACK), status: 'busy', task: task('t3', 'DEMO-103', 51, 'running') } })),
    // Everything finishes; the loop ends quiet.
    s(55, (at) => ({ type: 'complete', at, taskId: 't2', agentId: ctl(SHELF) })),
    s(55.5, (at) => ({ type: 'agent-status', at, agentId: ctl(SHELF), status: 'idle' })),
    s(57, (at) => ({ type: 'complete', at, taskId: 't3', agentId: ctl(RACK) })),
    s(57.5, (at) => ({ type: 'agent-status', at, agentId: ctl(RACK), status: 'idle' })),
    ...beat(58),
  ].sort((a, b) => a.offset - b.offset);
}

export interface HeroTarget {
  setData(data: FleetData): void;
  push(...events: FleetEvent[]): void;
}

export interface HeroPlayer {
  /** Run or pause the script. Pausing clears the timer; resuming continues from the next step. */
  setActive(active: boolean): void;
  /** The script's own clock (epoch ms): the time of the last step played. Pass as the stage's `options.now`. */
  now(): number;
  dispose(): void;
}

/**
 * Plays the loop into `target()` in real time, with one timer at a time. Each loop opens with `setData`
 * (a clean jump that also keeps the state from growing); its events then play with motion.
 */
export function createHeroPlayer(target: () => HeroTarget | null, narrow = false): HeroPlayer {
  let loop = 0;
  let steps: HeroStep[] | null = null; // null until the first run: the opening data comes first
  let index = 0;
  let clock = HERO_BASE;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = false;
  let disposed = false;

  const lastOffset = (): number => (steps && steps.length > 0 ? (steps[steps.length - 1] as HeroStep).offset : 0);
  const delay = (): number => {
    if (steps === null) return 0;
    if (index >= steps.length) return HERO_PERIOD_MS - lastOffset(); // quiet tail, then the next loop
    return (steps[index] as HeroStep).offset - (index === 0 ? 0 : (steps[index - 1] as HeroStep).offset);
  };

  const openLoop = (): void => {
    clock = HERO_BASE + loop * HERO_PERIOD_MS;
    steps = narrow ? narrowSteps(heroSteps(loop)) : heroSteps(loop);
    index = 0;
    target()?.setData(heroData(loop, narrow));
  };

  const run = (): void => {
    timer = undefined;
    if (disposed || !active) return;
    if (steps === null) openLoop();
    else if (index >= steps.length) {
      loop += 1;
      openLoop();
    } else {
      const step = steps[index] as HeroStep;
      clock = HERO_BASE + loop * HERO_PERIOD_MS + step.offset;
      index += 1;
      target()?.push(step.event);
    }
    schedule();
  };

  const schedule = (): void => {
    if (disposed || !active || timer !== undefined) return;
    timer = setTimeout(run, delay());
  };

  const stop = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  return {
    setActive(next) {
      if (disposed || next === active) return;
      active = next;
      if (active) schedule();
      else stop();
    },
    now: () => clock,
    dispose() {
      disposed = true;
      active = false;
      stop();
    },
  };
}
