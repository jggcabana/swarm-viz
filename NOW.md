# NOW
updated: 2026-12-06   by: commander
assignment: none
branch: main
state: Waves 1-3 of the SwarmViz library merged (SVZ-001 to SVZ-011; main pushed). DCK-031 pilot brief ready in swarm-deck (local commit 3dc1b6f, runs under Deck's sol-worker model). SVZ-012 PHONE-FIT, SVZ-013 LABEL-CLEAR and SVZ-014 HUB-LABEL-SIDE merged. Phone layout cleared for 1 to 4 machines; 5 and 6 machines on phones are asserted known limits. SVZ-015 EXTEND merged. SVZ-016 GENERIC-RUNTIME and SVZ-017 SPLASH merged. Next: owner publication gate.

## Next (in order)

0. **Showcase live on GitHub Pages** at https://jggcabana.github.io/swarm-viz/ (the repo became public 2026-12-06, owner approved). npm is deferred by the owner. Critique fixes shipped; SVZ-019, SVZ-020 and SVZ-021 merged. SVZ-018 and SVZ-022 merged too; the owner's follow-up list is done except npm (deferred). DCK-031 is merged into swarm-deck local main (68e9ff1, vendored swarm-viz 4384615) and waits for the owner's Deck test pass before its push. Proposed next: a `hubDrawn` anchor flag (SVZ-018 P3); refresh Deck's vendored tarballs after these merges; lazy-load Deck's stage (590 kB bundle).

1. **Wave 1:** run SVZ-001 LAYOUT, SVZ-002 GLYPHS-WORLD and SVZ-003 GLYPHS-AGENT in parallel. Each is a Sonnet `implementer` in its own worktree. Start SVZ-004 MODEL when a slot frees.
2. **Wave 2:**
   - SVZ-005 RENDER (renderer-neutral runtime with host element and frame loop; the Fleet SVG surface with keyed diff, layers, CSS busy loop, focus, card, describe and dispose)
   - SVZ-006 MOTION (pure timelines, SPEC §12)
   - SVZ-007 RELAY (adapter)
3. **Wave 3:**
   - SVZ-008 WRAPPERS (elements and React, with declarative Machine and Agent)
   - SVZ-009 SHOWCASE (shadcn docs, playground, registry)
   - DCK-031 (swarm-deck pilot)
4. SwarmRelay proposal: additive `provider`, `model`, `harness` and `effort` fields (SPEC §15.2). Proposal only.

## Upstream notes for SwarmRelay (not ours to change)

- Commander `MessageAcknowledged` envelopes in the recordings carry `commander` machine/agent ids; the contract text says commander acks omit them. SwarmViz accepts both.
- The event fixtures cap message summaries at 2048 bytes, while contract line 94 says byte limits apply to HTTP input only. Reconcile the text.

## Owner questions (defaults in force; see ADR 0005)

1. Agents nested deeper than one level: grandchildren render as `+N` on their sub-agent and are listed in the card.
2. Real provider logos: only through the host `renderMark` hook. The library ships placeholders.
3. More than one top-level agent on a machine: the first is the controller; the rest join its cluster.

## Decisions

- **2026-12-06: SVZ-018 HUB-OPTIONAL merged** (reviewer ACCEPT; 930a1bd).
  - **Contract:** `FleetOptions.hub: 'show' | 'hide'`, plus `LayoutView.hub` (additive and public; the API report gains 2 lines). `<svz-fleet>` reads a `hub` attribute.
  - **Under 'hide':** there is no hub, label or roads, and one worker sits centred. Messages and leases play the reduced crossfade, so nothing flies from an undrawn hub. This was a commander-approved scope addition after the first pass.
  - The #agent and #machine gallery cells use 'hide'.
  - **Known P3:** the fallback is keyed on "machine has no road". A machine with role commander and a non-'commander' id would also crossfade in 'show'. A `hubDrawn` anchor flag is the proposed follow-up.
  - Also fixed: `runtime/types.ts` had two Latin-1 section signs (invalid UTF-8) from an earlier commander edit (b06efa4).
  - Reversible.
- **2026-12-06: SVZ-022 PLUS-N-MOTION merged** (reviewer ACCEPT; the commander sent one follow-up that removed two scope workarounds).
  - The `+N` pending badge has the `pending-more:<machineId>` draw key and a required `MotionAnchors.pendingMore`.
  - **Count changes:** the count crossfades down on ack (the 880–1120 settle window) and fades out at zero. It crossfades up on the message drop.
  - **Reduced motion:** one crossfade, including the no-road reduced path.
  - **Other paths:** a slot-1 ack slides the overflow token, and an overflow ack (index ≥ 2) is a count-only crossfade.
  - Only SPEC §12 timings are used.
  - **Commander approved:** one `plan.spec.ts` assertion changed, because the overflow ack used to plan nothing.
  - **Diff size:** about 1.5x, with the extra in specs.
  - **Browser check:** the badges render, with no console errors.
  - Reversible.
- **2026-12-06: SVZ-019 PHONE-DENSE merged** (reviewer ACCEPT, no P1/P2; 5e01bf6).
  - **Commander SPEC ruling, delegated by the owner** (the owner said "work on all", so the parked question was decided here): a task chip over another entity's body is not a clash, because chips draw above bodies. Labels and chips still clash with each other and with labels.
  - **Phone stages:** portrait stages may stretch the ring vertically, as the last candidates, with yScale 1.15 to 1.6. The ladder steps are a search ladder inside the 1.6 cap, not design values.
  - **Result:** n=5 and n=6 at 375x812, 390x844 and 390x640 are now clear, with no remaining limits. Desktop and already-clean output are unchanged.
  - **Approved scope addition:** scene.spec.ts, whose SVZ-014 moved-side case is now hand-built.
  - Reversible.
- **2026-12-06: SVZ-020 RELAY-SUBLEASE merged** (reviewer ACCEPT; 34a5dfb). A sub-agent's switch to a different live task now emits `lease`, so the chip plays its arrival. A repeat stays `agent-upsert`. A switch to a task another chip already shows emits nothing. Neither recording changes mapping. Reversible.
- **2026-12-06: SVZ-021 TOKENS-NEUTRAL merged** (reviewer ACCEPT; bcf78c5). The motion-token parser now lives in `runtime/motion-tokens.ts`, and `fleet/motion/tokens.ts` re-exports it. The runtime's only remaining import from `fleet/` is the fleetModel facade default. The API report is unchanged. Reversible.
- **2026-12-06: briefs SVZ-018 HUB-OPTIONAL** (the `FleetOptions.hub: 'show' | 'hide'` contract addition, commander-approved, so the #agent and #machine gallery cells drop the Commander) **and SVZ-022 PLUS-N-MOTION** (a `+N` draw key and anchor; the count crossfades). They run in sequence because both touch scene/draw and motion.
- **2026-12-06 (owner): SwarmDeck no longer uses sol workers.** Opus plans and decides, Sonnet implementers and reviewers do the work, the same as SwarmViz. The DCK-031 task queued to sol-a was cancelled with a second queued message. DCK-031 then ran as a Sonnet implementer in `C:\src\swarm-deck-dck031` (branch dck-031, local).
  - Review: REWORK on one P1. Relative `file:../swarm-viz` dependencies break `npm ci` in hosted CI and in the Pages build.
  - **Decision: vendor `npm pack` tarballs** in `vendor/swarmviz/`, pinned to a swarm-viz commit, until npm publish.
  - Rejected: a CI checkout of swarm-viz, because it is a cross-repo workflow edit and is fragile; publishing now, because the owner deferred npm.
  - Deck's rule stands: nothing is pushed until the owner has run Deck's test suite.
- **2026-12-06 (owner): sites credit the GitHub handle only.** The showcase footer says `@jggcabana`, not the full name. This is recorded in user memory for every site we build.
- **2026-12-06 (owner): README refreshed.** It adds the Pages link, a hero image (`docs/images/fleet-hero.jpg`, captured from the live site) and the real API (SwarmFleet with SwarmMachine/SwarmAgent children). The old `<Fleet>` sketch never shipped.
- **2026-12-06 (owner: "plow through"): Impeccable critique of the public page addressed** (24/40; three P1s and two P2s, plus minors). This is showcase only: no package, contract or spec-design change. The commander did it directly because it was one-surface work with full critique context; no brief.
  - **Landing:** the headline says what it is for, the lead drops the unexplained SwarmRelay reference, and there are "View on GitHub" and "Watch a recorded run" calls to action with an honest "MIT · not yet on npm" line. A footer with repo, licence, author and a SwarmRelay link replaces the repeated nav list.
  - **Shell:**
    - The header has a GitHub link.
    - A page change scrolls to the top, moves focus to the page h1 and sets a per-page document.title.
    - There is a skip link.
    - The theme follows a saved choice, else prefers-color-scheme, and the button names its action, which also matches its accessible name.
    - The header is sticky only from md up.
    - The phone nav is a 32px-tall row that scrolls sideways, and a short disclosure shows on phone; the full sentence stays for screen readers.
  - **Hero on phones** (below 640px): a three-machine loop (`narrowSteps`), where rack-box's job goes to den-tower, which is idle by then, at 380px tall. Specced: it is clean through the reducer and covers the same event types.
  - **Replay stages:** a centred "Play the recorded run · N events" button replaces the empty first view, and Play/Pause has a fixed width.
  - **Copy:**
    - The SPEC/§ references are gone from visitor copy.
    - #build shows the layer map before the source, and the source is behind `<details>`.
    - The accessibility legend links to the machine and agent pages, where each state is drawn.
    - The duplicate Theme button on #fleet and #motion is gone (Playground props removed; smoke spec updated).
  - **Text and surfaces:** detector floor met (10px to 11px, code and tables 11px to 12px), the straggler is rewritten, code blocks have a copy button, and scrollbars and selection are themed.
  - **Not done, with the reason:** the #agent cells still draw the full hub. Fleet always draws the Commander, so a hub-less cell needs a library option, which is a contract change; it is a follow-up. Demo machine names still differ between pages (the playground's demo-N scales to 12). Gates: typecheck, 472 tests, build, diff --check, and `impeccable detect --changed` gave []. Browser at 375 and 1440, dark and light, with no console errors. Impeccable was updated to v4.13.2; the update installed its design hook into user settings.json. Reversible.
- **2026-12-06 (owner request): code samples highlighted, and SwarmViz added to the profile README.** The highlighter is `sugar-high` 2.7.0 (MIT, no runtime dependencies, about 100 kB unpacked) in the showcase only; the library packages are unchanged. `.svz-code` maps every syntax colour to an existing token: message hues for keywords, strings and components, and ink/ink-2 for the rest. That keeps AA contrast in both themes and leaves state hues meaning state. Rejected: Shiki (heavy, with its own themes and therefore invented colours) and prism-react-renderer (its own palette). The profile (`jggcabana/jggcabana`) was rebased onto the owner's web edits; it gains a SwarmViz row that links the showcase, and "v2 of both" now names Relay and Deck. Repo metadata is set: description, homepage (the Pages URL) and topics. Pins have no API, so pinning stays manual for the owner. Reversible.
- **2026-12-06 (owner, in chat: "yes"): `jggcabana/swarm-viz` made public, so that GitHub Pages can serve it.** This was the free option; a plan upgrade was rejected because it costs money. Pre-public checks: full-history gitleaks found no leaks, and every commit uses the noreply identity. Pages source is GitHub Actions (`build_type: workflow`), and the URL is https://jggcabana.github.io/swarm-viz/. `pages.yml` now deploys on every push to main. First deploy on 5ab8027: CI, gitleaks, commit-identity and Pages all succeeded. Checked logged out with unauthenticated curl: the page, the JS bundle and `r/fleet.json` all return 200. In the browser pane, the hero renders with no console errors (`docs/handoffs/PAGES-live-dark.jpg`). Reversible: the repo can go private again, which takes Pages down.

- **2026-12-06 (owner): GitHub Pages first, npm not yet.** The showcase builds for Pages: vite `base: './'` with hash routing, so it serves from `/swarm-viz/` with no SPA fallback. The registry is built before `vite build`, so `dist/r/` ships; before, it landed in `public/r` after the bundle was copied. `.github/workflows/pages.yml` runs typecheck, test, build and deploy-pages.
  - **Blocked on the owner:** enabling Pages returned HTTP 422, 'Your current plan does not support GitHub Pages for this repository'. The repo is private on a plan without private Pages. The options are to make `jggcabana/swarm-viz` public, or to upgrade the plan; the upgrade costs money, a hard gate. The workflow is manual-only until then, so pushes stay green.
  - **Pre-public checks done:**
    - full-history gitleaks: 106 commits, no leaks;
    - all 129 commits are authored and committed as the noreply identity;
    - no personal emails or local paths in tracked files.
  - Local Pages preview (`vite preview --base /swarm-viz/`, launch config `swarmviz-pages-preview`): all 9 pages render, the registry serves at `./r/fleet.json`, and there are no console errors.
  - **Defect found and fixed (P2, test gap):** the showcase vitest `include` matched only `*.spec.tsx`, so SVZ-017's `splash/heroScript.spec.ts` and `splash/replay.spec.ts` never ran. The '436 tests' count missed them, and so did the worker, the reviewer and the commander. With the include widened (`*.spec.ts` too), the replay spec failed: recorded message summaries carry 'tests pass (simulated)'. Also, the replay caption showed the recording label's '; simulated workers'.
  - Fixed in `replay.ts`: `dropSimulated` strips '(simulated)' from message summaries, and `siteSource` drops the '; simulated …' clause from the shown label. Both are spec-tested.
  - Browser proof: both recordings play to the end (146/146 and 97/97), and a text, aria-label and SVG scan of all 9 pages finds no 'simulat'.
  - Tests: 45 files, 471 passing.
  - Lesson: check that new spec files are actually collected (the file count, not only the test count).
  - Reversible.

- **2026-12-06: SVZ-016 GENERIC-RUNTIME merged** (c7c96f0). `reviewer-deep` returned REWORK (5 P2s), then ACCEPT on 5fc00ff. The commander re-ran the gates on each head and on main: typecheck, 464 tests, build, diff --check and scope (39 paths).
  - **What landed:**
    - Generic `VizScene`/`VizHandle`/`createViz` with Fleet defaults and an injected `VizModel` (`fleetModel` exported).
    - `describe(state, ctx)`.
    - The honest name: set synchronously on mount and on `setData`, 'waiting for data' before any data, throttling only `push` bursts. Pinned with fake-timer specs in core, in `<svz-fleet>`, in `<SwarmFleet>` client and SSR, and in the strip.
    - `defineVizElement` with `<svz-fleet>` on it, and `useViz`/`<SwarmViz>` with `SwarmFleet` on them.
    - Curated barrels.
    - Helpers `makeProject`, `createSvgSurface`, `visualState` and `ageText`.
  - **Public surface:** core −49/+12, elements +4, react +4, relay unchanged (handoff lists every symbol).
  - **Commander rulings:**
    - (a) The strip spec's `describe` call changed to pass ctx. The brief's contract forces it, and the 'unmodified' rule names Fleet specs. The worker's edit had been refused by its tool, so the commander made the change in 30ef263 with the strip's ctx fallback and `simulated` pass-through removed (SVZ-017 rule).
    - (b) Type parameters put options first, `<O, D, S, E, R>`. Defaults must trail, and hosts already write `VizHandle<FleetOptions>`.
    - (c) The `createViz` facade defaults to `fleetModel`; the engine has no Fleet runtime import. Brief bullet 1 is amended.
    - (d) Motion stays private: `PlanMotion` and `FleetSceneDeps` are out, `createFleetScene` is narrowed, and the layout types that public types refer to are exported.
    - (e) The speculative extras are removed: the `registry` param, the public `commonOptionsFromAttributes`, and the focus heuristic.
  - ADR 0006 is amended for (b) to (d), the two contract additions (`VizModel.staleDeadlines`, `VizScene.waiting`), and the `useViz` signature.
  - **Shared-schema change (flagged for the owner):** `EventBase` and `Patch` are now exported from `model/types.ts`, the commander-owned contract, because public event types name them. This is additive.
  - Diff gross 1876 / net +508 non-spec lines against an expected 900. Over the 1.5x line, but reviewer-judged justified: the engine moved files, the element was generalised, and the barrels grew. The handoff's 'Diff size' section covers it.
  - **Browser** (`docs/handoffs/SVZ-016-build-dark-1440.jpg`): `#build` renders through `<SwarmViz>`, and the hero's name reads 'Fleet: 4 machines…' from the first read. No console errors after a clean reload; the earlier errors were from an HMR reload mid-merge, while `dist` was rebuilding.
  - Accepted P3s: a spec type-guard mismatch in `viz-element.spec.ts:42`; imports in the middle of `fleet/index.ts`.
  - Reversible until publication.
- **2026-12-06: splash build-upon copy moved to the SVZ-016 APIs** (commander, step 3 of the session plan). Landing block (c) now shows `<SwarmViz scene model data>` and `defineVizElement`. Blocks (a) and (b) keep `<SwarmFleet>`/`<svz-fleet>`, because Fleet stays the drop-in default. The BuildPage layer map now names the generic wrappers and `VizModel`, replacing the stale 'Both wrap Fleet only'. Reversible.

- **2026-12-06: SVZ-017 SPLASH merged** (afb9ffc, evidence f1af060). `reviewer` ACCEPT, no P1 or P2. The commander typechecked and tested the final head d4cb557 and re-ran the gates on main: 436 tests, build, diff --check and scope (19 paths) all pass. Diff +581/-56 against an expected 600. Hosted CI on f1af060: CI, gitleaks and commit-identity all succeeded.
  - The landing page `#overview` has a full-width hero Fleet running a deterministic 60 s looping script (`splash/heroScript.ts`). Its spec runs one loop through `reduce` with zero diagnostics and asserts WORK never goes to the Commander. The page also has a three-block build-upon section, and the header carries an always-visible disclosure that matches the brief.
  - Stage labels are 'demo' and 'demo · recorded run'. The smoke label regex changed to fit; this follows from the brief and no assertion was weakened.
  - 'simulated' is gone from the site. `replay.ts` drops `simulated` after the adapter.
  - **Commander ruling (reviewer P3):** the mapping also strips a trailing '(simulated)' from the recordings' verbatim `runtimeLabel`. Accepted: it happens only in the showcase's replay path, the library still receives and never parses the verbatim string, and the site-wide disclosure keeps it honest. Reversible in one line.
  - Accepted P3: the question beat uses `awaiting-approval` with the label 'waiting on an answer'. It is a demo stand-in.
  - `extend/machineStrip.ts:94` still mentions simulated; it is inert, and it is to be dropped at the SVZ-016 merge.
  - **Browser** (commander, pane; `docs/handoffs/SVZ-017-landing-{dark,light}-{1440,390}.jpg`): renders with no console errors. Measured on the hero: 506 DOM mutations in 6 s on screen, 0 when scrolled offscreen, so the script and runtime pause.
  - **Finding (P2, design):** at 390 px the hero's 4-machine ring hits the asserted phone known limit. A chip covers the commander hub label, and den-tower sits under it. That is a poor first impression on phones. Follow-up: a hero phone fit. Options are 3 machines below the phone breakpoint (cleared at 390 per SVZ-012/013) or the owner's chip-over-body SPEC call.
  - Before SVZ-016, the hero's name reads 'Fleet: no machines.' at mount. SVZ-016 fixes this.
  - Reversible.

- **2026-12-06 (owner): the showcase is a splash site for builders.** It has two jobs: capture visitors with the live Fleet and its motion, and show that SwarmViz is a library to build on. Every example on it is a demo, so 'simulated' is redundant and confusing. Brief SVZ-017 SPLASH (replaces DEMO-PLAIN):
  - a hero Fleet driven by a deterministic looping synthetic script;
  - a build-upon section;
  - one always-visible site-wide disclosure ('Every fleet on this site is a demo… Nothing here is live');
  - stage labels shortened to 'demo' / 'demo · recorded run';
  - no 'simulated' anywhere on the site: recorded replays drop the flag in the showcase's own replay mapping, while recordings and packages stay untouched and the library keeps SIMULATED for real hosts.
  AGENTS.md labelling rule updated to match. Rejected: per-machine SIMULATED tags in the demo (owner: confusing); editing the recordings (read-only copies of upstream). Reversible.
- **2026-12-06 (owner): accepted the SVZ-015 recommendation.** ADR 0006 (generic runtime, Fleet as default) is written, with brief SVZ-016: a generic contract with an injected model, `describe(state, ctx)`, an honest accessible name from the first frame, generic wrappers (`defineVizElement`, `useViz`/`<SwarmViz>`), curated barrels, and `makeProject`/`createSvgSurface`/`visualState`/`ageText`. Rejected: a Fleet-only contract; a separate runtime package; a generic card, picking and motion before a second real consumer. Shared-schema change: approved by the commander under delegation, flagged here. Reversible until publication.
- **2026-12-06: SVZ-015 EXTEND merged.** Reviewer ACCEPT, no P1 or P2. 'Machine strip' (showcase `#build`) is a second VizScene built only from `@swarmviz/core` public exports, so extensibility is shown for the drawing layers. The API report (`api/*.api.md`, 1708 lines) is checked in `npm test`; it reads source through the TS compiler API, so it needs no build or new dependency. Root `api:report` script added at merge, and two code comments renumbered to match the handoff's findings. The handoff lists 12 findings. P2: F1 wrappers are Fleet-only; F2 `VizScene`/`VizHandle` are bound to `FleetState`/`FleetEvent`; F3 `describe(state)` gets no clock or options; F6 layout is ring-only. The reviewer added: custom scenes cannot reuse the agent card or overlay; motion is not usable outside Fleet; no scene-conformance harness. **Commander browser finding (P2, honesty):** right after mount the host's accessible name reads 'Fleet: no machines.' until the throttled name update catches up, which states something false. Same root as F3; it goes in the follow-up. Browser: `#build` renders with no console errors (`docs/handoffs/SVZ-015-build-dark-1440.jpg`). Reversible.
- **2026-12-06: SVZ-015 EXTEND briefed (owner request: confirm the library is buildable-upon).** Fleet is the only consumer of `createViz`, the display list and the glyphs, so extensibility is unproven. The brief builds a tiny 'Machine strip' scene in the showcase using only public exports, records API gaps as findings (no package edits), and adds a dependency-free API report (`api/*.api.md`, checked by a spec) so every public-surface change shows in review. Rejected: api-extractor (a new dependency, and its TS 6 support is unverified); a CI workflow step (the spec runs in `npm test` instead). The `scripts` vitest project was added before launch so the gate runs in the worker's checks. Reversible.
- **2026-12-06: SVZ-014 HUB-LABEL-SIDE merged** after one small rework (reviewer ACCEPT on conditions, which the commander verified directly: the conditions were small and mechanical). The ring search now takes the smallest clash-free S >= the SVZ-012 S, so `MAX_ZOOM` 1.03 is gone. The hub label may move from the SPEC default (below) to above, right or left using offsets derived from the plinth box and the existing label pad (`LABEL_TOP_PAD` 8, shared with `labelBox`). The scene shifts the unchanged label block with a translate, and default-side output is byte-identical. Cleared: 4 machines at 375x812 (S 15.83 to 16.85, via rotation), the original SVZ-012 browser case. Known limits, asserted exactly: 5 and 6 machines on phone stages (at 5 the hub label moves above and clears, but chip/label and plinth/chip clashes remain). **Commander rulings:** (a) shared-schema change approved: `HubLayout.labelSide` and `HubLabelSide` are new public, additive output fields (re-exported via `fleet/index.ts`); (b) label-only fallback accepted: when nothing is fully clear, ring and S stay and only the hub label moves; (c) proposal to stop counting chip-over-body as a clash rejected for now. Chips draw above bodies (SPEC draw order), so it is not a 'labels never covered' breach, but exempting only the hub plinth would be inconsistent with SVZ-013. Exempting all chip/body pairs is a SPEC interpretation left to the owner; it would likely clear the 5-machine case. Browser check (390x844 viewport, showcase stage about 356 px, 4 machines; `docs/handoffs/SVZ-014-fleet-dark-390.jpg`): hub label clear, no overlaps, no console errors. Reversible.
- **2026-12-06: SVZ-013 LABEL-CLEAR merged** after one rework (reviewer REWORK, then ACCEPT). Round 1 was rejected because it invented a glyph size tier (0.7/0.65, not in SPEC §9), edited two existing specs, and let S fall to 10.0 at 6 machines and 375 px. Commander rulings for the rework: vary only ring rotation and radius at SPEC scales; S never below the SVZ-012 value; if no candidate is clash-free, keep the SVZ-012 layout and assert the exact clash list as a known limit (brief acceptance amended with that clause). Result: 4 machines at 390 px cleared (S 16.5 to 16.8); 4 machines at 375 and 5 to 6 machines on phones remain asserted known limits. Body extents in the spec are cited to geometry/lib.py (reviewer spot-checked them). Accepted P2s, fixed in SVZ-014: `MAX_ZOOM` 1.03 is a derived constant not in the SPEC and is tuned to the existing `S < 17` spec, to be replaced by 'smallest S >= S0'; two existing overlap specs had their call arguments changed (`withBodies=false`) with equivalent assertions. Browser check (390x844 viewport, showcase Fleet playground, 4 machines; `docs/handoffs/SVZ-013-fleet-dark-390.jpg`): the stage is about 356 px wide inside the card, so this is a known-limit case and demo-2 still covers the hub label. SVZ-014 targets it. Reversible.
- **2026-12-06: SVZ-012 PHONE-FIT merged** after one test rework (reviewer ACCEPT; commander asked for the P2 test fixes before merge). Padding and label margins scale by S/48 below 48, so desktop is algebraically unchanged; S at 390x844 (3 machines) about 18.3 (was about 13), at 390x640 (4 machines) about 16.5. S = 24 from the SPEC phone sample is unreachable with the §3 ring rule (the ring floor R = 6.5u is about 18u wide, so S <= ~21.7 even with no padding); the sample's positions are a hand-tuned fixture. Known side effect, accepted: `contentTop` also shifts for fixed `view.scale` below 48 (phone and twelve-machine fixtures). Pairwise label/chip overlap specs with a non-empty guard and positive control. Head 99faab4 failed typecheck (`ref` possibly undefined in the spec); fixed forward on main using the scene's `ref ?? taskId`. The review was recorded here because the reviewer lane cannot write files. Browser check (375x812, dark, Fleet playground, 4 machines; `docs/handoffs/SVZ-012-fleet-dark-375.jpg`): labels no longer collide with each other, but the south machine and its controller cover the 'commander' hub label, because the specs never test labels against glyph bodies. That defect is brief SVZ-013 LABEL-CLEAR. Reversible.
- **2026-12-06: CI typecheck builds the libraries first.** Hosted CI failed on the SVZ-010 push (47579691198): elements, react and relay resolve `@swarmviz/core` through its `dist` types, which a fresh checkout lacks; local runs passed only because `dist` existed. Root `typecheck` now builds core, relay, elements and react (workspace order) before typechecking; verified from deleted `dist` dirs (typecheck, test, build, diff --check all 0). Rejected: tsconfig `paths` aliases to `src` (diverges from how consumers resolve the packages) and editing ci.yml (keep CI = the documented local commands). Every push from 92195d8 (SVZ-007 relay barrel, the first package to import core through dist) to e529c52 was red in CI; my earlier 'CI green' notes covered only pushes before that (correction: an earlier draft of this entry said b1745e4). Reversible.
- **2026-12-06: SVZ-009 SHOWCASE merged.** Reviewer ACCEPT (no P1/P2); three P3 replay fixes landed before merge. Vite 8.4.1, @vitejs/plugin-react 6.3.1, tailwindcss and @tailwindcss/vite 4.3.5 (exact; local UI primitives instead of the shadcn CLI and Radix, fewer dependencies). Every stage is labelled "synthetic" or "Recorded Relay run @ …"; replay drives `options.now` from the stream clock. The registry item depends on the published packages. `'apps/showcase'` added to the root vitest projects (405 tests). Intermediate commits 49af553 and 9f55ec8 did not typecheck (fixed forward).
- **2026-12-06: real-browser check (commander, browser pane).** The showcase dev server renders Overview and the playground with no console errors in dark and light at 1440 and in light at 390 (screenshots `docs/handoffs/SVZ-009-*.jpg`; JPEG because the pane saves JPEG; dark at 390 not captured). This is also the first real-browser run of SVZ-005's runtime: the stage paints, busy agents sit still apart from the CSS breathe, the theme switch restyles live.
  - Finding: at 390 px the ring fit leaves about 10 px per unit, so labels overlap the hub and chip. Brief SVZ-012 PHONE-FIT written; not a regression of any accepted bullet (SPEC §3 phone numbers come from hand-tuned fixtures).
  - NOT verified: pixel comparison with reference/, frame pacing measurements, screen-reader pass.

- **2026-12-06: SVZ-010 RELAY-LOAD merged.** Reviewer ACCEPT, no required fixes. Heartbeat load nests sub-agents under their controller (verbatim runtime and state text; status only on an exact AgentStatus word, so relay 'running' stays unknown), sets `activeSubAgents`, removes sub-agents absent from the next load, and a load-less heartbeat changes nothing. Sub-agent chips never duplicate another holder's chip (exclusive leases), so in fleet.json seq 14 pan-101 stays on the controller. Diff 210 vs 350.
  - Follow-up (P3, queued for a later relay brief): a sub-agent switching to a different task gets `agent-upsert` rather than `lease`, and an ineligible new task leaves the old chip shown; specs missing for reset, promotion off a sub-agent, and requeue/reassign ending sub chips.
- **2026-12-06: SVZ-009 may write the showcase's own lockfile entries** (brief amended, fab5b70); root dependencies stay commander-owned.

- **2026-12-06: SVZ-008 WRAPPERS merged** after one small rework (reviewer REWORK, then ACCEPT). `<svz-fleet>` with declarative `<svz-machine>`/`<svz-agent>` (no shadow DOM; adds the `svz` theme scope only if absent; one batched MutationObserver) and React `SwarmFleet`/`SwarmMachine`/`SwarmAgent` on `createViz` directly (StrictMode-safe, SSR-safe). Fixes: removed React options revert like the element's; importing `@swarmviz/elements` in Node no longer throws (`HTMLElement` guard); the React handle's dispose is idempotent. Barrels export `./fleet/index.js` in both packages. Commit 4011278 alone did not typecheck (React deps arrived in b1745e4); noted in the merge. Diff 1068 vs 700 (1.52x), about half specs.

- **2026-12-06: SVZ-011 MOTION-FENCE/STALE-CLOCK merged.** Reviewer ACCEPT, no fixes. The planner honours the `agentId` fence and plans only real transitions; the overflow token slides into slot 1 on ack; the trail retracts on the return leg; one runtime timeout at the next stale deadline (from `options.now`, clamped to 2^31-1, cleared in dispose) turns a silent fleet stale; the card shows ` · simulated` and a structural role fallback. Commander-approved scope addition: `fleet/scene/scene.spec.ts` (its header expectation follows from the brief). Accepted limits: the `+N` count steps down at ack time without animating (no draw key for it in the contract); P3 test gaps (clamp, clearTimeout spy). Diff 284 vs 380.
- **2026-12-06: React dev dependencies** (react and react-dom 19.3.1, @types/react 19.3.3, @types/react-dom 19.3.0, exact) and the `elements` and `react` vitest projects added at the root (b1745e4) for SVZ-008. The React package keeps `react` as a peer.
- **2026-12-06: usage limit hit twice** (5-hour window); in-flight agents were resumed after each reset, with no lost work.

- **2026-12-06: SVZ-007 RELAY merged** after two rework rounds with `reviewer-deep` (REWORK, REWORK, ACCEPT). Validation matches every `kind: event` fixture; both recordings replay with no reducer diagnostics (relay diagnostics only for the three recorded ResultRejected events).
  - Honesty fixes from review: restores never resurrect a status the stream replaced (only heartbeat-driven exhaustion is restorable; operator control wins); the cursor advances only after mapping; the `identify()` hook is sandboxed to five keys.
  - Never invent motion: renewals, TaskStarted and same-agent reassign reach the model as `agent-upsert`; only a genuinely new chip is a `lease` (ADR 0002 amendment).
  - Accepted interim: one chip per agent with further leases held inside the adapter and promoted when the shown one ends; the promotion flies from the hub. SVZ-010 (heartbeat load) gives sub-agent work a visible home.
  - Diff 1465 vs 800 (1.83x): review-directed work and the approved renewal expansion; reported.
- **2026-12-06: `@swarmviz/relay` exports** `createRelayAdapter`, `validateEnvelope` and their types.

- **2026-12-06: SVZ-005 RENDER merged** after one rework round (`reviewer-deep` REWORK, then ACCEPT). `createViz(host, sceneFactory, options, deps?)` and `createFleetScene(deps?)` default to the real SVZ-006 token parser and planner; the scene uses `fleet/motion/running.ts`. Exports wired: `createViz`, `VizDeps`, `createFleetScene`, `FleetSceneDeps`, `patch`, and `@swarmviz/core/styles.css`. Diff about 2266 lines excluding evidence (1.74x of 1300), grown mostly by review fixes; the card stayed in this brief (reviewer concurred). The handoff's lines on test count, required deps and uncancelled motion predate the rework; the code and this log are authoritative.
  - Folded into SVZ-011 (scope amended, expected_diff 380): the card shows ` · simulated` for simulated usage; the header falls back to the structural role word, not the agent label; a stale comment in create-viz.ts.
  - Open (P3): the runtime imports the token parser from `fleet/motion/tokens.ts`; move it to a neutral module when a second scene arrives.
  - NOT verified: real-browser behaviour (frame pacing, observers, the CSS busy animation) and pixel comparison with reference/. SVZ-009's showcase is the first real-browser check.

- **2026-12-06: SVZ-005 RENDER and SVZ-007 RELAY: REWORK from `reviewer-deep`.**
  - SVZ-005: a no-op, fenced or duplicate event still played motion (P1, would animate a superseded attempt); motion-mode switches left walkers travelling; restyle skipped relayout; test gaps (busy-only loop, CSS); card mark not 2x. Card kept in this brief (reviewer concurred; splitting costs more than it saves); the 1.6x overrun past the brief's split rule is logged as a process deviation. The implementer also does the merge wiring (optional deps defaulting to the real SVZ-006 planner and token parser; the scene's duplicate running set is removed). Absent task renders unknown in the card, not "none".
  - SVZ-007: exhausted and approval restores could bring back a status the stream had replaced and overrode operator control; same-agent stale attempts and reset were untested; the cursor advanced before mapping; a barrel and extra exports were out of scope.
  - Approved expansion (reviewer-recommended): SVZ-007 applies heartbeat lease renewals (contract line 65) so chips never show an outdated expiry.
- **2026-12-06: contract additions (delegated, flagged for the owner)** (da2b17e): `AgentData.roleLabel` (verbatim relay role, never parsed; the card shows it) and `UsageWindow.simulated` (usage provenance is separate from heartbeat provenance). Normalize passes both through; the round-trip spec covers them. Controller choice stays positional (ADR 0005), not role-based; rejected for v0.1 because relay roles are free text.
- **2026-12-06: follow-up briefs SVZ-010 RELAY-LOAD** (heartbeat `load.subagents` → nested sub-agents and `activeSubAgents`; state text maps to a status only on an exact AgentStatus word) **and SVZ-011 MOTION-FENCE/STALE-CLOCK** (planner honours the `agentId` fence; overflow token slides on ack; trail retracts; one runtime timeout at the next stale deadline).

- **2026-12-06: SVZ-006 MOTION merged.** Reviewer ACCEPT, no fixes; SPEC §12 boundaries match (message 2957.6 ms at default legs, ack 1120, heartbeat 600, lease 1100). Accepted calls: broadcast tokens fade at the road end (no slot for `*`); an ack replaces an in-flight walk of the same message (the walk's end state is the ack's start state); the trail is a history polyline. Diff 843 non-spec lines (1.2x). Open, for SVZ-005 or a follow-up: two messages from one controller within about 3 s give two walkers for one agent (truthful but odd); the trail does not retract on the return leg; on an ack the third pending token does not slide into slot 1.

- **2026-12-06: SVZ-004 MODEL merged** after one rework round with `reviewer-deep` (REWORK, then ACCEPT). Fixed: a re-lease left the old holder showing the task; `machine-remove` rebuilt unchanged maps; the immutability spec froze Maps, which does not stop `.set`. Now a 13-event spec snapshots inputs and asserts per-event map sharing. Diff 586 source + 562 spec (1.9x of 600, spec volume asked for by review); justified.
- **2026-12-06: model contract amended (delegated contract change, flagged for the owner)** (6c87f4f, ADR 0002 amendment), from the deep review:
  - patch types accept explicit `undefined` (`exactOptionalPropertyTypes`);
  - leases are exclusive;
  - `complete`/`fail`/`cancel`/`requeue` take an optional `agentId` fence; a superseded attempt's event is ignored with a `fenced` diagnostic;
  - `heartbeat` keeps `lastSeenAt = max(prev, at)`; `agent-status` replaces its label;
  - events are otherwise applied in arrival order, which hosts keep causal.
  - Rejected: unfenced task events (a late failure would hit the new holder). Reversible (additive).
- **2026-12-06: `reduce(state, event, { onDiagnostic })`** takes an options object, like `normalize`. Diagnostics are exported types.
- **2026-12-06: SVZ-005 injects its dependencies on SVZ-006** (`planMotion` and a motion-token reader) so RENDER and MOTION run in parallel; the commander wires the real ones at merge. The chip sprite `at` is the chip position (SVZ-006 finding; contract doc fixed in 8cfefa1).

- **2026-12-06: SVZ-001 LAYOUT merged** (700f21d, barrel 098b20a). Reviewer ACCEPT after one rework round:
  - SPEC §7 followed literally: an absent `activeSubAgents` always exposes the dashed `+?` (the first cut drew it only with ≥3 listed). Hub drawn only with a worker machine or a COMMANDER_ID message (brief rule).
  - Accepted expansion (reviewer concurred): optional `scale` and `positions` on the layout view, needed to test the SPEC §3 hand-tuned fixtures at S = 48 and 24.
  - Painter's order by true x + y (SPEC), not lib.py's hub-first; only differs for machines with x + y < 0.
  - Diff 709 lines vs 450 expected (1.6x), mostly spec and fixture volume; logged as justified. The fit's extra label margins (top 70, bottom 40, side 30 px) are not in the SPEC; proposal to tokenize them, kept for now.
- **2026-12-06: SVZ-002 GLYPHS-WORLD merged.** Reviewer ACCEPT, no fixes. Slab LED at 0.62h (SPEC) not 0.5h (lib.py). Simulated fills both side faces with `face-left` under the dots, as lib.py does (SPEC is silent); kept, proposal open to give the right face its own token. Diff 944 vs 600 (1.57x), spec and required contact sheet; justified.
- **2026-12-06: SVZ-003 GLYPHS-AGENT merged.** Reviewer ACCEPT, no fixes. `svz-busy` wraps body and eyes only (SPEC §12.5; lib.py bobs the whole creature). Selected keeps the stalled ring. Cancelled chips draw like leased; the fade is SVZ-006/005's job. Diff ≈1086 excluding sheets and snapshots (1.2x).
- **2026-12-06: glyph barrel is curated** (`fleet/glyphs/index.ts`). Contact-sheet builders and helpers stay private; `FORMS` and `MachineForm` are exported once, from layout and model. Reversible.
- **2026-12-06: motion contract added** (`fleet/motion/types.ts`, commander-owned): PlanMotion, Timeline, MotionFrame, sprites and DrawKeys. It lets SVZ-006 (pure timelines) and SVZ-005 (scene, injects `planMotion`) run in parallel. ScreenPoint is shared with the layout. Reversible.
- **2026-12-06: visual check of the contact sheets** in the browser pane: the SVZ-002 and SVZ-003 dark sheets render every form × state and all ten agent statuses with distinct shape and pose. The reference artboards open without their stylesheet in the pane (black silhouettes), so the comparison was of silhouettes and proportions only; colour fidelity rests on the token-only paint tests. NOT verified: pixel comparison against reference/.
- **2026-12-06: worktrees are cut from origin/main**, not local main. Push before launching a worker so its base includes the latest merge (SVZ-004 is based on a69a289; it merges cleanly).
- **2026-12-06: the SVZ-001 rework ran briefly as a fourth concurrent agent** (a few minutes of handoff and spec fixes). Logged against the max-3 rule.
- **2026-12-06: wave-2/3 briefs.** SVZ-005 RENDER (effort high, reviewer-deep) depends on SVZ-001 to SVZ-004 and injects the planner; SVZ-006 MOTION needs only the contract; SVZ-007 RELAY depends on SVZ-004; SVZ-008 WRAPPERS on SVZ-005/006; SVZ-009 SHOWCASE on SVZ-007/008; DCK-031 pilots `<svz-fleet>` in Deck via local `file:` deps after SVZ-008. Rejected: one RENDER+MOTION brief (too large, and it serializes the wave).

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
- Hosted CI on 9ece17c and d97dd58: PASS.
- 2026-12-05: the owner copied in `gitleaks.yml` and `commit-identity.yml`. They are byte-identical to `portfolio-plans/setup/ci` (SHA-256 checked). The commander committed them unchanged; commander writes to those files stay denied by design.
