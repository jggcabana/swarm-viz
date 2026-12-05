from lib import *
from sheet import *

W, H = 1440, 1720
FW, FH = 191, 118          # frame size

A_W = (-3.2, 3.2)
B_W = (3.2, -3.2)
HUB_SC, M_SC = 0.55, 0.62
HUB_R = 1.1 * HUB_SC
M_R = 0.72 * M_SC


def mini_iso():
    return Iso(FW / 2, 72, 12.5)


def road_pt(target, t, toward_hub=False):
    """world point on the road hub<->target. t=0 at hub edge, 1 at machine edge."""
    a, b, _ = road_geom(0, 0, target[0], target[1], HUB_R, M_R)
    if toward_hub:
        t = 1 - t
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def mini_map(walker=None, carry=None, facing=1, a_home=True, a_carry=None, b_tokens=(), trail=None,
             chip_at=None, chip_state='lease', chip_tilt=0, chip_opacity=1, b_state='busy', tok_fade=None, b_acked=None,
             ghost=None):
    iso = mini_iso()
    s = []
    for tgt in (A_W, B_W):
        s.append(road(iso, 0, 0, tgt[0], tgt[1], HUB_R, M_R, rw=0.22))
    if trail:
        p0, p1 = iso.p(*trail[0]), iso.p(*trail[1])
        s.append(f'<path class="v-trail" d="M{f(p0[0])} {f(p0[1])} L{f(p1[0])} {f(p1[1])}"></path>')
    hs, _ = hub(iso, 0, 0, HUB_SC)
    s.append(hs)
    for tgt, who in ((A_W, 'A'), (B_W, 'B')):
        ms, (w, d, h) = machine(iso, tgt[0], tgt[1], 'box', 'online', scale=M_SC)
        s.append(ms)
        top = iso.p(tgt[0] + 0.1, tgt[1] + 0.1, h)
        if who == 'A':
            s.append(agent(top[0] - 11, top[1] - 2, 0.6 * 0.62, 'idle', sub=True))
            if a_home:
                s.append(agent(top[0], top[1], 0.6, 'busy', provider='openai', carry=a_carry, bob=False))
        else:
            s.append(agent(top[0], top[1], 0.6, b_state, provider='anthropic', bob=False))
            s.append(pending(top[0], top[1], 0.8, list(b_tokens), acked=b_acked))
    if ghost:
        g = iso.p(*ghost)
        s.append(f'<g style="opacity: .28">{agent(g[0], g[1], 0.6, "busy", provider="openai", facing=facing, bob=False)}</g>')
    if walker:
        P = iso.p(*walker)
        s.append(agent(P[0], P[1], 0.6, 'busy', provider='openai', carry=carry, facing=facing, bob=False))
    if chip_at:
        cx, cy = chip_at
        s.append(f'<g style="opacity: {chip_opacity}">{chip("PAN-101", cx, cy, chip_state, tilt=chip_tilt, scale=0.8)}</g>')
    return ''.join(s), iso


def b_top():
    iso = mini_iso()
    w, d, h = FORMS['box']
    return iso.p(B_W[0] + 0.1, B_W[1] + 0.1, h * M_SC)


def frame(svg_inner, t, sub, label):
    return (f'<div style="display: flex; flex-direction: column; gap: 6px; min-width: 0">'
            f'<div class="panel" style="background: var(--svz-ground)"><svg width="{FW}" height="{FH}" viewBox="0 0 {FW} {FH}" role="img" aria-label="{esc(label)}" style="display: block; overflow: hidden">{svg_inner}</svg></div>'
            f'<span class="mono" style="font-size: 11px; color: var(--svz-ink)">{t}</span><span class="cap">{sub}</span></div>')


