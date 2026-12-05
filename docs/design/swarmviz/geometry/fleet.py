"""Fleet stage scenes: the sample fleet and the density fleet."""
import math
from lib import *

CLUSTER = [(-19, -4), (19, -4), (-35, -10)]   # sub-agent offsets (px at k=1) around the controller feet
PLUS_AT = (34, -13)


def label_block(iso, x, y, w, d, name, state, meta, k=1.0, small=False):
    fx, fy = iso.p(x + w, y + d, 0)
    s = []
    ny = fy + (16 if small else 19) * k
    if small:
        # glyph + name on one line
        tw = len(name) * 6.0
        x0 = fx - (tw + 12) / 2
        s.append(f'<g class="m-{state}">{machine_glyph(state, x0 + 4, ny - 3.5)}</g>')
        s.append(f'<text class="v-name-s" x="{f(x0 + 12)}" y="{f(ny)}">{name}</text>')
        if meta:
            mw = len(meta) * 6.0
            s.append(f'<g class="m-{state}"><text class="v-meta-s" x="{f(fx - mw / 2)}" y="{f(ny + 13)}">{meta}</text></g>')
        return ''.join(s)
    s.append(f'<text class="v-name" x="{f(fx)}" y="{f(ny)}">{name}</text>')
    if meta:
        tw = len(meta) * 6.0
        x0 = fx - (tw + 13) / 2
        s.append(f'<g class="m-{state}">{machine_glyph(state, x0 + 4, ny + 10.5)}'
                 f'<text class="{"v-meta" if state == "hub" else "v-meta-s"}" x="{f(x0 + 13)}" y="{f(ny + 14)}">{meta}</text></g>')
    return ''.join(s)


def cluster(cx, cy, subs, k, extra=0, unk_extra=False, mset='logo', provider='anthropic'):
    """sub-agents around a controller standing at (cx, cy). subs: list of (state, stale)."""
    out = []
    for i, (st, stl) in enumerate(subs[:3]):
        ox, oy = CLUSTER[i]
        out.append(agent(cx + ox * k, cy + oy * k, k * 0.62, st, sub=True, stale=stl, mset=mset, facing=1))
    if extra:
        out.append(plus_badge(cx + PLUS_AT[0] * k, cy + PLUS_AT[1] * k, f'+{extra}'))
    if unk_extra:
        out.append(plus_badge(cx + PLUS_AT[0] * k, cy + PLUS_AT[1] * k, '+?', unk=True))
    return ''.join(out)


# ------------------------------------------------------------------ sample fleet
SAMPLE_DESKTOP = dict(attic=(-6.5, -4.5), shelf=(-2.5, 6.5), den=(6.5, -2.5))
SAMPLE_PHONE = dict(attic=(-6.6, -4.2), shelf=(1.5, 6.0), den=(6.0, 1.5))


