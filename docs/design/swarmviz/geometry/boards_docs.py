from lib import *
from fleet import *
from boards_fleet import logo_svg, mini_svg

W, H = 1440, 2240
PV_W, PV_H = 800, 430

# ------------------------------------------------------------------ preview scene with replayable events
EASE_TRAVEL = 'cubic-bezier(.45,0,.25,1)'
EASE_SETTLE = 'cubic-bezier(.22,.8,.3,1)'
EASE_FADE = 'cubic-bezier(.4,0,1,1)'


def preview_scene():
    iso = Iso(400, 272, 30)
    pos = dict(attic=(-6.5, -4.5), shelf=(-2.5, 6.5), den=(6.5, -2.5))
    mdefs = {'attic': ('attic-laptop', 'slab', 'stale', 'stale · 6m'),
             'shelf': ('shelf-mini', 'mini', 'online', 'online'),
             'den': ('den-tower', 'tower', 'online', 'online')}
    HUB_R = 1.1
    s = [iso.dots(0, 0, PV_W, PV_H)]
    for mid, (mx, my) in pos.items():
        s.append(road(iso, 0, 0, mx, my, HUB_R, FORMS[mdefs[mid][1]][0], quiet=mdefs[mid][2] == 'stale'))
    A = {}
    order = sorted(['hub'] + list(pos), key=lambda m: 0 if m == 'hub' else sum(pos[m]))
    labels = []
    for mid in order:
        if mid == 'hub':
            hs, (hw, hd, hh) = hub(iso)
            s.append(hs)
            A['hub_top'] = iso.p(0, 0, hh)
            labels.append(label_block(iso, 0, 0, hw, hd, 'commander', 'hub', 'hub · 3 roads'))
            continue
        name, form, st, meta = mdefs[mid]
        mx, my = pos[mid]
        w = FORMS[form][0]
        ms, (w, d, h) = machine(iso, mx, my, form, st)
        s.append(ms)
        top = iso.p(mx + 0.16, my + 0.16, h)
        cx, cy = top
        if mid == 'den':
            s.append(cluster(cx, cy, [('busy', False), ('stalled', False), ('busy', False)], 1.0, mset='all'))
            s.append(agent(cx, cy, 1.0, 'busy', provider='anthropic', mset='all'))
            # pending messages at the controller's feet, as animatable layers (no inbox)
            x0, x1, yy = cx + PEND[0][0], cx + PEND[1][0], cy + PEND[0][1]
            s.append(f'<g class="w-tk0">{token("work", x0, yy, 7)}<g class="w-ack">{ack_check(x0 + 5, yy - 4, 3.4)}</g></g>'
                     f'<g class="w-tk1"><g class="w-drop">{token("question", x1, yy, 7)}</g></g>')
            s.append(f'<path class="v-lead" d="M{f(cx)} {f(cy - 30)} V{f(cy - 37)}"></path>' + chip('PAN-101', cx, cy - 44.5, 'lease'))
            bx, by, rx, ry = iso.ell(mx, my, h, 0.55)
            s.append(f'<ellipse class="v-blip w-blip" cx="{f(bx)}" cy="{f(by)}" rx="{f(rx)}" ry="{f(ry)}"></ellipse>')
            A['den_end'] = road_geom(0, 0, mx, my, HUB_R, w)
        elif mid == 'shelf':
            s.append(cluster(cx - 2, cy - 2, [('idle', False), ('idle', False)], 1.0, mset='all'))
            s.append(f'<g class="w-home">{agent(cx, cy, 1.0, "busy", provider="openai", mset="all")}</g>')
            A['shelf_home'] = (cx, cy)
            A['shelf_end'] = road_geom(0, 0, mx, my, HUB_R, w)
        else:
            s.append(agent(cx, cy, 1.0, 'exhausted', provider='google', mset='all', stale=True, bob=False))
        labels.append(label_block(iso, mx, my, w, d, name, st, meta))
    # walker (two facings) at local origin; moved by keyframes
    walker = (f'<g class="w-walker"><g class="w-face-r">{agent(0, 0, 1.0, "busy", provider="openai", mset="all", carry="question", facing=1, bob=False)}</g>'
              f'<g class="w-face-l">{agent(0, 0, 1.0, "busy", provider="openai", mset="all", facing=-1, bob=False)}</g></g>')
    # lease chip (PAN-102) at local origin; moved by keyframes
    lease = (f'<g class="w-chip">{chip("PAN-102", 0, 0, "lease")}<g class="w-chip-done">{chip("PAN-102", 0, 0, "done")}</g></g>')
    s.append(walker)
    s.append(lease)
    s.extend(labels)

    # ---- keyframes from geometry
    a_s, b_s, _ = A['shelf_end']
    a_d, b_d, _ = A['den_end']
    P = lambda w_: iso.p(*w_)
    home = A['shelf_home']
    pts_ = [home, P(b_s), P(a_s), P(a_d), P(b_d), P(b_d), P(a_d), P(a_s), P(b_s), home]
    times = [0, 200, 840, 960, 1600, 1780, 2210, 2330, 2760, 2960]
    eases = [EASE_SETTLE, EASE_TRAVEL, 'linear', EASE_TRAVEL, 'linear', EASE_TRAVEL, 'linear', EASE_TRAVEL, EASE_SETTLE, 'linear']
    T = 2960
    css = []
    for v in ('a', 'b'):
        kf = []
        for (x, y), t, e in zip(pts_, times, eases):
            pc = t / T * 100
            if t == T:
                kf.append(f'99.9% {{ transform: translate({f(x)}px, {f(y)}px); opacity: 1 }} 100% {{ transform: translate({f(x)}px, {f(y)}px); opacity: 0 }}')
            else:
                kf.append(f'{pc:.2f}% {{ transform: translate({f(x)}px, {f(y)}px); opacity: 1; animation-timing-function: {e} }}')
        css.append(f'@keyframes svz-walk-{v} {{ {" ".join(kf)} }}')
        css.append(f'@keyframes svz-face-r-{v} {{ 0%, 57% {{ opacity: 1 }} 57.1%, 100% {{ opacity: 0 }} }}')
        css.append(f'@keyframes svz-face-l-{v} {{ 0%, 57% {{ opacity: 0 }} 57.1%, 100% {{ opacity: 1 }} }}')
        css.append(f'@keyframes svz-home-{v} {{ 0% {{ opacity: 1 }} 0.1%, 99.9% {{ opacity: 0 }} 100% {{ opacity: 1 }} }}')
        css.append(f'@keyframes svz-drop-{v} {{ 0%, 54% {{ opacity: 0; transform: translateY(-9px) }} 55% {{ opacity: 1; transform: translateY(-9px); animation-timing-function: {EASE_SETTLE} }} 60.1%, 100% {{ opacity: 1; transform: translateY(0) }} }}')
        # ack: check 0-160, hold -560, fade -880, settle -1120
        css.append(f'@keyframes svz-ackchk-{v} {{ 0% {{ opacity: 0; transform: scale(.6) }} 14.3%, 100% {{ opacity: 1; transform: scale(1) }} }}')
        css.append(f'@keyframes svz-ackout-{v} {{ 0%, 50% {{ opacity: 1; animation-timing-function: {EASE_FADE} }} 78.6%, 100% {{ opacity: 0 }} }}')
        css.append(f'@keyframes svz-shift-{v} {{ 0%, 78.6% {{ transform: translate(0, 0); animation-timing-function: {EASE_SETTLE} }} 100% {{ transform: translate(-9px, 0) }} }}')
        css.append(f'@keyframes svz-blip-{v} {{ 0% {{ opacity: .6; transform: scale(.45) }} 100% {{ opacity: 0; transform: scale(1) }} }}')
        # xfades for reduced motion
        css.append(f'@keyframes svz-xin-{v} {{ 0% {{ opacity: 0 }} 100% {{ opacity: 1 }} }}')
        css.append(f'@keyframes svz-xout-{v} {{ 0% {{ opacity: 1 }} 100% {{ opacity: 0 }} }}')
        css.append(f'@keyframes svz-jump-{v} {{ 0%, 100% {{ transform: translate(-9px, 0) }} }}')
    # lease: appear 160, travel 700, settle 240, hold 600, resolve 160, settle 240 = 2100
    hx, hy = A['hub_top']
    c0 = (hx, hy - 24)
    c1 = (home[0], home[1] - 50)
    c2 = (home[0], home[1] - 44.5)
    c3 = (home[0], home[1] - 41)
    LT = 2100
    pc = lambda t: f'{t / LT * 100:.2f}%'
    for v in ('a', 'b'):
        css.append(f'@keyframes svz-chip-{v} {{ 0% {{ opacity: 0; transform: translate({f(c0[0])}px, {f(c0[1])}px) }} '
                   f'{pc(160)} {{ opacity: 1; transform: translate({f(c0[0])}px, {f(c0[1])}px); animation-timing-function: {EASE_TRAVEL} }} '
                   f'{pc(860)} {{ opacity: 1; transform: translate({f(c1[0])}px, {f(c1[1])}px); animation-timing-function: {EASE_SETTLE} }} '
                   f'{pc(1100)} {{ opacity: 1; transform: translate({f(c2[0])}px, {f(c2[1])}px) }} '
                   f'{pc(1860)} {{ opacity: 1; transform: translate({f(c2[0])}px, {f(c2[1])}px); animation-timing-function: {EASE_SETTLE} }} '
                   f'100% {{ opacity: 1; transform: translate({f(c3[0])}px, {f(c3[1])}px) }} }}')
        css.append(f'@keyframes svz-chipdone-{v} {{ 0%, {pc(1700)} {{ opacity: 0 }} {pc(1860)}, 100% {{ opacity: 1 }} }}')
        css.append(f'@keyframes svz-chipx-{v} {{ 0% {{ opacity: 0; transform: translate({f(c2[0])}px, {f(c2[1])}px) }} 100% {{ opacity: 1; transform: translate({f(c2[0])}px, {f(c2[1])}px) }} }}')
        css.append(f'@keyframes svz-chipdonex-{v} {{ 0%, 52.4% {{ opacity: 0 }} 60%, 100% {{ opacity: 1 }} }}')
    rules = f"""
.d-preview .w-walker, .d-preview .w-chip, .d-preview .w-drop, .d-preview .w-ack, .d-preview .w-blip, .d-preview .w-chip-done {{ opacity: 0; }}
.d-preview .w-ack, .d-preview .w-blip {{ transform-box: fill-box; transform-origin: center; }}
.ev-msg-a .w-walker {{ animation: svz-walk-a 2960ms both; }} .ev-msg-b .w-walker {{ animation: svz-walk-b 2960ms both; }}
.ev-msg-a .w-face-r {{ animation: svz-face-r-a 2960ms both; }} .ev-msg-b .w-face-r {{ animation: svz-face-r-b 2960ms both; }}
.ev-msg-a .w-face-l {{ animation: svz-face-l-a 2960ms both; }} .ev-msg-b .w-face-l {{ animation: svz-face-l-b 2960ms both; }}
.ev-msg-a .w-home {{ animation: svz-home-a 2960ms both; }} .ev-msg-b .w-home {{ animation: svz-home-b 2960ms both; }}
.ev-msg-a .w-drop {{ animation: svz-drop-a 2960ms both; }} .ev-msg-b .w-drop {{ animation: svz-drop-b 2960ms both; }}
.ev-ack-a .w-ack {{ animation: svz-ackchk-a 1120ms {EASE_SETTLE} both; }} .ev-ack-b .w-ack {{ animation: svz-ackchk-b 1120ms {EASE_SETTLE} both; }}
.ev-ack-a .w-tk0 {{ animation: svz-ackout-a 1120ms both; }} .ev-ack-b .w-tk0 {{ animation: svz-ackout-b 1120ms both; }}
.ev-ack-a .w-tk1 {{ animation: svz-shift-a 1120ms both; }} .ev-ack-b .w-tk1 {{ animation: svz-shift-b 1120ms both; }}
.ev-hb-a .w-blip {{ animation: svz-blip-a 600ms {EASE_SETTLE} both; }} .ev-hb-b .w-blip {{ animation: svz-blip-b 600ms {EASE_SETTLE} both; }}
.ev-lease-a .w-chip {{ animation: svz-chip-a 2100ms both; }} .ev-lease-b .w-chip {{ animation: svz-chip-b 2100ms both; }}
.ev-lease-a .w-chip-done {{ animation: svz-chipdone-a 2100ms both; }} .ev-lease-b .w-chip-done {{ animation: svz-chipdone-b 2100ms both; }}
/* reduced motion: no travel, one 160ms crossfade per event */
.svz-reduced .d-preview .w-walker, .svz-reduced .d-preview .w-face-r, .svz-reduced .d-preview .w-face-l, .svz-reduced .d-preview .w-home, .svz-reduced .d-preview .w-blip {{ animation: none; }}
.svz-reduced .ev-msg-a .w-drop {{ animation: svz-xin-a 160ms both; }} .svz-reduced .ev-msg-b .w-drop {{ animation: svz-xin-b 160ms both; }}
.svz-reduced .ev-ack-a .w-ack {{ animation: none; opacity: 0; }} .svz-reduced .ev-ack-b .w-ack {{ animation: none; opacity: 0; }}
.svz-reduced .ev-ack-a .w-tk0 {{ animation: svz-xout-a 160ms both; }} .svz-reduced .ev-ack-b .w-tk0 {{ animation: svz-xout-b 160ms both; }}
.svz-reduced .ev-ack-a .w-tk1 {{ animation: svz-jump-a 1ms both; }} .svz-reduced .ev-ack-b .w-tk1 {{ animation: svz-jump-b 1ms both; }}
.svz-reduced .ev-lease-a .w-chip {{ animation: svz-chipx-a 160ms both; }} .svz-reduced .ev-lease-b .w-chip {{ animation: svz-chipx-b 160ms both; }}
.svz-reduced .ev-lease-a .w-chip-done {{ animation: svz-chipdonex-a 2100ms both; }} .svz-reduced .ev-lease-b .w-chip-done {{ animation: svz-chipdonex-b 2100ms both; }}
@media (prefers-reduced-motion: reduce) {{ .d-preview .w-walker, .d-preview .w-blip {{ animation: none !important; }} }}
"""
    return ''.join(s), '\n'.join(css) + rules


