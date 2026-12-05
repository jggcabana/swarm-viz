# SwarmViz visual spec: Fleet (MVP)

Status: design handoff, 2026-12-05. Owner-reviewed on the design canvas.
Canvas (humans only): https://claude.ai/code/artifact/b39c22df-9d87-44a9-a120-5c2457d4aebe

This file, `tokens.css` and `geometry/` are the source of truth for how SwarmViz looks and moves. The canvas and `reference/` are pictures of it. Where this spec and a repo contract (`packages/core/src/model/types.ts`, `packages/core/src/runtime/types.ts`, `docs/adr/`) disagree, the contract wins and the gap is listed in §15 for the commander.

## 1. Principles

- **Ambient instrument, not a dashboard.** Calm, neutral structure; color is spent only on state and on message kind.
- **Nothing moves without an event** (`push`) or a snapshot change. The busy breathe loop is the only loop. Ambient drift is optional, decorative and never encodes state.
- **Never color alone.** Every state is color + glyph + shape, texture or pose. State marks hold 3:1 and text holds 4.5:1 against `--svz-ground` in both themes (ratios are in `tokens.css`).
- **Unknown looks unknown.** Dashed, hollow, “?”. Never drawn as zero, idle or an empty bar.
- **Thin rules, near-square corners.** 1px structure lines, 2px radius on cards, chips and tags. Monospace for data and labels.
- **No inbox.** Pending messages wait at the receiving controller's feet (§9).
- **WORK is never delivered to the Commander.** Finished work goes to a release / release-manifest structure, which is out of scope for the MVP.

## 2. Stage and camera

Fixed orthographic isometric camera, no orbit. The drawings use a 2:1 dimetric projection, with world `x, y` on the ground and `z` up, in iso units (u):

```
screenX = originX + (x - y) * S
screenY = originY + (x + y) * S / 2 - z * S
```

`S` is the stage scale in px per unit (1x = 44 px, token `--svz-unit`). Sample layouts use S = 48 (1440 wide), 24 (390 phone), 30 (12 machines).

**three.js mapping.** Use an `OrthographicCamera` at azimuth 45° and elevation 30°. That reproduces the 2:1 ground diamond. To match the drawings' heights, multiply every `z` in this spec by **0.8165** (√(2/3)) when building meshes. Keep every line 1 CSS px wide regardless of zoom.

**Ground.** A plain `--svz-ground` plane with a dot grid: one dot of 1.6 px diameter at every 2 u on x and y, in `--svz-edge-2` at 70% opacity. Nothing else on the ground except roads, shadows and labels.

## 3. Layout (pure, in `layout.ts`)

- The Commander hub sits at the origin.
- Worker machines sit on a ring around it. Sort by machine id so the layout is stable, with no randomness. Machine i of N sits at angle `-30° + i * 360°/N` and radius `R = clamp(2.2 + 0.65 * N, 6.5, 10)` u.
- Fit `S` so the laid-out bounds plus 48 px padding fit the viewport, capped at 48.
- The hand-tuned sample positions (u) are shown in the artboards and are a fine fixture:
  - desktop: den-tower (6.5, -2.5) tower; shelf-mini (-2.5, 6.5) mini; attic-laptop (-6.5, -4.5) slab
  - phone: den (6, 1.5); shelf (1.5, 6); attic (-6.6, -4.2)
- Draw in painter's order by `x + y` (far first): roads, then each machine followed by its agents and pending tokens, then travellers (walking agents, chips), then all labels last so they are never covered.
- **Density.** At 12 machines and about 60 agents, use machine scale 0.82 and agent scale 0.8. Sub-agents collapse past 3 (§7). Online machines drop their state line; others keep it.

## 4. Commander hub

All lines `--svz-ink-2` 1px unless noted; faces use the face tokens. Units are u; `k` is the hub scale (1 on the stage, 0.55 in storyboards).

