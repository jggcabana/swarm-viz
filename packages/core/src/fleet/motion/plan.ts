/** The pure motion planner (SPEC §12). Never throws; plans [] when there is nothing honest to draw. */
import type { FleetEvent } from '../../model/types.js';
import type { PlanMotion, Timeline } from './types.js';
import { planAck } from './timelines/ack.js';
import { planHeartbeat } from './timelines/heartbeat.js';
import { planMessageFull } from './timelines/message.js';
import { planReduced } from './timelines/reduced.js';
import { planTask } from './timelines/task.js';

export const planMotion: PlanMotion = (event, before, after, anchors, tokens, motion) => {
  if (motion === 'off') return [];
  try {
    if (motion === 'reduced') return planReduced(event, before, after, anchors, tokens);
    return planFull(event, before, after, anchors, tokens);
  } catch {
    return [];
  }
};

function planFull(
  event: FleetEvent,
  before: Parameters<PlanMotion>[1],
  after: Parameters<PlanMotion>[2],
  anchors: Parameters<PlanMotion>[3],
  tokens: Parameters<PlanMotion>[4],
): readonly Timeline[] {
  switch (event.type) {
    case 'message': {
      const sentAt = after.messages.get(event.message.id)?.sentAt ?? Date.parse(event.message.sentAt);
      return planMessageFull(event.message, sentAt, after, anchors, tokens);
    }
    case 'message-ack':
      return planAck(event.messageId, before, anchors, tokens);
    case 'heartbeat':
      return planHeartbeat(event.machineId, after, anchors, tokens);
    case 'lease':
    case 'complete':
    case 'fail':
    case 'cancel':
    case 'requeue':
      return planTask(event, before, after, anchors, tokens);
    default:
      return [];
  }
}
