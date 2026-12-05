from lib import *
from sheet import *
from fleet import label_block

W, H = 1440, 1080


def anatomy():
    iso = Iso(440, 190, 80)
    s = []
    # road from the commander (off to the upper right)
    hx, hy = 4.0, -7.0
    a, b, (ux, uy) = road_geom(0, 0, hx, hy, 0.72, 0)  # a: at box edge (r0), toward hub
    # road: one dashed line, from inside the footprint out toward the hub
    e = (ux * 2.5, uy * 2.5)
    s.append(road(iso, 0, 0, e[0], e[1], 0.72, 0))
    ms, (w, d, h) = machine(iso, 0, 0, 'box', 'online')
    s.append(ms)
    s.append(agent(*iso.p(0.25, -0.15, h), 1.4, 'busy', provider='anthropic'))
    s.append(label_block(iso, 0, 0, w, d, 'den-tower', 'online', 'online'))
    # callouts, left column (end-anchored)
    L = 236
    s.append(callout(*iso.p(-0.4, -0.25, h), L, 62, 'top face', '--svz-face-top · agents + blip', side='left'))
    s.append(callout(*iso.p(-0.2, 0.72, h - 0.14), L, 120, 'lid rule', '1px --svz-edge-2', side='left'))
    s.append(callout(*iso.p(-0.45, 0.72, 0.3), L, 176, 'side faces', '--svz-face-left / -right', side='left'))
    s.append(callout(*iso.p(0.48, 0.72, h * 0.62), L, 232, 'state LED', 'online + stale only', side='left'))
    s.append(callout(405, 266, L, 290, 'label', 'name 11 · state line 10', side='left'))
    # right column
    R = 640
    s.append(callout(*iso.p(ux * 1.6, uy * 1.6), R, 96, 'road', '1.2px dashed, toward hub'))
    s.append(callout(*iso.p(0.72, 0.15, 0.42), R, 196, 'right face', 'vents on tower form'))
    return svgbox(''.join(s), 720, 330, 'Machine anatomy: top face, lid rule, side faces, state LED, label, road port')


def forms():
    cells = []
    spec = [('box', 'box', '1.44 × 1.44 × 0.95 u · default'),
            ('tower', 'tower', '1.2 × 1.2 × 1.75 u · vents'),
            ('mini', 'mini', '1.24 × 1.24 × 0.55 u'),
            ('slab', 'slab', '1.72 × 1.32 × 0.30 u · laptops')]
    for form, name, cap in spec:
        iso = Iso(78, 84, 32)
        ms, _ = machine(iso, 0, 0, form, 'online')
        cells.append(cell(svgbox(ms, 157, 110, f'{name} form'), name, [cap]))
    iso = Iso(92, 128, 28)
    hs, (hw, _, hh) = hub(iso)
    P = iso.p
    co = [callout(*P(0, 0, hh), 186, 22, 'beacon', 'top of the fleet'),
          callout(*P(0.12, 0.12, 1.4), 186, 58, 'lattice mast', 'thin rules, see-through'),
          callout(*P(-0.42, 0.3, 0.9), 186, 94, 'dishes', 'listening to every road'),
          callout(*P(0.6, 0.6, 0.2), 186, 130, 'stepped plinth', 'roads dock here')]
    cells.append(f'<div style="grid-column: span 2">{cell(svgbox(hs + "".join(co), 330, 166, "commander hub: plinth, lattice radio mast, dishes, beacon"), "commander hub", ["2.2 u plinth · 2.2 u mast · ~3 u tall"])}</div>')
    return (f'<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 16px">{"".join(cells)}</div>'
            f'<span class="cap">Form is identity only (prop <span style="color: var(--svz-ink)">form</span>). State never changes the silhouette.</span>')


def states():
    cells = []
    spec = [
        ('online', 'online', False, 'busy', False, 'online', ['faces solid · LED filled', '--svz-state-success', 'road: dashed line']),
        ('stale', 'stale', False, 'busy', True, 'stale · 6m', ['top face hatched · LED hollow', 'clock glyph · --svz-state-warning', 'road goes dotted; agents freeze']),
        ('offline', 'offline', False, 'offline', False, 'offline · 2h', ['faces hollow, edges dimmed', 'power glyph · --svz-state-error', 'road goes dotted; agents sit']),
        ('unknown', 'unknown', False, 'unknown', False, 'no data', ['dashed, hollow, no lid', '? glyph · --svz-state-unknown', 'never drawn as zero or idle']),
        ('simulated', 'online', True, 'busy', False, 'online', ['dotted side faces + tag', 'orthogonal to state:', 'any state can be simulated']),
    ]
    for name, st, sim, ast, stale, meta, lines in spec:
        iso = Iso(119, 96, 40)
        s = [road(iso, 2.4, -1.8, 0, 0, 0, 0.72, quiet=st in ('stale', 'offline', 'unknown'))]
        ms, (w, d, h) = machine(iso, 0, 0, 'box', st, sim=sim)
        s.append(ms)
        s.append(agent(*iso.p(0.15, 0.15, h), 1.0, ast, provider='unknown' if st == 'unknown' else 'anthropic', stale=stale, bob=ast == 'busy' and not stale))
        s.append(label_block(iso, 0, 0, w, d, name if name != 'simulated' else 'sim-01', st, meta))
        svg = f'<svg width="238" height="172" viewBox="0 0 238 172" role="img" aria-label="machine {name}" style="display: block; overflow: hidden">{"".join(s)}</svg>'
        cells.append(cell(svg, name, lines))
    return f'<div style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 24px">{"".join(cells)}</div>'


def build():
    right = code_chip('&lt;Machine\n  name="den-tower"\n  form="tower"\n  state="online"\n  simulated={false} /&gt;')
    body = f"""{sheet_head('Primitive 01', 'Machine', 'An isometric box on the ground plane. Structure stays neutral; only the state LED, the face texture and the label line carry meaning, and each state pairs its color with a glyph and a texture so it reads without color.', right)}
<div style="display: flex; gap: 24px">
{panel('Anatomy', anatomy(), 'flex: none; width: 760px')}
{panel('Forms', forms(), 'flex: 1')}
</div>
{panel('States', states(), note='each state = color + glyph + texture')}"""
    return sheet_page('Machine · anatomy', W, H, body)
