# ADR 0002: Source-neutral model; snapshot for state, events for cues

Date: 2026-12-05. Status: accepted (commander, delegated). Reversible.

## Decision

- The model is `packages/core/src/model/types.ts`: machines, agents (sub-agents carry `parentId`), tasks (`dependsOn`), messages, and a `SwarmSnapshot` with `asOf`, `source` and `synthetic`.
- `SwarmEvent` is a small closed union (registration, heartbeat, status, lease, progress, complete, fail, requeue, cancel, message, message-ack).
- Core ships a pure `reduce(snapshot, event)`. `push(event)` reduces the event into the current snapshot *and* plays it as a motion cue. `setSnapshot()` replaces state with no cues; the scene transitions to the new state.
- Hosts that already project state (Deck) may call `setSnapshot()` with their own projection and `push()` only for cues they want animated. Hosts with only an event stream call `push()`.
- `@swarmviz/relay` maps the SwarmRelay v0.1 contract onto `SwarmEvent`. It owns validation, dedupe by `(streamId, eventId)`, ordering by `sequence`, and stream resets. Core stays contract-free.
- **Never invent activity** (owner rule: live means live). Unknown stays unknown: an absent `activeSubAgents` or `progress` renders as unknown, never as 0. Ambient motion is decorative and never encodes state.
- **Time:** the reducer uses only event `at`. Staleness is computed at render time from `options.now()` (wall clock live, stream clock in replay) and `staleAfterMs`.

## Rejected

- Binding core to the relay contract: it would block other agent systems and couple releases to the contract.
- Events only, with no snapshot: hosts with their own projection (Deck) would have to synthesize events.
- Components that fetch data: hosts own transport and credentials.

## Amendment 2026-12-05 (ADR 0005)

The public model is the nested `FleetData` (ISO 8601 times); state is a normalized flat `FleetState` (epoch ms) reduced by `FleetEvent`s. `setSnapshot` became `setData`. Agent identity is `provider`, `model`, `harness` and `effort`, with the source's free-text `runtimeLabel` kept verbatim. There is no inbox: unacked messages wait at the receiving controller's feet. See ADR 0005.

## Amendment 2026-12-06 (SVZ-004 deep review)

- Patch types allow an explicit `undefined` per field (`exactOptionalPropertyTypes`), which still leaves the field unchanged.
- A lease is exclusive: leasing a task removes it from any previous holder.
- `complete`, `fail`, `cancel` and `requeue` take an optional `agentId` that fences them to the current holder; a superseded attempt's event is ignored with a diagnostic.
- `heartbeat` sets `lastSeenAt = max(lastSeenAt, at)`, matching the `asOf` rule; an out-of-order beat never makes a live machine look stale.
- `agent-status` replaces `statusLabel`; an absent label clears it.
- Rejected: leaving task events unfenced (a late failure from a superseded attempt would land on the new holder).
- Ordering: every event except `heartbeat`'s `lastSeenAt` is applied in arrival order, which hosts must keep causal (the relay adapter does, by stream sequence). A late heartbeat still sets status `online`; staleness, not status, is the guard against old beats.
- `AgentData.roleLabel` keeps the source's role text verbatim (never parsed); `UsageWindow.simulated` marks usage provenance separately from heartbeat provenance (da2b17e). Controller choice stays positional (ADR 0005).
- Motion honesty: a lease renewal or a status change on a task the agent already shows reaches the model as `agent-upsert`, never as `lease`, because the planner animates every `lease` from the hub.
