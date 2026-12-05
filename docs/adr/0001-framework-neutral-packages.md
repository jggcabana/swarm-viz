# ADR 0001: Framework-neutral core, Custom Elements, React wrappers

Date: 2026-12-05. Status: accepted (commander, delegated). Reversible.

## Context

SwarmViz must be as plug-and-play as possible. Its first consumer, SwarmDeck, is Angular 22. Its showcase is shadcn, which is React. Deck v2 is planned as an "agent-native" rebuild whose framework isn't chosen yet.

## Decision

Four packages:

- `@swarmviz/core`: vanilla TypeScript and three.js (peer dependency). It holds the model, reducer, runtime and scenes. It has no framework imports.
- `@swarmviz/elements`: one Custom Element per visualization (`<svz-fleet-constellation>`, `<svz-relay-flow>`, `<svz-task-lattice>`), with properties `snapshot` and `options`, a `push()` method, and `svz-select` and `svz-hover` events. This is the integration for Angular (with `CUSTOM_ELEMENTS_SCHEMA`), Vue, Svelte and plain HTML.
- `@swarmviz/react`: thin typed wrappers around core (not around the elements), with forwarded refs that expose `VizHandle`.
- `@swarmviz/relay`: the SwarmRelay contract adapter, kept out of core.

The shadcn registry items copy a small React file that imports `@swarmviz/react`, which is the usual shadcn pattern for wrapping a library.

Packages build with plain `tsc` to ESM and declarations; no bundler is needed for libraries. TypeScript stays on `~6.0` to match Deck (7.0.x is native and new; revisit later).

## Rejected

- React-only: Deck can't consume it without a React island.
- Angular-only: the showcase and most of the ecosystem can't consume it.
- A separate Angular wrapper package in v0.1: the Custom Elements cover Angular, so add a wrapper only if the pilot shows friction.
- A bundled single package: it forces three.js and React on every consumer.

## Amendment 2026-12-05 (ADR 0005)

Fleet renders as SVG, so `@swarmviz/core` has no three.js dependency in v0.1. The MVP ships one visualization, `Fleet`, with `Machine` and `Agent` as declarative building blocks: `<svz-fleet>`, `<svz-machine>`, `<svz-agent>` and React `<Fleet>`, `<Machine>`, `<Agent>`. `<svz-relay-flow>` and `<svz-task-lattice>` are out of the MVP.