| Part | Geometry |
|---|---|
| Plinth tier 1 | box, half-size 1.10, z 0 → 0.32 |
| Plinth tier 2 | box, half-size 0.78, z 0.32 → 0.56 |
| Lattice mast | 4 legs from half-size 0.30 at z 0.56 up to 0.07 at z 2.76; 5 sections, each with a square ring and X-bracing on all four faces; back faces (the two away from the camera) at 38% opacity; legs 1.4px |
| Mast tip | pole z 2.76 → 3.06 |
| Beacon | `--svz-ink` dot r = max(2.2 px, 0.075 u) at the tip, ring at 2.1x r in `--svz-ink-2`; static, never blinks |
| Big dish | on the plinth at (-0.42, +0.30), centre z 0.90, radius 0.5 u, facing up-left (sky); rim `--svz-face-top`, dish interior `--svz-face-right`, feed strut and focus dot |
| Small dish | on the mast at 62% height, radius 0.24 u, facing right |

Label under the plinth's front corner: `commander` and `hub · N roads`.

## 5. Machine

**Forms** (identity only; state never changes the silhouette), as half-width × half-depth × height in u:

| form | w | d | h | notes |
|---|---|---|---|---|
| box | 0.72 | 0.72 | 0.95 | default |
| tower | 0.60 | 0.60 | 1.75 | 3 vent lines on the right face at 0.3h + 0.12 u steps |
| mini | 0.62 | 0.62 | 0.55 | |
| slab | 0.86 | 0.66 | 0.30 | laptops |

**Faces.** The top uses `--svz-face-top`, left (y+) `--svz-face-left` and right (x+) `--svz-face-right`; all edges are 1px `--svz-edge-2`. A lid rule runs at `h - min(0.14, 0.25h)` on both visible side faces, `--svz-edge-2` at 55%.

**State LED.** A 2.3 px circle on the left face at (x + w − 0.24, y + d, 0.62h).

**States** (`status` + staleness at render time: `now - lastSeenAt > staleAfterMs` is stale):

| state | faces | LED | label glyph + colour | road |
|---|---|---|---|---|
| online | solid | filled, `--svz-state-success` | filled dot | dashed |
| stale | top face hatched (`--svz-state-warning` lines at 55%, 5 px pitch, −27°) | hollow ring, warning | clock | dotted (quiet) |
| offline | filled with `--svz-ground`, edges `--svz-ink-2` at 55% | none | power symbol, `--svz-state-error` | dotted |
| unknown | no fill, dashed 3/3 `--svz-state-unknown`, no lid | none | dashed ring + “?” | dotted |
| simulated | side faces dotted (0.7 px `--svz-ink-2` dots, 4 px grid) plus a `SIMULATED` tag (mono 7.5 px, 0.12em, dashed border) at the left-front base | orthogonal: combines with any state | | |

**Label.** Name in mono 11/500 `--svz-ink`, centred 19 px below the front-bottom corner. The state line sits 14 px lower: mono 10 with its glyph, in the state colour. Stale shows its age (`stale · 6m`).

## 6. Road

One straight dashed line on the ground from the hub to each machine; all traffic routes through the hub.

- `--svz-ink-2` at 50% opacity, 1.2 px, dash 6/5.
- Quiet roads (machine stale, offline or unknown): dash 1.2/5.5 with round caps, 42% opacity.
- Endpoints start and end 0.05 u **inside** each footprint (hub plinth, machine box), and the box draws over the joint. This removes the gap that band-shaped roads showed on headings toward the camera.
- A walking agent leaves a dotted trail (`--svz-ink-2`, 1.4 px, round dots every 6 px) from where it left the road behind it, so trails never read as roads.

## 7. Agent

A creature with feet at the anchor point. Numbers are px at agent scale k = 1 (controller); sub-agents are ×0.62. Controllers stand on the machine's top face at (x + 0.16, y + 0.16, h).

**Anatomy**

