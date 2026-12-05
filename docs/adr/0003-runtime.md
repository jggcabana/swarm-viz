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

The runtime owns an `<svg>` root and an HTML overlay, not a `WebGLRenderer`. The context-limit, shared-renderer and renderer-factory sections no longer apply, and the no-WebGL fallback is moot. Render-on-demand is narrowed further: the JS frame loop runs only while event motion is in flight, and the busy loop is CSS. The frame cap, offscreen and hidden pause, motion modes, accessible naming (no live region), theme tokens and dispose rules stand. Theme colours are applied as `var(--svz-*)` directly; JS reads only motion tokens.