DOCS_CSS = """
.d-wrap { max-width: 1400px; margin: 0 auto; padding: 0 32px; }
.d-top { border-bottom: 1px solid var(--svz-edge); }
.d-top .d-wrap { min-height: 56px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 28px; }
.d-nav { display: flex; flex-wrap: wrap; gap: 4px 20px; font-size: 14px; }
.d-nav a { color: var(--svz-ink-2); text-decoration: none; } .d-nav a:hover { color: var(--svz-ink); }
.d-nav a.on { color: var(--svz-ink); }
.d-search { display: flex; align-items: center; gap: 10px; height: 36px; min-width: 240px; padding: 0 10px; border: 1px solid var(--svz-edge-2); border-radius: 2px; color: var(--svz-ink-2); font-size: 13px; background: var(--svz-ground-2); }
.d-search input { flex: 1; min-width: 0; background: transparent; border: 0; outline: none; color: var(--svz-ink); font: inherit; }
.d-kbd { font-family: var(--svz-font-mono); font-size: 11px; border: 1px solid var(--svz-edge-2); border-radius: 2px; padding: 1px 5px; color: var(--svz-ink-2); }
.d-body { display: flex; flex-wrap: wrap; gap: 48px; padding-top: 32px; padding-bottom: 64px; }
.d-side { flex: 1 1 200px; max-width: 220px; display: flex; flex-direction: column; gap: 22px; font-size: 14px; }
.d-side h4 { margin: 0 0 8px; font-size: 13px; font-weight: 600; }
.d-side a { display: block; color: var(--svz-ink-2); text-decoration: none; padding: 5px 0; }
.d-side a:hover { color: var(--svz-ink); }
.d-side a.on { color: var(--svz-ink); font-weight: 500; }
.d-main { flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 0; }
.d-toc { flex: 1 1 160px; max-width: 200px; display: flex; flex-direction: column; gap: 8px; font-size: 13px; }
.d-toc a { color: var(--svz-ink-2); text-decoration: none; padding: 3px 0; } .d-toc a:hover { color: var(--svz-ink); }
.d-crumb { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--svz-ink-2); }
.d-main h1 { margin: 12px 0 10px; font-size: 32px; font-weight: 600; letter-spacing: -.02em; }
.d-main h2 { margin: 56px 0 14px; padding-bottom: 10px; font-size: 22px; font-weight: 600; letter-spacing: -.01em; border-bottom: 1px solid var(--svz-edge); scroll-margin-top: 16px; }
.d-lead { margin: 0; font-size: 16px; line-height: 1.6; color: var(--svz-ink-2); max-width: 680px; text-wrap: pretty; }
.d-main p, .d-main li { font-size: 14px; line-height: 1.7; color: var(--svz-ink); }
.d-main ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; }
.d-bar { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px 24px; margin-top: 28px; }
.d-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--svz-edge); }
.d-tabs button { height: 44px; padding: 0 14px; background: transparent; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; color: var(--svz-ink-2); font: 500 14px var(--svz-font-sans); cursor: pointer; }
.d-tabs button.on { color: var(--svz-ink); border-bottom-color: var(--svz-ink); }
.d-ctl { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
.d-ctl-g { display: flex; align-items: center; gap: 8px; }
.d-ctl-g > span { font-family: var(--svz-font-mono); font-size: 11px; color: var(--svz-ink-2); }
.seg { display: inline-flex; border: 1px solid var(--svz-edge-2); border-radius: 2px; overflow: hidden; }
.seg button { height: 44px; min-width: 44px; padding: 0 12px; background: transparent; border: 0; color: var(--svz-ink-2); font: 500 12px var(--svz-font-mono); cursor: pointer; }
.seg button + button { border-left: 1px solid var(--svz-edge-2); }
.seg button.on { background: var(--svz-ground-2); color: var(--svz-ink); box-shadow: inset 0 -2px 0 var(--svz-ink); }
.d-frame { border: 1px solid var(--svz-edge-2); border-top: 0; border-radius: 0 0 2px 2px; background: var(--svz-ground); }
.d-preview > svg { display: block; width: 100%; height: auto; }
.d-replay { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 16px 16px; border-top: 1px solid var(--svz-edge); }
.d-replay > span { font-family: var(--svz-font-mono); font-size: 11px; color: var(--svz-ink-2); margin-right: 6px; }
.d-btn { height: 44px; padding: 0 14px; display: inline-flex; align-items: center; gap: 8px; background: transparent; border: 1px solid var(--svz-edge-2); border-radius: 2px; color: var(--svz-ink); font: 500 12px var(--svz-font-mono); cursor: pointer; }
.d-btn:hover { background: var(--svz-ground-2); }
.d-code { margin: 0; padding: 18px 20px; overflow-x: auto; font: 13px/1.7 var(--svz-font-mono); color: var(--svz-ink); background: var(--svz-ground-2); border: 1px solid var(--svz-edge); border-radius: 2px; white-space: pre; }
.d-code .c { color: var(--svz-ink-2); }
.d-code .k { color: var(--svz-ink-2); }
.d-frame .d-code { border: 0; border-radius: 0; min-height: 300px; }
.d-tablewrap { overflow-x: auto; border: 1px solid var(--svz-edge); border-radius: 2px; }
.d-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.d-table th { text-align: left; font-weight: 500; color: var(--svz-ink-2); padding: 10px 14px; border-bottom: 1px solid var(--svz-edge); background: var(--svz-ground-2); white-space: nowrap; }
.d-table td { padding: 10px 14px; border-bottom: 1px solid var(--svz-edge); vertical-align: top; line-height: 1.5; }
.d-table tr:last-child td { border-bottom: 0; }
.d-table td code, .d-main p code, .d-main li code { font-family: var(--svz-font-mono); font-size: 12px; background: var(--svz-ground-2); border: 1px solid var(--svz-edge); border-radius: 2px; padding: 1px 5px; white-space: nowrap; }
.d-table td.m { font-family: var(--svz-font-mono); font-size: 12px; color: var(--svz-ink-2); }
.d-foot { border-top: 1px solid var(--svz-edge); }
.d-foot .d-wrap { min-height: 64px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; color: var(--svz-ink-2); }
@media (max-width: 960px) { .d-side, .d-toc { display: none; } .d-wrap { padding: 0 16px; } .d-search { min-width: 0; flex: 1 1 100%; } }
"""


