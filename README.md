# SwarmViz

Calm, animated views of AI agent fleets, for engineers who watch agent fleets all day.

**[See the showcase](https://jggcabana.github.io/swarm-viz/)**. Every fleet on it is a demo: synthetic data or recorded runs.

[![The Fleet visualization: a Commander hub joined by roads to four worker machines, each with an agent; a work message travels toward shelf-mini](docs/images/fleet-hero.jpg)](https://jggcabana.github.io/swarm-viz/)

The first visualization is **Fleet**: an isometric stage with a Commander hub and worker machines joined to it by roads. A controller agent lives on each machine, with its sub-agents clustered around it. Agents walk the roads to carry messages, task leases show as chips, and heartbeats ring on the boxes. It is built from two primitives:

- **Machine**: a box whose state (online, stale, offline, unknown) reads without colour, from the badge, the dot and the road style.
- **Agent**: a small creature that shows its provider, status, task and sub-agents through its face, pose and badge.

Status: **v0.1, in development, not yet on npm.** The visual language is fixed in [`docs/design/swarmviz/`](docs/design/swarmviz/README.md).

## Principles

- **Nothing moves without a real event.** The only loop is a gentle breathing motion on busy agents, and it freezes when data goes stale.
- **Unknown looks unknown.** It is never drawn as zero or idle.
- **Calm by default.** The frame rate is capped, rendering pauses offscreen, and `prefers-reduced-motion` is honoured.
- **Every state is also text.** The stage is a named group, and each machine and agent is focusable with its own label.
- **Framework-neutral.** The core is vanilla TypeScript that renders SVG. Custom Elements work anywhere (Angular, Vue, plain HTML), and React wrappers sit on top.

## Packages

| Package | What it is |
|---|---|
| `@swarmviz/core` | Model, pure reducer, display-list glyphs, SVG renderer and runtime, the Fleet scene, `tokens.css` |
| `@swarmviz/relay` | Adapter from the [SwarmRelay](https://github.com/jggcabana/swarm-relay) v0.1 event stream |
| `@swarmviz/elements` | `<svz-fleet>`, `<svz-machine>`, `<svz-agent>`, and `defineVizElement` for your own scenes |
| `@swarmviz/react` | `<SwarmFleet>`, `<SwarmMachine>`, `<SwarmAgent>`, and `<SwarmViz>` / `useViz` for your own scenes |

## Usage

```tsx
import '@swarmviz/core/tokens.css';
import '@swarmviz/core/styles.css';
import { SwarmAgent, SwarmFleet, SwarmMachine } from '@swarmviz/react';

<SwarmFleet options={{ motion: 'auto' }}>
  <SwarmMachine id="den-tower" form="tower" status="online">
    <SwarmAgent id="ctl" provider="anthropic" harness="claude-code" status="busy" />
  </SwarmMachine>
</SwarmFleet>
```

For streams, pass `data` and a ref, then push events as they happen. The Fleet plays each one as motion:

```tsx
const viz = useRef<VizHandle>(null);
<SwarmFleet ref={viz} data={fleetData} />;

viz.current?.push({ type: 'lease', at: new Date().toISOString(), agentId: 'ctl', task });
```

From SwarmRelay, map envelopes through the adapter: `viz.push(...createRelayAdapter().ingest(envelope))`. To build your own scene, write a `VizScene` from the public layers and mount it with `<SwarmViz>` or `defineVizElement`. The showcase's [build page](https://jggcabana.github.io/swarm-viz/#build) has a worked example.

## Develop

Requires the Node version in `.nvmrc`, npm and PowerShell 7.

```
npm ci
npm run typecheck
npm test
npm run build
npm run dev -w @swarmviz/showcase
```

Decisions are in [`docs/adr/`](docs/adr) and current work in [`NOW.md`](NOW.md).

## License

MIT