def sample_fleet(iso, pos, k=1.0, mset='logo', show_chip=True, walker_t=0.44, dot_box=None, events=False, hub_meta='hub · 3 roads'):
    """returns svg body and anchor points"""
    A = {}
    s = []
    if dot_box:
        s.append(iso.dots(*dot_box))
    hx, hy = 0, 0
    HUB_R = 1.1
    mdefs = {
        'attic': dict(name='attic-laptop', form='slab', state='stale', meta='stale · 6m'),
        'shelf': dict(name='shelf-mini', form='mini', state='online', meta='online'),
        'den': dict(name='den-tower', form='tower', state='online', meta='online'),
    }
    # roads
    for mid, (mx, my) in pos.items():
        w = FORMS[mdefs[mid]['form']][0]
        s.append(road(iso, hx, hy, mx, my, HUB_R, w, quiet=mdefs[mid]['state'] == 'stale'))
    # walker geometry: shelf -> hub
    sx_, sy_ = pos['shelf']
    a, b, (ux, uy) = road_geom(hx, hy, sx_, sy_, HUB_R, FORMS['mini'][0])
    wx, wy = b[0] + (a[0] - b[0]) * walker_t, b[1] + (a[1] - b[1]) * walker_t
    W = iso.p(wx, wy)
    B = iso.p(*b)
    Hs = iso.p(*a)
    A['walker'] = W
    A['road_shelf'] = (B, Hs)
    facing = 1 if Hs[0] >= B[0] else -1

    order = sorted(['hub'] + list(pos.keys()), key=lambda m: (0 if m == 'hub' else sum(pos[m])))
    labels = []
    for mid in order:
        if mid == 'hub':
            hs, (hw, hd, hh) = hub(iso, hx, hy)
            s.append(hs)
            labels.append(label_block(iso, hx, hy, hw, hd, 'commander', 'hub', hub_meta, k))
            A['hub_top'] = iso.p(hx, hy, hh)
            continue
        mx, my = pos[mid]
        md = mdefs[mid]
        ms, (w, d, h) = machine(iso, mx, my, md['form'], md['state'])
        s.append(ms)
        top = iso.p(mx + 0.16, my + 0.16, h)
        A[mid + '_top'] = top
        cx, cy = top
        if mid == 'den':
            s.append(cluster(cx, cy, [('busy', False), ('stalled', False), ('busy', False)], k))
            s.append(agent(cx, cy, k, 'busy', provider='anthropic', mset=mset, sel=True))
            s.append(pending(cx, cy, k, ['work']))
            A['den_ctrl'] = (cx, cy)
            if show_chip:
                s.append(f'<path class="v-lead" d="M{f(cx)} {f(cy - 30 * k)} V{f(cy - 37 * k)}"></path>')
                s.append(chip('PAN-101', cx, cy - 44.5 * k, 'lease', scale=k))
        elif mid == 'shelf':
            s.append(cluster(cx - 2 * k, cy - 2 * k, [('idle', False), ('idle', False)], k))
            A['shelf_ctrl_home'] = (cx, cy)
        elif mid == 'attic':
            s.append(agent(cx, cy, k, 'exhausted', provider='google', mset=mset, stale=True, bob=False))
            A['attic_ctrl'] = (cx, cy)
        labels.append(label_block(iso, mx, my, w, d, md['name'], md['state'], md['meta'], k))
    # walker trail + walker (shelf controller mid-crawl, carrying a QUESTION to the hub)
    s.append(f'<path class="v-trail" d="M{f(B[0])} {f(B[1])} L{f(W[0])} {f(W[1])}"></path>')
    s.append(agent(W[0], W[1], k, 'busy', provider='openai', mset=mset, carry='question', facing=facing, bob=False))
    s.extend(labels)
    return ''.join(s), A


# ------------------------------------------------------------------ density fleet
DENSITY = [
    # name, form, state, sim, ctrl_state, provider, subs(list of states), pending messages at the controller
    ('den-tower', 'tower', 'online', False, 'busy', 'anthropic', ['busy', 'stalled', 'busy', 'busy'], ['work']),
    ('garage-01', 'box', 'online', False, 'busy', 'anthropic', ['busy'] * 6 + ['idle', 'idle'], []),
    ('studio-mac', 'mini', 'online', False, 'busy', 'openai', ['busy', 'busy', 'idle', 'busy', 'busy', 'idle'], []),
    ('closet-nuc', 'mini', 'offline', False, 'offline', 'google', [], []),
    ('basement-gpu', 'tower', 'online', False, 'busy', 'anthropic', ['busy', 'busy', 'failed', 'busy', 'busy', 'busy', 'idle'], ['work', 'question', 'work', 'status', 'work']),
    ('sim-01', 'box', 'online', True, 'busy', 'deepseek', ['busy', 'busy', 'busy', 'idle', 'busy', 'busy'], []),
    ('shelf-mini', 'mini', 'online', False, 'busy', 'qwen', ['idle', 'idle', 'busy'], []),
    ('porch-pi', 'mini', 'unknown', False, 'unknown', 'unknown', None, []),
    ('office-ws', 'box', 'online', False, 'blocked', 'deepseek', ['busy', 'idle', 'busy', 'busy', 'idle'], ['question']),
    ('attic-laptop', 'slab', 'stale', False, 'exhausted', 'google', [], []),
    ('sim-02', 'box', 'online', True, 'paused', 'anthropic', ['paused', 'paused', 'failed', 'paused', 'paused'], []),
    ('garage-02', 'box', 'online', False, 'approval', 'qwen', ['busy', 'idle', 'idle', 'busy'], ['status']),
]