def seg(label, items):
    btns = ''.join(f'<button type="button" class="{{{{{cls}}}}}" aria-pressed="{{{{{pr}}}}}" onClick="{{{{{h}}}}}">{t}</button>' for t, cls, pr, h in items)
    return f'<div class="d-ctl-g"><span>{label}</span><div class="seg" role="group" aria-label="{label}">{btns}</div></div>'


PROPS = [
    ('snapshot', 'FleetSnapshot', '—', 'Machines, agents, pending messages and leases, as last reported.'),
    ('events', 'AsyncIterable&lt;FleetEvent&gt;', '—', 'Live events. Only an event starts motion; a snapshot alone never animates.'),
    ('theme', '"dark" | "light" | "system"', '"dark"', 'Switches the <code>--svz-*</code> color tokens.'),
    ('motion', '"full" | "reduced" | "system"', '"system"', '<code>system</code> follows prefers-reduced-motion. Reduced: one 160ms crossfade per event.'),
    ('markSet', '"logo" | "ascii" | "monogram"', '"logo"', 'Which identity mark fills each agent’s mark slot.'),
    ('renderMark', '(provider: string) =&gt; ReactNode', '—', 'Fill the 11 × 11 slot yourself, e.g. with marks you are licensed to use.'),
    ('staleAfterMs', 'number', '30000', 'Heartbeat age after which a machine hatches and its agents freeze into the stale pose.'),
    ('pendingCap', 'number', '2', 'Pending messages drawn at a controller’s feet before <code>+N</code>. There is no inbox.'),
    ('subAgentCap', 'number', '3', 'Sub-agents drawn per controller before <code>+N</code>.'),
    ('ambientDrift', 'boolean', 'false', 'Slow decorative drift of the ground grid (90s). Off in reduced motion.'),
    ('selectedAgentId', 'string | null', '—', 'Controlled selection. Shows the agent card (bottom sheet on phones).'),
    ('onSelectAgent', '(id: string | null) =&gt; void', '—', 'Click, tap or Enter on an agent.'),
]

