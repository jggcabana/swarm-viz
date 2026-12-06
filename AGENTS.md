# SwarmViz

SwarmViz is a component library of animated visualizations of machines and agents working together, modeled on the SwarmRelay fleet. It is built for people who watch agent fleets all day, so it is calm by default and beautiful on purpose.

The fleet it draws:
- A Commander hub, with worker machines joined to it by roads. All traffic routes through the hub.
- A controller agent per machine, with sub-agents nested under it.
- Messages (work, question, status) carried by the sending controller. Unacked messages wait at the receiving controller's feet; there is no inbox. WORK is never delivered to the Commander.
- Task leases, shown as chips, and heartbeats.

The v0.1 MVP is one visualization, **Fleet**, built from the **Machine** and **Agent** primitives and rendered as SVG (ADR 0005).

## Packages

- `packages/core` (`@swarmviz/core`): data model, pure reducer, display-list glyphs, SVG renderer and runtime, and the Fleet scene. No framework dependency and no 3D dependency. `tokens.css` is a byte-identical copy of `docs/design/swarmviz/tokens.css`.
- `packages/relay` (`@swarmviz/relay`): maps the SwarmRelay v0.1 event contract onto the SwarmViz model.
- `packages/elements` (`@swarmviz/elements`): Custom Elements, the framework-neutral integration (Angular, Vue, plain HTML).
- `packages/react` (`@swarmviz/react`): typed React wrappers. The shadcn registry items wrap these.
- `apps/showcase`: Vite, React and shadcn docs site with a playground and the shadcn registry build.

Decisions live in `docs/adr/`. The contracts are commander-owned; change them only through a brief that lists them in `write_paths`:
- `packages/core/src/model/types.ts` (model and events)
- `packages/core/src/display/types.ts` (display list)
- `packages/core/src/runtime/types.ts` (runtime)
- `packages/core/src/fleet/types.ts` (Fleet options)

## Rules every change follows

- **Never invent activity.** A component renders only the state and events its host gives it. Ambient motion is decorative and never encodes state. Demo data exists only in the showcase. The showcase is a splash site whose every example is a demo: it says so once, site-wide, and labels each stage "demo" or "demo · recorded run". It shows no per-machine "simulated" concept; the library keeps its SIMULATED tag for real hosts.
- **Calm by default.** Frames are capped (default 30 fps). The loop stops when nothing animates. Rendering pauses offscreen and in hidden tabs. `prefers-reduced-motion` is honored. Every state is also available as text, so color is never the only signal.
- **Pure where possible.** Layout, glyphs (display lists) and motion timelines are pure and unit-tested; only the renderer touches the DOM. No randomness. No wall clock inside the reducer, layout or timelines: time comes from event `at`, `options.now` or the injected frame time.
- **Paint is tokens.** Display lists name tokens (`state-running`), never colours. The SVG renderer writes `var(--svz-*)`.
- **Dispose everything.** Every node, listener, observer and frame request is released in `dispose()`.
- **Follow the design.** Visuals follow `docs/design/swarmviz/SPEC.md` exactly; take missing numbers from `geometry/lib.py`.

## Setup and verification

Requires Node (pinned in `.nvmrc`), npm and PowerShell 7.

- `npm ci`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `pwsh ./scripts/check-scope.ps1 -Brief docs/assignments/<ID>.md -Base main`
- `git diff --check`

## Event contract

`docs/contracts/` holds a read-only copy of the SwarmRelay v0.1 event contract and fixtures. `packages/relay/fixtures/recordings/` holds read-only copies of recorded Relay runs. Never edit either; changes start in SwarmRelay.

## Assignment boundaries

Read `NOW.md` and the assignment in `docs/assignments/` before editing. Work only within the brief's `write_paths` and never build anything under `out_of_scope`. Put unasked improvements under `proposals:` in the handoff. Stop and report if the diff passes about 1.5x `expected_diff`. Checkpoint each verified step as `wip(<ID>): <summary>` and write the handoff to `docs/handoffs/<ID>.md`. Never review or approve your own assignment. The commander owns `NOW.md`, merges and pushes.

## Git guardrails

Commit only as `85754149+jggcabana@users.noreply.github.com`. Never change `user.email`, `core.hooksPath` or `guardrail.email`. Never use `--no-verify`, force-push or rewrite pushed history. If an identity hook blocks a commit or push, stop and report it.

Gitleaks runs on every commit and push and fails closed. Never add inline scanner exceptions or edit `.gitleaksignore`, `.gitleaks.toml` or the guardrail workflows. Remove any flagged secret from the change and report it.

Use Git and the authenticated GitHub CLI for GitHub. Never read, print or request the underlying credential; `gh auth token` is forbidden. Commit messages and PRs carry no AI attribution lines.
