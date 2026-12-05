# SwarmViz

Beautiful, calm visualizations of AI agents and machines working together, for engineers who watch agent fleets all day.

The first component is **Fleet**: an isometric stage with a Commander hub and worker machines joined to it by roads. Agents live on their machines, sub-agents cluster around them, and agents walk the roads to deliver messages. Two building blocks make it up:

- **Machine**: a box whose state (online, stale, offline, unknown, simulated) you can read without relying on colour.
- **Agent**: a small creature that shows its provider, status, task and sub-agents.

Status: **in development (v0.1, not published).** The visual language is fixed in [`docs/design/swarmviz/`](docs/design/swarmviz/README.md).

## Principles

- **Nothing moves without a real event.** The only loop is a gentle breathing motion on busy agents, and it freezes when data goes stale.
- **Unknown looks unknown.** It is never drawn as zero or idle.
- **Calm by default.** The frame rate is capped, rendering pauses offscreen, and reduced motion is honoured.
- **Framework-neutral.** The core is vanilla TypeScript rendering SVG. Custom Elements work anywhere (Angular, Vue, plain HTML), and React wrappers back the shadcn showcase.

## Packages

| Package | What it is |
|---|---|
| `@swarmviz/core` | Model, reducer, display-list glyphs, SVG renderer and runtime, Fleet scene, `tokens.css` |
| `@swarmviz/relay` | Adapter from the SwarmRelay v0.1 event contract |
| `@swarmviz/elements` | `<svz-fleet>`, `<svz-machine>`, `<svz-agent>` |
| `@swarmviz/react` | `<Fleet>`, `<Machine>`, `<Agent>` |

## API sketch (v0.1 target)

```tsx
<Fleet theme="dark" marks="logo" motion="auto" onSelect={open}>
  <Machine id="den-tower" form="tower" status="online">
    <Agent id="ctl" provider="anthropic" model="claude-opus-5-5" harness="claude-code" status="busy">
      <Agent id="sub-1" status="busy" task={{ id: 'pan-101', ref: 'PAN-101', status: 'running' }} />
    </Agent>
  </Machine>
</Fleet>
```

For streams, use `<Fleet data={fleet} ref={viz} />` and call `viz.current.push(event)`.

## Develop

Requires the Node version in `.nvmrc`, npm and PowerShell 7.

```
npm ci
npm run typecheck
npm test
npm run build
```

Decisions are in [`docs/adr/`](docs/adr) and current work in [`NOW.md`](NOW.md).

## License

MIT
