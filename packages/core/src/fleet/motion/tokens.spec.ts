// The parser's cases live beside it in runtime/motion-tokens.spec.ts; this keeps the re-export honest.
import { describe, expect, it } from 'vitest';
import * as direct from '../../runtime/motion-tokens.js';
import * as viaFleet from './tokens.js';

describe('fleet/motion/tokens re-export', () => {
  it('exposes the runtime parser unchanged', () => {
    expect(viaFleet.parseMotionTokens).toBe(direct.parseMotionTokens);
    expect(viaFleet.DEFAULT_MOTION_TOKENS).toBe(direct.DEFAULT_MOTION_TOKENS);
    expect(viaFleet.parseDuration).toBe(direct.parseDuration);
    expect(viaFleet.parseBezier).toBe(direct.parseBezier);
  });
});