def timeline(segs, width=1024):
    total = sum(ms for _, ms, _ in segs)
    x = 0
    s = []
    for i, (lab, ms, kind) in enumerate(segs):
        w = ms / total * width
        cls = {'move': 'fill: var(--svz-ink-2)', 'hold': 'fill: var(--svz-edge-2)', 'xfade': 'fill: var(--svz-state-running)'}[kind]
        s.append(f'<rect x="{f(x + 1)}" y="6" width="{f(max(w - 2, 2))}" height="6" style="{cls}"></rect>')
        ly = 26 if i % 2 == 0 else 38
        s.append(f'<path class="c-line" d="M{f(x + 1)} 14 V{ly - 9}"></path><text class="c-s" x="{f(x + 4)}" y="{ly}">{lab} {ms}</text>')
        x += w
    s.append(f'<text class="c-s c-end" x="{width}" y="26">{total}ms</text>')
    return f'<svg width="{width}" height="42" viewBox="0 0 {width} 42" aria-hidden="true" style="display: block; overflow: visible">{"".join(s)}</svg>'


def board(num, title, desc, toks, frames, segs):
    tk = ''.join(f'<span class="mono" style="font-size: 11px; color: var(--svz-ink-2)">{t}</span>' for t in toks)
    left = f"""<div style="width: 240px; flex: none; display: flex; flex-direction: column; gap: 8px">
<span class="eyebrow">Storyboard {num}</span>
<span style="font-size: 18px; font-weight: 600; letter-spacing: -.01em">{title}</span>
<span class="cap" style="text-wrap: pretty">{desc}</span>
<div style="display: flex; flex-direction: column; gap: 2px; margin-top: 4px">{tk}</div>
</div>"""
    right = (f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 14px">'
             f'<div style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px">{"".join(frames)}</div>'
             f'{timeline(segs)}</div>')
    return f'<section class="panel" style="padding: 18px 20px 14px; display: flex; gap: 24px">{left}{right}</section>'


# ---------------------------------------------------------------- 1 message
def sb_message():
    F = []
    s, _ = mini_map(a_carry='question')
    F.append(frame(s, '0ms', 'event message.sent; picks up a QUESTION', 'depart'))
    p = road_pt(A_W, 0.5, toward_hub=True)
    s, _ = mini_map(walker=p, carry='question', a_home=False, trail=(road_pt(A_W, 1), p))
    F.append(frame(s, '200 → 840ms', 'leg 1 to hub · ease-travel', 'leg 1'))
    p = (0.0, 0.0)
    iso = mini_iso()
    hp = road_pt(A_W, 0.0)
    s, _ = mini_map(walker=(hp[0] + 0.15, hp[1] - 0.15), carry='question', a_home=False, trail=(road_pt(A_W, 1), road_pt(A_W, 0)))
    F.append(frame(s, '840 → 960ms', 'pause at the hub', 'pass hub'))
    p = road_pt(B_W, 0.92)
    s, _ = mini_map(walker=p, carry=None, a_home=False, b_tokens=['question'], trail=(road_pt(B_W, 0), p))
    F.append(frame(s, '1600 → 1780ms', 'QUESTION lands at the target agent’s feet', 'drop'))
    p = road_pt(A_W, 0.35, toward_hub=False)
    s, _ = mini_map(walker=p, a_home=False, facing=-1, b_tokens=['question'])
    F.append(frame(s, '1780 → 2960ms', 'walks home, legs × 0.67', 'return'))
    segs = [('hop', 200, 'move'), ('leg', 640, 'move'), ('pause', 120, 'hold'), ('leg', 640, 'move'), ('drop', 180, 'move'),
            ('leg', 430, 'move'), ('pause', 120, 'hold'), ('leg', 430, 'move'), ('hop', 200, 'move')]
    return board(1, 'Message', 'The sender carries the token itself: box → road → hub → road → target agent, where the token lands at its feet; then home. The hub routes it; WORK is never delivered to the Commander (finished work goes to a release, out of MVP scope). The token shape says the kind.',
                 ['--svz-dur-hop 200ms', '--svz-dur-leg 640ms (440px/s, 400–900)', '--svz-dur-pause 120ms', '--svz-dur-drop 180ms', '--svz-return-ratio .67', '--svz-ease-travel'], F, segs)


