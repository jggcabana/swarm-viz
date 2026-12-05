# geometry/

The generator that produced every artboard on the design canvas. It is reference code: Python that writes SVG inside the canvas's `.dc.html` format. It is not part of the build and nothing imports it.

- `lib.py`: tokens, the isometric projection (`Iso.p`), and every primitive: `box`, `machine`, `hub` (plinth, lattice mast, dishes, beacon), `road`, `agent` (body, eyes per state, ears, carry, stale pose), `mark_tile`, `token`, `pending`, `chip`, `plus_badge`, `ack_check`.
- `fleet.py`: sample and density layouts, sub-agent cluster offsets, label blocks.
- `boards_docs.py`: the live preview's event keyframes (message, ack, heartbeat, lease) computed from geometry. The best timing reference.
- `boards_motion.py`: storyboard frames and timelines.
- `boards_*.py`, `sheet.py`, `gen.py`: one file per artboard.

To regenerate an artboard (Python 3.11+, standard library only):

```
python gen.py Main        # writes out/project/Main.dc.html
python gen.py Machine     # Machine, Agent, Parts, Motion, Docs, Tokens, FleetLight, FleetPhoneDark, FleetPhoneLight, FleetDensity
```

Coordinates: world `x, y` on the ground, `z` up, in iso units. `screenX = ox + (x - y)·S`, `screenY = oy + (x + y)·S/2 - z·S`. For three.js see SPEC.md §2 (orthographic camera, 45° azimuth, 30° elevation, z × 0.8165).