EVENTS = [
    ('message.sent', '1 · Message', 'carry along the roads, land at the target agent’s feet · 2960ms', 'token crossfades in at the target agent'),
    ('message.acked', '2 · Acknowledgement', 'check, hold, fade, next slides in · 1120ms', 'token crossfades out'),
    ('machine.heartbeat', '3 · Heartbeat', 'one ring on the box top · 600ms', 'no ring; seen-time updates'),
    ('task.leased / completed / failed', '4 · Task lease', 'chip travels 700ms, settles 240ms; resolves 160 + 240ms', 'chip crossfades in place'),
    ('agent.state', '—', 'busy starts or stops the breathe loop', 'static pose'),
]


def code_block():
    k = lambda t: f'<span class="k">{t}</span>'
    c = lambda t: f'<span class="c">{t}</span>'
    return (f'{k("import")} {{ Fleet }} {k("from")} "@swarmviz/react"\n'
            f'{k("import")} "@swarmviz/react/tokens.css"\n\n'
            f'{k("export function")} FleetPanel({{ snapshot, events }}) {{\n'
            f'  {k("return")} (\n'
            f'    &lt;Fleet\n'
            f'      snapshot={{snapshot}}\n'
            f'      events={{events}}\n'
            f'      theme="{{{{theme}}}}"\n'
            f'      motion="{{{{motion}}}}"\n'
            f'      markSet="{{{{markSet}}}}"\n'
            f'      staleAfterMs={{30_000}}\n'
            f'      onSelectAgent={{(id) =&gt; setSelected(id)}}\n'
            f'    /&gt;\n'
            f'  )\n'
            f'}}')