# ---------------------------------------------------------------- 2 ack
def ack_frame(tokens, acked=None, faded=None, extra=''):
    iso = Iso(FW / 2 - 8, 92, 34)
    ms, (w, d, h) = machine(iso, 0, 0, 'box', 'online')
    cx, cy = iso.p(0.16, 0.16, h)
    return ms + agent(cx, cy, 1.4, 'busy', provider='anthropic', bob=False) + pending(cx, cy, 1.4, tokens, acked=acked, faded=faded) + extra


def sb_ack():
    F = []
    F.append(frame(ack_frame(['work', 'status']), '0ms', 'two pending at the agent’s feet', 'pending'))
    F.append(frame(ack_frame(['work', 'status'], acked=0), '0 → 160ms', 'check draws · ease-settle', 'check'))
    F.append(frame(ack_frame(['work', 'status'], acked=0, faded=0), '560 → 880ms', 'hold 400, fade 320 · ease-fade', 'fade'))
    F.append(frame(ack_frame(['status']), '880 → 1120ms', 'next slides into place', 'settled'))
    F.append(frame(ack_frame(['work', 'status', 'question', 'work', 'work']), 'overflow', 'cap 2, then +N; +N counts down', 'overflow'))
    segs = [('check', 160, 'move'), ('hold', 400, 'hold'), ('fade', 320, 'move'), ('slide', 240, 'move')]
    return board(2, 'Acknowledgement', 'No inbox: a pending message waits at the receiving controller’s feet. On ack it resolves where it sits: a check, a short hold, a fade. Past the cap, the rest collapse into +N.',
                 ['--svz-dur-check 160ms', '--svz-dur-hold 400ms', '--svz-dur-fade 320ms', '--svz-dur-settle 240ms', '--svz-pending-cap 2'], F, segs)


# ---------------------------------------------------------------- 3 heartbeat
def hb_frame(r=None, op=0.0, state='online', note=''):
    iso = Iso(FW / 2, 88, 36)
    ms, (w, d, h) = machine(iso, 0, 0, 'box', state)
    s = ms
    top = iso.p(0.18, 0.18, h)
    s += agent(top[0], top[1], 0.8, 'busy', provider='anthropic', stale=state == 'stale', bob=False)
    if r:
        cx, cy, rx, ry = iso.ell(0, 0, h, r)
        s += f'<ellipse class="v-blip" cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" style="opacity: {op}"></ellipse>'
    return s


def sb_heartbeat():
    F = [frame(hb_frame(), '0ms', 'heartbeat received', 'before'),
         frame(hb_frame(0.34, 0.6), '120ms', 'ring at 0.45×, opacity .6', 'blip early'),
         frame(hb_frame(0.56, 0.32), '320ms', 'ring at 0.75×, opacity .3', 'blip mid'),
         frame(hb_frame(0.72, 0.08), '600ms', 'ring at 1×, gone · ease-settle', 'blip end'),
         frame(hb_frame(state='stale'), 'no beat > staleAfterMs', 'top hatches, agents freeze', 'stale')]
    segs = [('blip', 600, 'move')]
    return board(3, 'Heartbeat', 'One soft ring on the box top, played once per beat, never queued. Missed beats are shown by the stale state, not by an alarm.',
                 ['--svz-dur-blip 600ms', '--svz-ease-settle', 'ring --svz-state-success, 1.2px', 'scale .45 → 1, opacity .6 → 0'], F, segs)