| part | spec |
|---|---|
| shadow | ellipse rx 8.5, ry 2.8, `--svz-ink` at 12% |
| body | rect x −8..8, y −18..−4 (sitting: +2 px), rx 4.5, fill `--svz-ground-2`, stroke 1.35 px in the **state colour** |
| legs | standing: two 4 px verticals at x ±3.4; sitting: two short horizontals at y −1.2; mid-step: splayed (stalled, stale) |
| eyes | centred at x ±3.8 (+0.9 toward facing), y −11.9; see the expression table |
| mark slot (left ear) | 11×11 tile centred (−6.6, −21.6), r 1.5, fill `--svz-ground-2`, 1px `--svz-ink-2` (§8) |
| state badge (right ear) | circle r 5.6 at (7.2, −21.2), fill `--svz-ground-2`, 1.15 px state stroke, glyph inside |
| carry point | (12.5 × facing, −11), token 7.5 px |
| selection | ellipse rx 13, ry 4.6, 1.2 px `--svz-ink` |

Sub-agents drop the mark slot. Idle and busy sub-agents also drop the badge; their outline carries the state.

**States** (`AgentStatus`)

| status | colour token | badge glyph | eyes | pose / body |
|---|---|---|---|---|
| idle | `--svz-ink-2` | hollow ring | open pills (1.8 × 3.4) | sits |
| busy | `--svz-state-running` | filled dot | open pills | stands; breathe loop (§12) |
| awaiting-approval | `--svz-state-attention` | flag | raised arched brows, eyes lifted 0.8 | stands |
| blocked | `--svz-state-attention` | bar (⊖) | angry brows slanting down to the centre, narrowed eyes (2.2 tall) | stands |
| stalled | `--svz-state-attention` | hourglass | wide round stare (r 1.45) | frozen mid-step, dashed ground ring (rx 12, dash 3/2.5) |
| failed | `--svz-state-error` | **solid** red badge with a ground-coloured cross | X X | tilts 9°, red-tinted body (16% error), 1.6 px outline, crack line |
| exhausted | `--svz-state-warning` | empty battery | closed, drooping arcs | sits |
| paused | `--svz-ink-2` | pause bars | half-lidded (1.6 tall) | stands |
| offline | `--svz-ink-2` | power | flat lines | sits, body filled `--svz-ground` |
| unknown | `--svz-state-unknown` | “?” | none | dashed hollow body (2.6/2) |

Colour families: amber (warning) = degraded, orange (attention) = needs a human, red (error) = failed.

**Stale pose** (machine stale): every agent on it freezes. The body tilts −7°, gets a hatched fill (`--svz-ink-2` at 0.9 px, 3 px pitch, 45°) and a dashed 4/2 outline, the eyes go flat, the legs stay mid-step, and a clock tag (r 4.6) sits at (−12.5, −5). The last-known badge stays visible. Stale is about the data; stalled is a live agent making no progress.

**Sub-agent cluster.** Sub-agents stand at offsets (−19, −4), (19, −4) and (−35, −10) × k from the controller's feet, at most 3 (`--svz-subagent-cap`). If the machine reports more (`activeSubAgents` > listed), draw a `+N` badge at (34, −13). If `activeSubAgents` is absent, draw a dashed `+?` badge. Never draw `+0` for unknown.

## 8. Mark slot

An 11×11 slot (ASCII grows to fit, up to about 17 px). Ink on `--svz-ground-2`, 1px `--svz-ink-2` rule. It never takes a state colour.

| provider | logo (placeholder) | ascii | monogram |
|---|---|---|---|
| Anthropic (Claude) | ring + centre dot | `ant` | A |
| OpenAI | three bars | `oai` | O |
| DeepSeek | half-disc | `dsk` | D |
| Qwen | 2×2 dots | `qwn` | Q |
| Google | triangle | `ggl` | G |
| unknown / other | dashed tile + “?” | “?” | “?” |

The logo set is placeholder shapes only. Real provider logos are supplied by the host at build time through a render hook, using artwork and usage rules from each provider's brand guidelines. The library itself ships no brand artwork.

## 9. Messages and pending