LOGIC = """class Component extends DCLogic {
  renderVals() {
    const s = this.state || {};
    const tab = s.tab || 'preview';
    const theme = s.theme || 'dark';
    const motion = s.motion || 'full';
    const marks = s.marks || 'logo';
    const on = (c) => (c ? 'on' : '');
    const set = (patch) => () => this.setState(patch);
    const bump = (k) => () => this.setState({ [k]: ((this.state || {})[k] || 0) + 1 });
    const ev = (k) => (s[k] ? ' ev-' + k + '-' + (s[k] % 2 ? 'a' : 'b') : '');
    return {
      themeClass: theme === 'light' ? 'svz-light' : 'svz-dark',
      motionClass: motion === 'reduced' ? 'svz-reduced' : 'svz-motion',
      previewClass: 'd-preview ms-' + marks + ev('msg') + ev('ack') + ev('hb') + ev('lease'),
      isPreview: tab === 'preview',
      isCode: tab === 'code',
      tPreview: on(tab === 'preview'), pPreview: String(tab === 'preview'), onPreview: set({ tab: 'preview' }),
      tCode: on(tab === 'code'), pCode: String(tab === 'code'), onCode: set({ tab: 'code' }),
      tDark: on(theme === 'dark'), pDark: String(theme === 'dark'), onDark: set({ theme: 'dark' }),
      tLight: on(theme === 'light'), pLight: String(theme === 'light'), onLight: set({ theme: 'light' }),
      tFull: on(motion === 'full'), pFull: String(motion === 'full'), onFull: set({ motion: 'full' }),
      tReduced: on(motion === 'reduced'), pReduced: String(motion === 'reduced'), onReduced: set({ motion: 'reduced' }),
      tLogo: on(marks === 'logo'), pLogo: String(marks === 'logo'), onLogo: set({ marks: 'logo' }),
      tAscii: on(marks === 'ascii'), pAscii: String(marks === 'ascii'), onAscii: set({ marks: 'ascii' }),
      tMono: on(marks === 'mono'), pMono: String(marks === 'mono'), onMono: set({ marks: 'mono' }),
      theme: theme,
      motion: motion,
      markSet: marks === 'mono' ? 'monogram' : marks,
      playMsg: bump('msg'), playAck: bump('ack'), playHb: bump('hb'), playLease: bump('lease'),
    };
  }
}"""