# ---------------------------------------------------------------- 4 lease
def sb_lease():
    F = []
    iso = mini_iso()
    hp = iso.p(0, 0, 2.5)
    s, _ = mini_map(chip_at=(hp[0], hp[1]), chip_opacity=0.6)
    F.append(frame(s, '0 → 160ms', 'chip appears over the hub', 'appear'))
    p = road_pt(B_W, 0.5)
    pp = iso.p(p[0], p[1], 1.2)
    s, _ = mini_map(chip_at=(pp[0], pp[1]))
    F.append(frame(s, '160 → 860ms', 'travels the road · ease-travel', 'travel'))
    bt = b_top()
    s, _ = mini_map(chip_at=(bt[0], bt[1] - 26))
    F.append(frame(s, '860 → 1100ms', 'settles above the agent', 'held'))
    s, _ = mini_map(chip_at=(bt[0], bt[1] - 22), chip_state='done', b_state='idle')
    F.append(frame(s, 'complete · 160 + 240ms', 'success fill, check, settles', 'complete'))
    s, _ = mini_map(chip_at=(bt[0] + 2, bt[1] - 20), chip_state='fail', chip_tilt=-4, b_state='idle')
    F.append(frame(s, 'fail · 160 + 240ms', 'cracks, error, tips 4°', 'fail'))
    segs = [('appear', 160, 'move'), ('travel', 700, 'move'), ('settle', 240, 'move'), ('… working', 600, 'hold'), ('resolve', 160, 'move'), ('settle', 240, 'move')]
    return board(4, 'Task lease', 'A chip named for the task leaves the hub and rides above its agent while leased. Complete settles it; fail cracks it.',
                 ['--svz-dur-xfade 160ms', '--svz-dur-chip 700ms', '--svz-dur-settle 240ms', '--svz-dur-crack 160ms', '--svz-ease-travel / -settle'], F, segs)


# ---------------------------------------------------------------- 5 reduced motion
def sb_reduced():
    F = []
    s, _ = mini_map(b_tokens=['question'])
    F.append(frame(s, '1 · message', 'token appears at the agent’s feet; no travel', 'reduced message'))
    F.append(frame(ack_frame(['status']), '2 · ack', 'token crossfades out', 'reduced ack'))
    F.append(frame(hb_frame(), '3 · heartbeat', 'no ring; "seen" time updates', 'reduced heartbeat'))
    bt = b_top()
    s, _ = mini_map(chip_at=(bt[0], bt[1] - 26))
    F.append(frame(s, '4 · lease', 'chip crossfades in at the agent', 'reduced lease'))
    s, _ = mini_map(chip_at=(bt[0], bt[1] - 26), chip_state='done', b_state='idle')
    F.append(frame(s, '4 · resolve', 'state swaps in one crossfade', 'reduced resolve'))
    segs = [('xfade', 160, 'xfade')]
    return board(5, 'Reduced motion', 'prefers-reduced-motion or motion="reduced": nothing travels, nothing loops. Each event is one 160ms crossfade to its end state; busy agents stand still.',
                 ['--svz-dur-xfade 160ms', '--svz-ease-fade', 'busy loop: off', 'ambient drift: off'], F, segs)


def easing_chart():
    items = []
    for name, val, use in EASING:
        nums = [float(n) for n in val[val.index('(') + 1:-1].split(',')]
        x1, y1, x2, y2 = nums
        S = 56
        d = f'M0 {S} C{f(x1 * S)} {f(S - y1 * S)} {f(x2 * S)} {f(S - y2 * S)} {S} 0'
        svg = (f'<svg width="{S}" height="{S}" viewBox="-2 -2 {S + 4} {S + 4}" aria-hidden="true" style="display: block; overflow: visible">'
               f'<rect x="0" y="0" width="{S}" height="{S}" style="fill: none; stroke: var(--svz-edge); stroke-width: 1"></rect>'
               f'<path d="{d}" style="fill: none; stroke: var(--svz-ink); stroke-width: 1.4"></path></svg>')
        items.append(f'<div style="display: flex; flex-direction: column; gap: 6px; width: 104px">{svg}<span class="mono" style="font-size: 11px; color: var(--svz-ink)">{name.replace("ease-", "")}</span><span class="cap" style="font-size: 10px">{use}</span></div>')
    return f'<div style="display: flex; gap: 16px">{"".join(items)}</div>'


def build():
    body = f"""{sheet_head('Motion', 'Storyboards 1–5', 'Event-driven only. Nothing moves unless a real event arrived; the busy breathe loop is the only loop, and the optional ambient drift of the ground grid (90s, 1 unit) is off by default. Motion is short, soft and never stacks: a newer event cancels the older animation and jumps it to its end state.', easing_chart())}
{sb_message()}
{sb_ack()}
{sb_heartbeat()}
{sb_lease()}
{sb_reduced()}"""
    return sheet_page('Motion storyboards 1–5', W, H, body)
