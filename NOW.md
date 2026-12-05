# NOW
updated: 2026-12-05   by: commander
assignment: none
branch: main
state: SVZ-000 scaffold done. Paused by the owner before wave 1. Wave 1 briefs SVZ-001 to SVZ-004 are written and ready to launch.

## Next (in order)

1. **Owner (hard gate):** copy the guardrail workflows. Commander writes to `.github/workflows/gitleaks.yml` and `commit-identity.yml` are denied.
   `Copy-Item C:\src\portfolio-plans\setup\ci\gitleaks.yml, C:\src\portfolio-plans\setup\ci\commit-identity.yml C:\src\swarm-viz\.github\workflows\`
2. **Wave 1:** run SVZ-001 LAYOUT, SVZ-002 GLYPHS-WORLD and SVZ-003 GLYPHS-AGENT in parallel. Each is a Sonnet `implementer` in its own worktree. Start SVZ-004 MODEL when a slot frees.
3. **Wave 2:**
   - SVZ-005 RENDER (renderer-neutral runtime with host element and frame loop; the Fleet SVG surface with keyed diff, layers, CSS busy loop, focus, card, describe and dispose)
   - SVZ-006 MOTION (pure timelines, SPEC §12)
   - SVZ-007 RELAY (adapter)
4. **Wave 3:**
   - SVZ-008 WRAPPERS (elements and React, with declarative Machine and Agent)
   - SVZ-009 SHOWCASE (shadcn docs, playground, registry)
   - DCK-031 (swarm-deck pilot)
5. SwarmRelay proposal: additive `provider`, `model`, `harness` and `effort` fields (SPEC §15.2). Proposal only.

## Owner questions (defaults in force; see ADR 0005)

1. Agents nested deeper than one level: grandchildren render as `+N` on their sub-agent and are listed in the card.
2. Real provider logos: only through the host `renderMark` hook. The library ships placeholders.
3. More than one top-level agent on a machine: the first is the controller; the rest join its cluster.

## Decisions

- **2026-12-05 (owner): SVG-first for Fleet.** The owner chose it in the planning session and confirmed it in a side chat ("Yes, use SVG"), relayed by that session.
  - Why: the Claude Design output is a flat isometric drawing with a fixed camera, painter's-order depth, flat faces, 1 px lines, dashes, hatching and CSS-var tokens. lib.py already emits SVG paths. Agents can be focusable elements (SPEC §15.9). There is no WebGL context, it's SSR-safe and jsdom-testable, and the scale is about 60 agents.
  - three.js is kept for later visualizations that need real 3D, orbit, shaders or thousands of entities.
  - Rejected: three.js for Fleet, and shipping both renderers.
  - Recorded in ADR 0005 and the amendments to ADRs 0001 and 0003. Reversible.
- **2026-12-05 (side-chat follow-up): the runtime is renderer-neutral.**
  - `SceneContext` hands scenes a sized `host` element instead of a WebGLRenderer or a fixed `<svg>`. Each scene creates its own surface (Fleet: `<svg>` plus an HTML overlay; future WebGL: its own canvas).
  - The runtime names the host from `describe()`, and the scene sets the role (Fleet `group`, because agents are focusable).
  - three.js becomes an *optional* peer only in the change that ships the first WebGL scene. The side chat asked for it now; I deferred it because nothing imports three yet, so it would be dead configuration (plan 12 §3.6).
  - Reversible.
- **2026-12-05 (owner): the MVP is one visualization, Fleet.** It is built from the Machine and Agent building blocks, with nested sub-agents. Agent identity is split into provider, model, harness and effort; marks are governed by the theme. Reversible.
- **2026-12-05 (owner): the design handoff is fixed input.** `docs/design/swarmviz/` (SPEC, tokens, geometry) is the source of truth. SPEC §15 is resolved in ADR 0005. AGENTS.md now says: no inbox, and WORK is never delivered to the Commander. Reversible.
- **2026-12-05 (owner): operating model (ADR 0004).** Opus 5.5 is the commander; Sonnet 5.5 `implementer` subagents are the workers, each in its own worktree, at most 3 at once. Review is `reviewer`, or `reviewer-deep` for the model, runtime and relay. This replaces Codex/sol workers for this repo only. Reversible.
- **2026-12-05: a renderer-neutral display list sits between glyphs and renderers.** Paint is token names. The commander wrote `display/serialize.ts` (DisplayList to SVG markup) as a shared seam, so the two glyph briefs can snapshot-test in parallel.
  - Rejected: glyphs writing DOM directly. That couples them to SVG and needs jsdom DOM in every test.
  - Reversible.
- **2026-12-05: the public model is the nested `FleetData` (ISO times); internal state is a flat `FleetState`** (epoch ms, maps sorted by id) driven by a pure `reduce`. A machine's first top-level agent is its controller. The relay `runtime` string is kept verbatim as `runtimeLabel` and never parsed.
  - Rejected: a flat public model with `parentId` (the owner asked for nesting).
  - Rejected: parsing provider out of the runtime text (that's guessing).
  - Reversible.
- **2026-12-05: renumbered the waves.** GLYPHS is split into SVZ-002 (world) and SVZ-003 (agent) to keep each diff under about 900 lines, so MODEL is SVZ-004, RENDER SVZ-005, MOTION SVZ-006, RELAY SVZ-007, WRAPPERS SVZ-008 and SHOWCASE SVZ-009. The pilot is DCK-031, because DCK-030 already exists in swarm-deck. Reversible.
- **2026-12-05: barrels (`index.ts`) and `package.json` are commander-owned.** Workers never edit them; the commander wires exports at merge. This keeps concurrent `write_paths` disjoint. Reversible.
- **2026-12-05: scope enforcement.** The PreToolUse scope hook reads the brief from this file's `assignment:` line, so with concurrent worktrees it stays `none` and `scripts/check-scope.ps1` is the gate before every merge (plan 12 §3.1). Reversible.
- **2026-12-05: TypeScript `~6.0`** to match Deck (7.0.x is new). Packages build with plain `tsc`; there is no bundler for libraries. Reversible.
- **2026-12-05: `packages/core/tokens.css` is a byte-identical copy of `docs/design/swarmviz/tokens.css`**, exported as `@swarmviz/core/tokens.css`. SVZ-005 adds a spec that fails if they drift. Reversible.

## Verification

- SVZ-000 at the first commit:
  - PASS: `npm install`, `npm run typecheck`, `npm run build`, `npm test` (serializer 4/4).
  - Scope test and gitleaks run in the hooks and in CI.
- NOT-RUN: the hosted guardrail workflows. They are absent until the owner copies them in.