def density_fleet(iso, R=10.0, k=0.8, dot_box=None, mset='logo'):
    s = []
    if dot_box:
        s.append(iso.dots(*dot_box))
    n = len(DENSITY)
    pos = []
    for i in range(n):
        t = math.radians(-45 + 15 + i * 360 / n)   # start near the front-right, go around
        pos.append((R * math.cos(t), R * math.sin(t)))
    HUB_R = 1.1
    sc = 0.82
    for i, m in enumerate(DENSITY):
        w = FORMS[m[1]][0] * sc
        s.append(road(iso, 0, 0, pos[i][0], pos[i][1], HUB_R, w, rw=0.24, quiet=m[2] in ('stale', 'offline', 'unknown')))
    items = [('hub', None)] + list(enumerate(DENSITY))
    items.sort(key=lambda it: 0 if it[0] == 'hub' else sum(pos[it[0]]))
    labels = []
    stats = dict(agents=0, pending=0, sim=0)
    for key, m in items:
        if key == 'hub':
            hs, (hw, hd, hh) = hub(iso, 0, 0)
            s.append(hs)
            labels.append(label_block(iso, 0, 0, hw, hd, 'commander', 'hub', 'hub · 12 roads', 1))
            continue
        i = key
        name, form, mstate, sim, cst, prov, subs, toks = m
        mx, my = pos[i]
        unk = subs is None
        ms, (w, d, h) = machine(iso, mx, my, form, mstate, sim=sim, scale=sc)
        s.append(ms)
        cx, cy = iso.p(mx + 0.12, my + 0.12, h)
        sub_list = [] if unk else [(st, mstate == 'stale') for st in subs]
        extra = 0 if unk else max(0, len(subs) - 3)
        s.append(cluster(cx, cy, sub_list, k, extra=extra, unk_extra=unk))
        if i != 2:   # studio-mac's controller is out on the road
            s.append(agent(cx, cy, k, cst, provider=prov, mset=mset, stale=mstate == 'stale',
                           bob=(cst == 'busy' and mstate != 'stale')))
            s.append(pending(cx, cy, k, toks))
        stats['agents'] += 1 + (0 if unk else len(subs))
        stats['pending'] += len(toks)
        stats['sim'] += 1 if sim else 0
        meta = {'online': '', 'stale': 'stale · 6m', 'offline': 'offline · 2h', 'unknown': 'no data'}[mstate]
        labels.append(label_block(iso, mx, my, w, d, name, mstate, meta, 1, small=True))
    # one message in flight: studio-mac controller carrying a STATUS through the hub (WORK is never delivered to the Commander)
    i = 2
    a, b, (ux, uy) = road_geom(0, 0, pos[i][0], pos[i][1], HUB_R, FORMS['mini'][0] * sc)
    t = 0.55
    wx, wy = b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t
    W, B = iso.p(wx, wy), iso.p(*b)
    s.append(f'<path class="v-trail" d="M{f(B[0])} {f(B[1])} L{f(W[0])} {f(W[1])}"></path>')
    s.append(agent(W[0], W[1], k, 'busy', provider='openai', mset=mset, carry='status', facing=1 if iso.p(*a)[0] > B[0] else -1, bob=False))
    # one task chip in flight: hub -> garage-01
    i = 1
    a, b, _ = road_geom(0, 0, pos[i][0], pos[i][1], HUB_R, FORMS['box'][0] * sc)
    t = 0.4
    cxw, cyw = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    C = iso.p(cxw, cyw, 0.35)
    s.append(chip('PAN-214', C[0], C[1], 'lease', scale=0.9))
    s.extend(labels)
    return ''.join(s), stats, pos
