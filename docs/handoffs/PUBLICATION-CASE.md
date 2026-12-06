# Publication case: SwarmViz v0.1 (owner gate)

Prepared 2026-12-06 by the commander after SVZ-016 and SVZ-017 merged. **Nothing is published.** This is the decision the owner makes.

## What would be published

- **npm:** `@swarmviz/core`, `@swarmviz/relay`, `@swarmviz/elements` and `@swarmviz/react`, all at 0.1.0, MIT.
- **Pages:** the showcase splash site (`apps/showcase`), plus the shadcn registry item it builds into `public/r`.

## Why now

- **The surface is deliberate.** ADR 0006 is implemented:
  - a generic runtime with Fleet as the default;
  - curated barrels;
  - an API report gate (`api/*.api.md`, checked by `npm test`) that shows every public change in review.
- After publication any change to that surface is breaking, so this is the point to freeze it.
- **The library can be built on.** A second scene (the Machine strip) uses only public exports and the generic `<SwarmViz>` wrapper. Builders get `defineVizElement` and `useViz`, and helpers `makeProject`, `createSvgSurface`, `visualState` and `ageText`.
- **The host's accessible name is truthful from the first frame.** Specs pin it in core, the element, React client and SSR, and the strip.
- **The site follows the owner direction:**
  - a live hero Fleet;
  - a build-upon section;
  - one always-visible demo disclosure;
  - stage labels 'demo' and 'demo · recorded run';
  - no 'simulated' concept anywhere on the site.
- **Verification on main:** typecheck, 464 tests, build, diff --check and scope all pass. Hosted CI is green, with gitleaks and commit identity.

## What must happen before publishing

These are mechanical; the commander does them in a release brief once the owner says go.

1. **Package metadata.** Every `package.json` has `private: true` and version `0.0.0`, and none has a `repository` field. Set 0.1.0, remove `private` from the four libraries, and add `repository`, `homepage` and `publishConfig.access: public`. Internal deps at `0.0.0` become `^0.1.0`.
2. **npm scope.** Confirm that the owner controls the `@swarmviz` scope on npm. Publishing uses the owner's npm credentials; the commander never handles tokens.
3. **Pages and visibility.** The repo is **private**. GitHub Pages from a private repo needs a paid plan, or the repo made public. Making the repo public is a separate owner call: it runs the plan's public-release verification gates first, a full-history gitleaks scan and a review of the identity history.
4. **Pages base path.** Set the Vite `base` for the Pages URL, and fix the registry item URLs to match.
5. **README.** Add install and quick-start that mirror the landing page's build-upon blocks.

## Known limits to accept or fix first

- **Hero on phones (P2, recommended fix before Pages).**
  - At 390 px the hero's 4-machine ring hits the asserted phone limit: a task chip covers the commander label.
  - It is a first impression for phone visitors.
  - Fix options:
    - (a) 3 machines in the hero below the phone breakpoint. Cleared at 390, and a showcase-only change.
    - (b) The owner's SPEC call on whether a chip over a body counts as a clash.
- **Phone layout at 5 and 6 machines** is an asserted known limit in the library.
- **Post-v0.1, ADR 0006 rejected for now:** a generic agent card, picking and motion. Also P3 follow-ups: an SVZ-010 sub-agent task switch as `lease`, and a draw key for the `+N` count.
- **Not verified:**
  - a screen-reader pass;
  - pixel comparison with the design references;
  - frame-pacing measurements;
  - the hero reduced-motion path in a real browser;
  - Safari and Firefox (the browser pane is Chromium).

## Recommendation

Publish v0.1, in this order:

1. Hero phone fit, option (a).
2. Release brief: metadata, base path and README.
3. Owner: npm scope, then `npm publish` of the four packages.
4. Owner: the Pages visibility decision.

npm and Pages are independent: npm can ship from the private repo while the Pages decision waits.
