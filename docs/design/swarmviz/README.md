# SwarmViz design handoff

The visual language for SwarmViz, starting with the Fleet visualization (MVP). Designed on a Claude design canvas on 2026-12-05; this folder is the copy agents build from.

| Path | What it is | Use it to |
|---|---|---|
| `SPEC.md` | The written spec: states, geometry, motion timings, accessibility, and gaps against the repo contracts | Build. This is the source of truth. |
| `tokens.css` | Every `--svz-*` custom property, both themes, with contrast ratios | Import as is; read values from here, never from screenshots |
| `geometry/` | The Python script that drew every artboard (isometric projection, box and mast shapes, creature coordinates, eye paths, mark glyphs, keyframes) | Port exact shapes and numbers into `layout.ts` / scenes |
| `reference/` | The canvas artboards as saved (`.dc.html`, the canvas's own template format) plus `canvas.json` | Look only. Not components, not to be copied |

Canvas (needs the owner's claude.ai sign-in): https://claude.ai/code/artifact/b39c22df-9d87-44a9-a120-5c2457d4aebe

## For agents implementing

1. Read `SPEC.md` §1 and §15 first. §15 lists where this design needs contract changes (ThemeTokens, SwarmAgent fields). Those are commander-owned: don't change the contracts inside a brief that doesn't list them.
2. Take values from `tokens.css` and `SPEC.md`. When a number is missing, take it from `geometry/lib.py` rather than guessing.
3. Keep the repo rules from `AGENTS.md`: never invent activity, unknown stays unknown, pure `layout.ts`, dispose everything.
4. To check a component, compare a screenshot with the matching artboard on the canvas or in `reference/`.

Suggested brief order: tokens and theme resolution → iso projection and layout → Machine and Commander hub → Agent (states, eyes, marks, cluster, pending) → Fleet scene → event motion and reduced motion → showcase docs page.