def build():
    scene, scene_css = preview_scene()
    side = """<nav class="d-side" aria-label="Docs">
<div><h4>Getting started</h4><a href="#">Introduction</a><a href="#">Installation</a><a href="#">Theming</a><a href="#">Motion</a></div>
<div><h4>Visualizations</h4><a href="#" class="on" aria-current="page">Fleet</a></div>
<div><h4>Primitives</h4><a href="#">Machine</a><a href="#">Agent</a></div>
<div><h4>Parts</h4><a href="#">Token</a><a href="#">TaskChip</a><a href="#">Mark</a><a href="#">AgentCard</a></div>
</nav>"""
    toc = """<nav class="d-toc" aria-label="On this page">
<span style="font-weight: 600; font-size: 13px; color: var(--svz-ink)">On this page</span>
<a href="#preview">Preview</a><a href="#install">Installation</a><a href="#props">Props</a><a href="#events">Events and motion</a><a href="#a11y">Accessibility</a>
</nav>"""
    tk = lambda kd: mini_svg(token(kd, 0, 0, 8), 12, 12)
    replay = f"""<div class="d-replay"><span>Replay event</span>
<button type="button" class="d-btn" onClick="{{{{playMsg}}}}">{tk('question')}message.sent</button>
<button type="button" class="d-btn" onClick="{{{{playAck}}}}">{mini_svg(ack_check(0, 0, 4.6), 12, 12)}message.acked</button>
<button type="button" class="d-btn" onClick="{{{{playHb}}}}">{mini_svg('<g class="m-online"><circle r="3" class="v-ledf"></circle><circle r="5.4" class="v-leds" style="opacity: .5"></circle></g>', 12, 12)}heartbeat</button>
<button type="button" class="d-btn" onClick="{{{{playLease}}}}">{mini_svg('<g class="c-lease"><rect class="v-chip" x="-5.5" y="-3.5" width="11" height="7" rx="1"></rect></g>', 12, 12)}task.leased</button>
</div>"""
    props_rows = ''.join(f'<tr><td><code>{n}</code></td><td class="m">{t}</td><td class="m">{d}</td><td>{desc}</td></tr>' for n, t, d, desc in PROPS)
    ev_rows = ''.join(f'<tr><td><code>{n}</code></td><td class="m">{sb}</td><td>{full}</td><td>{red}</td></tr>' for n, sb, full, red in EVENTS)
    body = f"""<header class="d-top"><div class="d-wrap">
<a href="#" style="display: flex; align-items: center; gap: 10px; text-decoration: none; color: var(--svz-ink)">{logo_svg()}<span style="font-size: 15px; font-weight: 600; letter-spacing: -.01em">SwarmViz</span></a>
<nav class="d-nav" aria-label="Main"><a href="#" class="on">Docs</a><a href="#">Components</a><a href="#">Tokens</a><a href="#">Motion</a></nav>
<div style="flex: 1"></div>
<label class="d-search"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="6" cy="6" r="4.5" style="fill: none; stroke: currentColor; stroke-width: 1.3"></circle><path d="M9.5 9.5 L13 13" style="stroke: currentColor; stroke-width: 1.3; stroke-linecap: round"></path></svg><input type="search" placeholder="Search docs" aria-label="Search docs"><span class="d-kbd">⌘K</span></label>
<a href="#" style="font-size: 14px">GitHub</a>
</div></header>
<div class="d-wrap"><div class="d-body">
{side}
<main class="d-main">
<div class="d-crumb"><span>Docs</span><span aria-hidden="true">/</span><span>Visualizations</span><span aria-hidden="true">/</span><span style="color: var(--svz-ink)">Fleet</span></div>
<h1>Fleet</h1>
<p class="d-lead">A calm isometric view of a Commander hub, the machines around it and the agents living on them. Built from two primitives, Machine and Agent. Nothing moves unless an event happened.</p>
<div class="d-bar" id="preview">
<div class="d-tabs" role="tablist" aria-label="Example">
<button type="button" role="tab" class="{{{{tPreview}}}}" aria-selected="{{{{pPreview}}}}" onClick="{{{{onPreview}}}}">Preview</button>
<button type="button" role="tab" class="{{{{tCode}}}}" aria-selected="{{{{pCode}}}}" onClick="{{{{onCode}}}}">Code</button>
</div>
<div class="d-ctl">
{seg('theme', [('Dark', 'tDark', 'pDark', 'onDark'), ('Light', 'tLight', 'pLight', 'onLight')])}
{seg('motion', [('Full', 'tFull', 'pFull', 'onFull'), ('Reduced', 'tReduced', 'pReduced', 'onReduced')])}
{seg('marks', [('Logo', 'tLogo', 'pLogo', 'onLogo'), ('ASCII', 'tAscii', 'pAscii', 'onAscii'), ('Mono', 'tMono', 'pMono', 'onMono')])}
</div>
</div>
<div class="d-frame">
<sc-if value="{{{{isPreview}}}}" hint-placeholder-val="{{{{ true }}}}">
<div class="{{{{previewClass}}}}">
<svg width="{PV_W}" height="{PV_H}" viewBox="0 0 {PV_W} {PV_H}" role="img" aria-label="Live preview of the sample fleet. Use the replay buttons to play each event.">
{scene}
</svg>
{replay}
</div>
</sc-if>
<sc-if value="{{{{isCode}}}}" hint-placeholder-val="{{{{ false }}}}">
<pre class="d-code"><code>{code_block()}</code></pre>
</sc-if>
</div>
<h2 id="install">Installation</h2>
<pre class="d-code"><code>npm install @swarmviz/react</code></pre>
<p style="margin: 12px 0 0">Or copy the source into your project from the registry: <code>npx shadcn add [REGISTRY_URL]/fleet</code>. Import <code>tokens.css</code> once; every color, duration and size is a <code>--svz-*</code> custom property you can override.</p>
<h2 id="props">Props</h2>
<div class="d-tablewrap"><table class="d-table"><thead><tr><th>Prop</th><th>Type</th><th>Default</th><th>Description</th></tr></thead><tbody>{props_rows}</tbody></table></div>
<h2 id="events">Events and motion</h2>
<div class="d-tablewrap"><table class="d-table"><thead><tr><th>Event</th><th>Storyboard</th><th>Full motion</th><th>Reduced motion</th></tr></thead><tbody>{ev_rows}</tbody></table></div>
<p style="margin: 12px 0 0; color: var(--svz-ink-2)">A newer event on the same agent cancels the running animation and jumps it to its end state. Motion never queues.</p>
<p style="margin: 8px 0 0; color: var(--svz-ink-2)">The Commander routes messages, answers questions and hands out leases, but WORK is never delivered to it. Finished work is carried to a separate release structure (the release manifest), which is out of scope for this MVP.</p>
<h2 id="a11y">Accessibility</h2>
<ul>
<li>Every state pairs color with a glyph and a shape or texture. Marks hold 3:1 and text 4.5:1 against the ground in both themes.</li>
<li>Unknown is drawn as unknown: dashed, hollow, “?”. It never renders as zero, idle or an empty bar.</li>
<li>The stage is one <code>role="img"</code> with a text summary; state changes are announced politely, at most once per machine every 5s.</li>
<li>Agents are focusable buttons in a roving tab order. Enter opens the card; Escape closes it.</li>
<li><code>motion="system"</code> follows prefers-reduced-motion: no travel, no loops, one 160ms crossfade per event.</li>
</ul>
</main>
{toc}
</div></div>
<footer class="d-foot"><div class="d-wrap"><span>SwarmViz · open source · [LICENSE]</span><span class="mono" style="font-size: 12px">--svz-* tokens · Geist + Geist Mono</span></div></footer>"""
    root = '<div class="svz {{themeClass}} {{motionClass}}" style="min-height: 100vh">'
    props = {}
    return page('Docs · Fleet', root, body, W, H, props, LOGIC, extra_css=DOCS_CSS + scene_css)