| kind | token | colour |
|---|---|---|
| work | square, 7 px, r 1 | `--svz-msg-work` |
| question | diamond (0.66 × size) | `--svz-msg-question` |
| status | circle (0.55 × size) | `--svz-msg-status` |

All tokens have a 1.2 px `--svz-ground` outline so stacked ones separate.

- **In transit**, the sending machine's controller carries the token at its carry point (§12.1).
- **Pending** (unacked, `to` = a machine): tokens wait at the receiving controller's feet in slots (−4, 6.5) and (5, 6.5) × k, oldest first. Past `--svz-pending-cap` (2), the rest collapse into `+N` at (11k + 10, 6.5k).
- **Acked**: the token resolves where it sits (§12.2).

## 10. Task chip

Shows `task.ref` (e.g. `PAN-101`) in mono 9.5/500 ink on `--svz-ground-2`. Height 15 px (`--svz-chip-h`), width 22 + 5.75 per character, r 2, glyph at the left. It rides 44.5 px above its controller's feet with a dotted 1px leader.

| task status | chip |
|---|---|
| leased, running | `--svz-state-running` outline, filled dot glyph |
| completed | success outline, 18% success fill, check glyph |
| failed | error outline, 12% error fill, cross glyph, crack line at 68% width, tilts −4° |
| cancelled | fades out (`--svz-dur-fade`) |
| queued | not drawn on the Fleet stage |

## 11. Agent card (hover and selected)

300 px wide, card padding 14/16/16, `--svz-ground-2`, 1px `--svz-edge-2`, r 2.

- Header: mark at 2x, `machine / role` (mono 12/500), sub-line (`3 sub-agents · 1 stalled`), and a state pill (badge + word in the state colour).
- Key/value grid (mono 11, 76 px key column): provider, model, harness, effort, task (`ref · lease Xm left`), usage window. Under it, a neutral 4 px usage bar in `--svz-ink-2` on `--svz-edge` with the percentage.
- Unknown values render as a dashed 16 px “?” box plus the word "unknown". Unknown usage is a dashed outline bar, never an empty bar.
- **Phone**: the card becomes a bottom sheet with a 36×3 handle and 44 px actions.
- **Density hover**: a compact 220 px card (name, state, task, one runtime line). Click opens the full card.

## 12. Motion

Durations and easings are tokens (`tokens.css`). Motion never queues: a newer event on the same entity jumps the running animation to its end state.

### 12.1 Message (`message`), about 2960 ms at default leg length

The sender's controller walks; the token shape is the kind.

| t (ms) | segment | easing |
|---|---|---|
| 0 → 200 | hop off the box to the road end | ease-settle |
| 200 → 840 | leg to the hub edge | ease-travel |
| 840 → 960 | cross the hub (pause) | linear |
| 960 → 1600 | leg to the target road end | ease-travel |
| 1600 → 1780 | drop: token falls 9 px into the target controller's first free pending slot; the walker turns around | ease-settle |
| 1780 → 2960 | return legs ×0.67, pause 120, hop back on | ease-travel / ease-settle |

Leg duration = clamp(length_px / 440 px/s, 400, 900) ms. The home controller is hidden while its walking copy is out. Messages to the Commander end at the hub. WORK should never be addressed to it (§1); if data says so anyway, render it truthfully.

### 12.2 Acknowledgement (`message-ack`), 1120 ms

| t (ms) | step | easing |
|---|---|---|
| 0 → 160 | check badge scales 0.6 → 1 beside the token | ease-settle |
| 160 → 560 | hold | |
| 560 → 880 | token and check fade to 0 | ease-fade |
| 880 → 1120 | the next pending token slides into slot 0 (−9 px x); `+N` counts down | ease-settle |

### 12.3 Heartbeat (`heartbeat`), 600 ms

One ring on the box top, played once per event and never queued (a new beat restarts it). The ring is an ellipse of radius 0.55 u in `--svz-state-success`, 1.2 px. It scales 0.45 → 1 while its opacity goes 0.6 → 0, with ease-settle.

### 12.4 Task lease (`lease`, `complete`, `fail`)

