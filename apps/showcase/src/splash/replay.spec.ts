import { describe, expect, it } from 'vitest';
import { createRelayAdapter } from '@swarmviz/relay';
import { RECORDINGS, dropSimulated, siteSource } from '../replay';

describe('dropSimulated (the showcase replay mapping)', () => {
  it('removes every simulated mark from both recordings and changes nothing else', () => {
    for (const rec of Object.values(RECORDINGS)) {
      const adapter = createRelayAdapter();
      const raw = rec.events.flatMap((e) => adapter.ingest(e));
      expect(JSON.stringify(raw)).toMatch(/simulated/);
      const clean = dropSimulated(raw);
      expect(JSON.stringify(clean)).not.toMatch(/simulat/i);
      expect(clean.map((e) => e.type)).toEqual(raw.map((e) => e.type));
    }
  });

  it('the shown recording source drops only the simulated clause', () => {
    for (const rec of Object.values(RECORDINGS)) {
      expect(rec.metadata.label).toMatch(/simulated/);
      expect(siteSource(rec.metadata.label)).not.toMatch(/simulat/i);
      expect(siteSource(rec.metadata.label)).toMatch(/^Recorded Relay run @ [0-9a-f]{7} \(REL-\d{3} \w+\)$/);
    }
    expect(siteSource('Recorded Relay run @ abc1234 (REL-001 demo)')).toBe('Recorded Relay run @ abc1234 (REL-001 demo)');
  });

  it('keeps other fields, including usage values', () => {
    const [e] = dropSimulated([{ type: 'agent-upsert', at: '2026-12-06T12:00:00Z', machineId: 'm', agent: { id: 'a', runtimeLabel: 'sol6.1 (simulated)', usage: { windowPercent: 40, simulated: true } } }]);
    expect(e).toEqual({ type: 'agent-upsert', at: '2026-12-06T12:00:00Z', machineId: 'm', agent: { id: 'a', runtimeLabel: 'sol6.1', usage: { windowPercent: 40 } } });
    const [m] = dropSimulated([{ type: 'message', at: '2026-12-06T12:00:00Z', message: { id: 'x', from: 'w', to: 'commander', kind: 'status', sentAt: '2026-12-06T12:00:00Z', acked: false, summary: 'PAN-1 done: finished; tests pass (simulated)' } }]);
    expect(m).toMatchObject({ message: { id: 'x', summary: 'PAN-1 done: finished; tests pass' } });
  });
});
