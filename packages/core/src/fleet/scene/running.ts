/**
 * The scene's running set: timelines started by cues, sampled by frame time. Motion never queues, so
 * a newer timeline on the same target replaces (jumps to the end of) the running one; the static
 * layout already shows the end state because the state was reduced before the cue was planned.
 */
import type { Millis } from '../../model/types.js';
import type { DrawKey, MotionSprite, Timeline } from '../motion/types.js';

interface Entry {
  timeline: Timeline;
  /** Set on the first frame after the timeline was added. */
  startedAt: Millis | undefined;
}

export interface Sampled {
  sprites: MotionSprite[];
  hide: DrawKey[];
  fade: Record<string, number>;
}

export class RunningSet {
  private items: Entry[] = [];

  get size(): number {
    return this.items.length;
  }

  add(timelines: readonly Timeline[]): void {
    for (const timeline of timelines) {
      this.items = this.items.filter((e) => e.timeline.target !== timeline.target);
      this.items.push({ timeline, startedAt: undefined });
    }
  }

  /** A jump (setData): drop everything. */
  clear(): void {
    this.items = [];
  }

  /**
   * Sample every timeline at frame time `t`, dropping the finished ones. `start: false` is a peek
   * between frames: unstarted timelines sample at elapsed 0 and stay unstarted.
   */
  sample(t: Millis, start = true): Sampled {
    const out: Sampled = { sprites: [], hide: [], fade: {} };
    this.items = this.items.filter((e) => {
      if (start) e.startedAt ??= t;
      const elapsed = e.startedAt === undefined ? 0 : t - e.startedAt;
      if (elapsed >= e.timeline.duration) return false;
      const f = e.timeline.sample(elapsed);
      out.sprites.push(...f.sprites);
      out.hide.push(...f.hide);
      if (f.fade) Object.assign(out.fade, f.fade);
      return true;
    });
    return out;
  }
}
