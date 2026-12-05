import validJson from '../../../../docs/contracts/fixtures/valid.json';
import invalidJson from '../../../../docs/contracts/fixtures/invalid.json';
import fleetJson from '../../../../docs/contracts/fixtures/fleet.json';
import { describe, expect, it } from 'vitest';
import { validateEnvelope } from './validate.js';

const fixtures: Record<string, unknown> = { valid: validJson, invalid: invalidJson, fleet: fleetJson };
const fixture = (name: string): unknown => fixtures[name];

interface EventCase {
  name: string;
  expected: string;
  event: unknown;
}
interface FleetCase {
  name: string;
  kind: string;
  expected: string;
  value: unknown;
}

describe('validateEnvelope against the contract fixtures', () => {
  for (const file of ['valid', 'invalid']) {
    const cases = fixture(file) as EventCase[];
    it(`classifies every ${file}.json case as expected (${cases.length})`, () => {
      const wrong = cases.filter((c) => validateEnvelope(c.event).outcome !== c.expected).map((c) => `${c.name}: got ${validateEnvelope(c.event).outcome} (${validateEnvelope(c.event).reason ?? ''}), want ${c.expected}`);
      expect(wrong).toEqual([]);
    });
  }

  it('classifies every fleet.json event case as expected', () => {
    const cases = (fixture('fleet') as FleetCase[]).filter((c) => c.kind === 'event');
    expect(cases.length).toBe(70);
    const wrong = cases.filter((c) => validateEnvelope(c.value).outcome !== c.expected).map((c) => `${c.name}: got ${validateEnvelope(c.value).outcome} (${validateEnvelope(c.value).reason ?? ''}), want ${c.expected}`);
    expect(wrong).toEqual([]);
  });

  it('leaves the HTTP-shape fleet cases (capacity, message, pointer, ...) to the transport', () => {
    const kinds = new Set((fixture('fleet') as FleetCase[]).map((c) => c.kind));
    expect([...kinds].filter((k) => k !== 'event').sort()).toEqual(['capacity', 'message', 'message-body', 'pointer', 'principal-identities', 'registration-capacity']);
  });
});

describe('validateEnvelope edges', () => {
  const base = { schemaVersion: 1, streamId: 's', eventId: 'e1', sequence: 1, eventType: 'MachineRegistered', timestamp: '2026-11-28T09:00:00.1234567Z', machineId: 'm', payload: { name: 'm', capabilities: [] } };

  it('accepts fractional seconds and rejects non-objects', () => {
    expect(validateEnvelope(base).outcome).toBe('accept');
    expect(validateEnvelope(null).outcome).toBe('invalid-envelope');
    expect(validateEnvelope('x').outcome).toBe('invalid-envelope');
  });

  it('rejects offsets, leap-day mistakes and out-of-range clocks', () => {
    for (const timestamp of ['2026-11-28T09:00:00+00:00', '2026-02-29T00:00:00Z', '2026-11-28T24:00:00Z']) {
      expect(validateEnvelope({ ...base, timestamp }).outcome).toBe('invalid-envelope');
    }
    expect(validateEnvelope({ ...base, timestamp: '2028-02-29T00:00:00Z' }).outcome).toBe('accept');
  });

  it('returns the envelope for accept and skip-unknown-event only', () => {
    expect(validateEnvelope(base).envelope).toBeDefined();
    expect(validateEnvelope({ ...base, eventType: 'Future' }).outcome).toBe('skip-unknown-event');
    expect(validateEnvelope({ ...base, sequence: 0 }).envelope).toBeUndefined();
  });
});