| t (ms) | step | easing |
|---|---|---|
| 0 → 160 | chip fades in 24 px above the beacon | |
| 160 → 860 | travels to 50 px above the controller | ease-travel |
| 860 → 1100 | settles to 44.5 px | ease-settle |
| complete: +160 | done state crossfades in | |
| complete: +240 | drops 3.5 px | ease-settle |
| fail: +160 | crack draws, error state | |
| fail: +240 | tilts −4° and drops | ease-settle |

### 12.5 Busy loop

Busy, non-stale agents only. Body and eyes translate 0 → −1.4 → 0 px over `--svz-dur-busy` (2400 ms) with ease-breathe, looping.

### 12.6 Reduced and off

- `reduced` (or `auto` with `prefers-reduced-motion`): nothing travels and nothing loops. Every event is one `--svz-dur-xfade` (160 ms) crossfade to its end state:
  - message: the token fades in at the target's feet
  - ack: the token fades out
  - heartbeat: no ring
  - lease: the chip fades in above the agent
  - complete / fail: a state swap
- `off`: render once per change with no crossfade.

The docs artboard's live preview implements all of this with CSS keyframes derived from the geometry (`geometry/boards_docs.py`) and is a working reference for timing.

## 13. Tokens

`tokens.css` defines every `--svz-*` value for both themes plus durations, easings and sizes. The runtime's `ThemeTokens` currently reads ground, ink, ink-2, edge, state-running/success/warning/error/unknown and msg-work/question/status. The design also needs `ground-2`, `edge-2`, `face-top`, `face-left`, `face-right` and `state-attention` (§15).

## 14. Accessibility (aligned with ADR 0003)

- The canvas is `role="img"` with `describe(snapshot)` as its name, updated at most once a second. There is no live region. *(The docs artboard's "announced politely" line is superseded.)*
- Every state is legible without colour (tables in §5 and §7).
- `prefers-reduced-motion` is honoured through `motion: 'auto'`.
- Selection comes through `pick()` / `focus()`. Keyboard traversal of agents is a proposal (§15).

## 15. Gaps for the commander (contract changes this design implies)

1. **ThemeTokens**: add `ground2`, `edge2`, `faceTop`, `faceLeft`, `faceRight` and `attention` (orange, for awaiting-approval / blocked / stalled).
2. **SwarmAgent** has only a free-form `runtime`. The mark slot and card need provider, model, harness, effort and a usage window. Until fields exist, show `runtime` and render the rest as unknown.
3. **Per-machine simulated flag**: the model has only `snapshot.synthetic`. Until a flag exists, show one stage-level `SYNTHETIC` tag instead of per-machine tags.
4. **MessageKind `other`** and **broadcast `to: '*'`** have no visual yet. Proposal: `other` = a hollow circle in `--svz-ink-2`; broadcast = a token per road, released together from the hub.
5. **Messages sent by the Commander** have no carrier. Proposal: the token glides along the road alone.
6. **`staleAfterMs`**: the runtime default is 90000. The docs artboard says 30000; use 90000.
7. **Fleet-specific options** (mark set, mark render hook, pending cap, sub-agent cap) are not in `VizOptions`. Add a scene-options seam, or keep them as constants for v0.1.
8. **The busy loop keeps the render loop alive** whenever any agent is busy (30 fps cap). It moves 1.4 px over 2.4 s, so a lower per-scene fps (about 12) would do.
9. **Keyboard navigation**: the docs artboard says agents are focusable buttons. On a canvas this needs a roving `focus(ref)` driven by the host, or an offscreen list. Decide in the runtime.
10. **AGENTS.md** still mentions "fleet inbox messages". The design has no inbox (owner decision, 2026-12-05).
11. **Demo labelling**: artboards say "SAMPLE DATA". The showcase must say "synthetic" or "Recorded Relay run" per AGENTS.md.

## 16. Out of scope for the MVP

- The inbox.
- The release / release-manifest structure that WORK is carried to.
- Drawing real provider logos.
- The other visualizations (relay flow, task lattice).
