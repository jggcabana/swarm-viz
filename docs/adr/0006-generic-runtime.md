# ADR 0006: A generic runtime, with Fleet as the default

Date: 2026-12-06. Status: accepted (commander; owner accepted the SVZ-015 recommendation). Reversible until the first publication; after that, a breaking change.

## Context

SVZ-015 built a second scene from public exports only. The drawing layers (display list, glyphs, SVG `patch`, tokens) were enough. The runtime and wrappers were not:

- `VizScene.update` takes `FleetState`.
- `VizHandle.setData` takes `FleetData`, `push` takes `FleetEvent`, and `focus` takes an `EntityRef` (F2).
- The React and element wrappers hardcode the Fleet scene (F1).
- `describe(state)` gets no clock or options. The host's accessible name is throttled, and it starts from an empty state, so right after mount it reads "Fleet: no machines." That is false (F3 and the commander's browser check).
- `export *` barrels make layout, motion and glyph internals public surface (F10).

SwarmViz is meant to be a library others build upon, so these gaps go before v0.1 is published.

## Decision

- **Generic contract, Fleet as the default.** The runtime contract (`runtime/types.ts`) is parameterised by data, state, event and ref types: `VizScene<S, E, O, R>`, `VizHandle<D, E, O, R>` and `createViz(host, factory, options, deps?)`. Every type parameter defaults to the Fleet types, so existing Fleet code and specs compile unchanged.
- **The domain is the caller's.** `createViz` takes an injected `model: { normalize(data: D): S; reduce(state: S, event: E): S; empty(): S }`. Fleet passes its own normalize and reduce; the runtime itself no longer imports the Fleet model.
- **`describe(state, ctx)`.** It receives the scene context: options, `now` and `staleAfterMs`.
- **An honest name from the first frame.** The runtime sets the host name synchronously on mount and on every `setData`; the throttle applies only to `push` bursts. Before any data, the name is the scene's own "waiting for data" text. It never states a count it has not been given.
- **Generic wrappers.**
  - `@swarmviz/elements` exports `defineVizElement(tag, factory, model)`; `<svz-fleet>` is built on it.
  - `@swarmviz/react` exports `useViz(ref, factory, model, options)` and a `<SwarmViz scene model>` component; `SwarmFleet` is built on them.
- **Curated barrels.** `export *` is replaced by explicit export lists. The API report (`api/*.api.md`) is the review surface for every addition.
- **Cheap builder helpers:** `makeProject(S, origin)`, `createSvgSurface(ctx)`, and the stale/status helpers `visualState` and `ageText`, exported from core.

## Amendment (2026-12-06, SVZ-016 deep review)

- **Type parameter order: options first.** TypeScript allows defaults only on trailing parameters, and existing hosts write `VizHandle<FleetOptions>` and `createViz<FleetOptions>(…)`. So the order is `<O, D, S, E, R>` wherever a parameter list includes data: `VizHandle`, `createViz`, `useViz`, `SwarmVizProps`, `VizElement` and `defineVizElement`; types that leave some parameters out keep the same relative order (`VizElementConfig<O, D, R>`, `UseVizOptions<O, D, R>`). Without data it is `<O, S, E, R>`: `VizScene` and `VizSceneFactory`. `VizModel` and `VizDeps` are `<D, S, E>`. This replaces the order in the Decision above. Rejected: data first, which breaks every existing `VizHandle<FleetOptions>`.
- **The runtime facade defaults to Fleet.** `createViz` (`runtime/create-viz.ts`) uses `fleetModel` when no model is passed, so existing calls with no model keep working. The engine (`runtime/engine.ts`) has no runtime import from Fleet (only the erased `Millis` type). Rejected: making `model` required, which breaks every existing call; moving the default into the Fleet factory, which couples a factory to a model for no gain while core ships as one entry.
- **Contract additions:** `VizModel.staleDeadlines(state, staleAfterMs)` (optional) lets the runtime arm its stale timeout without knowing the domain. `VizScene.waiting(ctx)` (optional) gives the name before any data; without it the runtime describes the empty state.
- **Motion stays private:** `PlanMotion` and `FleetSceneDeps` are not public, and the layout types that public Fleet types refer to are exported, so no public type refers to an unexported symbol. `EventBase` and `Patch` (`model/types.ts`) were exported at the SVZ-016 merge for the same reason.
- **`useViz` signature:** `useViz(ref, factory, model, { data, options, onSelect, onHover })`. The fourth argument is the props object, not bare options as the Decision above says.

## Rejected

- **Keep the contract Fleet-only and document "build other Fleet views".** That makes "build upon" true only for redrawing fleets.
- **A separate `@swarmviz/runtime` package.** It adds another package to publish and version for no gain at v0.1; core stays framework-free either way.
- **Making the agent card, picking and motion generic now** (SVZ-015 findings F7 and reviewer additions). They are Fleet-shaped. Exposing them before a second real consumer would freeze a guess. They are recorded as post-v0.1 follow-ups.
