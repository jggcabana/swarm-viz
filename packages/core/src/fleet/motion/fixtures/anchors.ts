/** Fixed anchors and states for the motion specs. Two workers on one horizontal road line. */
import type { AgentState, FleetState, MachineState, MessageState } from '../../../model/types.js';
import { plusAt } from '../timelines/ack.js';
import type { MotionAnchors, ScreenPoint } from '../types.js';

const pt = (sx: number, sy: number): ScreenPoint => ({ sx, sy });

/** Legs are 281.6 px, i.e. exactly the default 640 ms leg at 440 px/s. */
const LEG = 281.6;

interface Geo {
  feet: ScreenPoint;
  machineEnd: ScreenPoint;
  hubEnd: ScreenPoint;
  slots: ScreenPoint[];
}

const GEO: Record<string, Geo> = {
  a: {
    feet: pt(0, 100),
    machineEnd: pt(20, 100),
    hubEnd: pt(20 + LEG, 100),
    slots: [pt(-4, 106.5), pt(5, 106.5)],
  },
  b: {
    feet: pt(1000, 100),
    machineEnd: pt(980, 100),
    hubEnd: pt(980 - LEG, 100),
    slots: [pt(996, 106.5), pt(1005, 106.5)],
  },
};

export function makeAnchors(agentScale = 1): MotionAnchors {
  return {
    agentScale,
    hubCentre: pt(500, 60),
    beacon: pt(500, 20),
    hubEnd: (id) => GEO[id]?.hubEnd ?? null,
    machineEnd: (id) => GEO[id]?.machineEnd ?? null,
    controllerFeet: (id) => GEO[id]?.feet ?? null,
    pendingSlot: (id, i) => GEO[id]?.slots[i] ?? null,
    pendingMore: (id) => {
      const f = GEO[id]?.feet;
      return f ? plusAt(f, agentScale) : null;
    },
    heartbeatRing: (id) => (GEO[id] ? { centre: pt(GEO[id].feet.sx, 80), rx: 24, ry: 12 } : null),
  };
}

export const NO_ANCHORS: MotionAnchors = {
  ...makeAnchors(),
  hubEnd: () => null,
  machineEnd: () => null,
  controllerFeet: () => null,
  pendingSlot: () => null,
  heartbeatRing: () => null,
  pendingMore: () => null,
};

function agentState(id: string, machineId: string, extra: Partial<AgentState> = {}): AgentState {
  return { id, label: id, status: 'idle', machineId, depth: 0, childIds: [], ...extra };
}

function machineState(id: string, agentIds: string[]): MachineState {
  return { id, label: id, role: 'worker', form: 'box', status: 'online', simulated: false, agentIds };
}

export function msg(id: string, from: string, to: string, sentAt: number, extra: Partial<MessageState> = {}): MessageState {
  return { id, from, to, kind: 'work', sentAt, acked: false, ...extra };
}

export function fleet(messages: MessageState[] = [], withTask = false): FleetState {
  const task = withTask ? { id: 't1', ref: 'PAN-1', status: 'running' as const } : undefined;
  return {
    asOf: 0,
    synthetic: false,
    machines: new Map([
      ['a', machineState('a', ['a1'])],
      ['b', machineState('b', ['b1'])],
    ]),
    agents: new Map([
      ['a1', agentState('a1', 'a', task ? { task } : {})],
      ['b1', agentState('b1', 'b')],
    ]),
    messages: new Map(messages.map((m) => [m.id, m])),
  };
}
