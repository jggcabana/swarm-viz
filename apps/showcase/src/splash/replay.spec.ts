import { describe, expect, it } from 'vitest';
import { createRelayAdapter } from '@swarmviz/relay';
import { RECORDINGS, dropSimulated } from '../replay';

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

  it('keeps other fields, including usage values', () => {
    const [e] = dropSimulated([{ type: 'agent-upsert', at: '2026-12-06T12:00:00Z', machineId: 'm', agent: { id: 'a', runtimeLabel: 'sol6.1 (simulated)', usage: { windowPercent: 40, simulated: true } } }]);
    expect(e).toEqual({ type: 'agent-upsert', at: '2026-12-06T12:00:00Z', machineId: 'm', agent: { id: 'a', runtimeLabel: 'sol6.1', usage: { windowPercent: 40 } } });
  });
});
