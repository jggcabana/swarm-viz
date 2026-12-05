# ADR 0003: Runtime owns the canvas; calm by default

Date: 2026-12-05. Status: accepted (commander, delegated). Reversible.

## Decision

- `createViz(host, sceneFactory, options): VizHandle` (contract: `packages/core/src/runtime/types.ts`). The runtime owns the canvas, the `WebGLRenderer`, device-pixel-ratio and resize handling (ResizeObserver), the frame loop, theme resolution, motion policy, pointer picking, accessible naming and disposal. A `VizScene` only lays out and draws.
- **Render on demand.** The loop runs while `scene.frame()` returns true, or while ambient motion is on and allowed. It stops otherwise and restarts on `push`, `setSnapshot`, resize, restyle or pointer events.
- **Frame cap:** `maxFps`, default 30, enforced by skipping rAF ticks.
- **Pause** when the host is offscreen (IntersectionObserver) or the document is hidden (`visibilitychange`). On resume, elapsed time is clamped so animations don't jump.
- **Motion:** `auto` resolves through `matchMedia('(prefers-reduced-motion: reduce)')` and tracks changes. Under `reduced`, scenes apply state instantly or with one short crossfade and run no ambient motion. Under `off`, the runtime renders once per change.
- **Theme:** tokens are read from CSS custom properties on the host (`--svz-ground`, `--svz-ink`, `--svz-ink-2`, `--svz-edge`, `--svz-state-running|success|warning|error|unknown`, `--svz-msg-work|question|status`). Each has a built-in fallback for light and dark (dark when `prefers-color-scheme: dark`). They are re-read on color-scheme change and on `refreshTheme()`.
- **Accessibility:** the canvas has `role="img"` and an `aria-label` from `scene.describe(snapshot)`, updated at most once a second. There is no live region; announcing a whole fleet's activity all day would be noise. Hosts keep their own text views.
- **No WebGL:** the runtime renders a text fallback (the `describe()` output) instead of throwing.
- **One WebGL context per component** in v0.1. Browsers cap contexts at about 16, which is documented. A shared renderer with scissor viewports is a seam only.
- **Testability:** the renderer is created through an injectable factory, so the runtime is unit-tested in jsdom with a fake renderer. Real rendering is smoke-tested in a browser.

## Rejected

- A continuous 60 fps loop: it burns power on a screen watched all day.
- A live region for announcements: noise.
- A shared renderer in v0.1: more complex, and premature before a dashboard needs more than a few views.

## Amendment 2026-12-05 (ADR 0005, owner decision: SVG-first)

- **What stands:** the runtime contract (calm loop, frame cap, offscreen and hidden pause, motion modes, theme tokens, dispose).
- **Renderer-neutral:** the runtime no longer hands every scene a `WebGLRenderer`. It owns a sized host element (`SceneContext.host`), and each scene creates its own surface inside it.
  - Fleet uses an `<svg>` plus an HTML overlay.
  - A future WebGL scene creates its own canvas, so the context-limit and shared-renderer notes apply only to such scenes.
  - The renderer-factory section is replaced by scenes owning their surface.
- **Accessibility:**
  - The runtime puts the `describe()` name on the host, still at most once a second and with no live region.
  - The scene sets the role: `role="group"` for Fleet, whose agents are focusable; `role="img"` for a non-interactive canvas.
- **Render-on-demand is narrower:**
  - The JS frame loop runs only while event motion is in flight.
  - Fleet's busy loop is CSS.
  - Theme colours apply as `var(--svz-*)`; JS reads only motion tokens.
- **three.js:** not a dependency in v0.1. It returns as an *optional* peer dependency (`peerDependenciesMeta`) in the same change that ships the first WebGL scene. Declaring it before any code imports it would be dead configuration.
- **SPEC §2:** its three.js mapping is unused for now.
