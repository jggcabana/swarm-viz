# ADR 0005: Fleet visual language, SVG-first rendering, and SPEC §15 resolutions

Date: 2026-12-05. Status: accepted (owner decisions where marked; otherwise commander, delegated). Reversible.

## Context

The Fleet MVP's visual language is finished: `docs/design/swarmviz/` (SPEC.md, tokens.css, geometry/, reference/). It is a 2D drawing on a fixed 2:1 isometric projection, with 1 px rules, dashes, hatching, mono labels and creature-like agents, specified in iso units for the world and in screen px for agents. SPEC §15 lists the contract changes it needs.

## Decisions

### Rendering (owner, 2026-12-05): SVG-first

Fleet renders as SVG. The owner chose SVG-first in the planning session and confirmed it in a side chat: "Yes, use SVG".

three.js stays on the roadmap for visualizations that need real 3D, an orbit camera, shaders, or thousands of entities (e.g. task-lattice). The runtime is renderer-neutral (ADR 0003 amendment): scenes create their own surface in the host element, so a WebGL scene needs no runtime contract change.

- **Rejected: three.js for Fleet.** It would fake a flat drawing in 3D, need workarounds for pixel-width lines, hatching and text, cost a WebGL context per view, and make output hard to test.
- **Rejected: shipping both renderers in v0.1.** It roughly doubles the scene work.

### Renderer-neutral display list

Glyph builders are pure ports of `geometry/lib.py` that return a `DisplayList` (`packages/core/src/display/types.ts`).

- Paint is a token name. The SVG renderer writes `var(--svz-<token>)`.
- Dashes and hatching are geometry or dash arrays.
- If a fleet outgrows SVG, a Canvas2D or WebGL renderer can consume the same lists. SPEC numbers stay testable in jsdom.

### Motion and interaction

- **Event motion** comes from pure timelines (SPEC §12) driven by one rAF loop that runs only while an event animation is in flight.
- **The busy loop** (§12.5) is a CSS animation on a class, removed when stale. No JS loop runs while agents are only busy.
- **Keyboard and selection:** agents and machines are focusable SVG groups with roving tabindex. The agent card is an HTML popover.

### SPEC §15 resolutions

| # | Resolution |
|---|---|
| 1 | `PaintToken` covers every colour token in tokens.css, including `ground-2`, `edge-2`, `face-top`, `face-left`, `face-right` and `state-attention`. `packages/core/tokens.css` is a byte-identical copy of `docs/design/swarmviz/tokens.css`, exported as `@swarmviz/core/tokens.css`. `MotionTokens` are read from computed CSS, with tokens.css values as fallbacks. |
| 2 | `AgentData` gains `provider`, `model`, `modelLabel`, `harness`, `effort`, `usage` and `runtimeLabel`. The library never parses `runtimeLabel`. The relay adapter accepts a host `identify(runtimeLabel)` hook and never guesses. |
| 3 | `MachineData.simulated` is per machine (from the relay heartbeat). `FleetData.synthetic` stays stage-level. |
| 4 | Message kind `other` is a hollow circle in `ink-2`. Broadcast (`to: '*'`) releases one token per road from the hub. |
| 5 | Commander-sent messages: the token glides along the road with no carrier. |
| 6 | `staleAfterMs` defaults to 90000. |
| 7 | Fleet options (`marks`, `renderMark`, `pendingCap`, `subAgentCap`) are typed in `packages/core/src/fleet/types.ts`, through a generic options seam `VizOptions & O`. |
| 8 | Resolved by the CSS busy loop. |
| 9 | Native focusable SVG groups. |
| 10 | AGENTS.md is updated: no inbox; WORK is never delivered to the Commander. |
| 11 | The showcase labels data "synthetic" or "Recorded Relay run", never "SAMPLE DATA". |

### Model shape

- **Public input** is the nested `FleetData`: machines → agents → sub-agents, with ISO 8601 times.
- **Internal state** is a normalized flat `FleetState` (epoch ms, maps sorted by id). Events are applied with a pure `reduce(state, event)`.
- **Machine form:** `MachineData.form` (`box | tower | mini | slab`) is identity, not state.
- **Controller:** a machine's first top-level agent is its controller. Any further top-level agents join the controller's cluster after its sub-agents.
- **Sub-agent counts:** `activeSubAgents` lives on the reporting agent (the controller). SPEC §7's "machine reports" means its controller's report.

### Approvals

The relay adapter maps `ApprovalRequested` and `ApprovalResolved` to the task assignee's `awaiting-approval` status and back.

## Owner questions

Work proceeds on these defaults until the owner answers.

1. **Agents nested deeper than one level:** grandchildren render as a `+N` on their sub-agent and are listed in the agent card.
2. **Real provider logos:** only through the host `renderMark` hook. The library ships the SPEC §8 placeholders.
3. **More than one top-level agent on a machine:** the first is the controller, and the rest join its cluster (shared cap and `+N`).
