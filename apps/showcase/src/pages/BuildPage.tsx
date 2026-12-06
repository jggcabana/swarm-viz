import { useMemo, useRef } from 'react';
import type { VizHandle } from '@swarmviz/core';
import { Button, Code, Page } from '../ui';
import { MachineStrip } from '../extend/StripStage';
import source from '../extend/machineStrip.ts?raw';
import { HERO, NOW, iso } from '../data/synthetic';

/** Layer map: text only. Each entry names the public exports a builder uses. */
export const LAYERS: readonly (readonly [string, string])[] = [
  ['model', 'FleetData, FleetEvent, FleetState, normalize, toFleetData, COMMANDER_ID: the nested input and the flat state.'],
  ['reducer', 'reduce(state, event): pure; isStale, controllerOf, pendingFor, subAgentOverflow, staleMachineIds read the state.'],
  ['display list', 'DisplayList, DisplayItem, PaintToken types; toSvgMarkup, toSvgDocument. Paint is a token name, never a colour.'],
  ['glyphs', 'machine, machineLabel, machineGlyph, box, hub, agentGlyph, taskChip, token, road: pure builders that return display lists.'],
  ['layout', 'layoutFleet, project, unprojectGround, FORMS, MAX_SCALE, PADDING: the ring layout and the iso projection.'],
  ['runtime', 'createViz(host, factory, options, { model }), VizScene, VizModel, SceneContext, VizHandle: the loop, sizing, honest naming, motion policy and disposal; fleetModel is the default model.'],
  ['relay adapter', '@swarmviz/relay: createRelayAdapter, validateEnvelope map SwarmRelay envelopes to FleetEvent.'],
  ['wrappers', '@swarmviz/react: SwarmViz and useViz for any scene, with SwarmFleet, SwarmMachine, SwarmAgent for Fleet; @swarmviz/elements: defineVizElement for any scene, with <svz-fleet> for Fleet.'],
  ['tokens', '@swarmviz/core/tokens.css and @swarmviz/core/styles.css: the --svz-* custom properties a scene paints with.'],
  ['renderMark', 'FleetOptions.renderMark(provider, set): the host hook for real provider marks; returns a DisplayList or null.'],
];

export function BuildPage() {
  const handle = useRef<VizHandle | null>(null);
  const options = useMemo(() => ({ now: () => NOW, motion: 'auto' as const }), []);
  const flip = useRef(0);
  const push = () => {
    flip.current += 1;
    handle.current?.push({
      type: 'machine-upsert',
      at: iso(NOW + flip.current * 1000),
      machine: { id: 'shelf-mini', status: flip.current % 2 === 1 ? 'offline' : 'online' },
    });
  };
  return (
    <Page title="Build your own" lead="A second scene, 'Machine strip', written against the public exports only. It draws the same demo fleet as the playground, one row, with no motion.">
      <MachineStrip ref={handle} label="demo" data={HERO} options={options} caption="Demo data. The button pushes one machine-upsert at shelf-mini: the strip re-renders its state label." />
      <Button onClick={push}>Push machine-upsert: toggle shelf-mini online / offline</Button>
      <h2 className="text-lg font-medium">Layer map</h2>
      <p className="max-w-[70ch] text-sm text-[var(--svz-ink-2)]">The public layers a scene is built from. The Machine strip above uses only these.</p>
      <table className="mono w-full text-[12px] text-[var(--svz-ink-2)]">
        <tbody>
          {LAYERS.map(([a, b]) => (
            <tr key={a}>
              <th className="pr-4 text-left align-top text-[var(--svz-ink)]">{a}</th>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details>
        <summary className="mono cursor-pointer text-[12px] text-[var(--svz-ink)] underline underline-offset-4">
          Show the Machine strip source ({source.split('\n').length} lines)
        </summary>
        <div className="mt-2">
          <Code>{source}</Code>
        </div>
      </details>
    </Page>
  );
}
