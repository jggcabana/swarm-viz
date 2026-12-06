import { describe, expect, it } from 'vitest';
import { makeProject, project } from '../iso.js';
import { statusWord } from './describe.js';
import { ageText, visualState } from './status.js';
import { normalize } from '../../model/normalize.js';

describe('ageText', () => {
  it('formats seconds, minutes and hours; negative reads 0s', () => {
    expect(ageText(-5)).toBe('0s');
    expect(ageText(59_999)).toBe('59s');
    expect(ageText(60_000)).toBe('1m');
    expect(ageText(6 * 60_000 + 59_000)).toBe('6m');
    expect(ageText(3_600_000)).toBe('1h');
  });
});

describe('visualState', () => {
  const m = normalize({ machines: [{ id: 'a', status: 'online' }, { id: 'b' }] }).machines;
  it('stale wins over the reported status, otherwise the status', () => {
    expect(visualState(m.get('a')!, false)).toBe('online');
    expect(visualState(m.get('a')!, true)).toBe('stale');
    expect(visualState(m.get('b')!, false)).toBe('unknown');
  });
});

describe('statusWord', () => {
  it('turns hyphens into spaces', () => {
    expect(statusWord('awaiting-approval')).toBe('awaiting approval');
  });
});

describe('makeProject', () => {
  it('is project bound to a scale and origin, with z defaulting to 0', () => {
    const P = makeProject(48, { x: 100, y: 50 });
    expect(P(6.66, -2.34, 1.75)).toEqual(project(6.66, -2.34, 1.75, 48, { x: 100, y: 50 }));
    expect(P(1, 2)).toEqual(project(1, 2, 0, 48, { x: 100, y: 50 }));
  });
});
