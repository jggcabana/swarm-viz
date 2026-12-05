from lib import *
from sheet import *
from fleet import cluster

W, H = 1440, 1444

STATES = [
    ('idle', 'idle', ['--svz-ink-2 · hollow ring', 'sits; eyes open']),
    ('busy', 'busy', ['--svz-state-running · dot', 'eyes open; 2.4s breathe loop']),
    ('approval', 'awaiting approval', ['--svz-state-attention · flag', 'brows raised, eyes up']),
    ('blocked', 'blocked', ['--svz-state-attention · bar', 'angry brows, narrowed eyes']),
    ('stalled', 'stalled', ['--svz-state-attention · hourglass', 'wide stare, frozen mid-step']),
    ('failed', 'failed', ['--svz-state-error · solid cross', 'X X eyes, tilts 9°, cracked']),
    ('exhausted', 'exhausted', ['--svz-state-warning · empty cell', 'sits, eyes shut and drooping']),
    ('paused', 'paused', ['--svz-ink-2 · pause bars', 'half-lidded, still']),
    ('offline', 'offline', ['--svz-ink-2 · power', 'eyes off, hollow body, sits']),
    ('unknown', 'unknown', ['--svz-state-unknown · ?', 'dashed hollow body, no face']),
]


def anatomy():
    k = 6
    fx, fy = 280, 268
    s = [f'<g class="nss">{agent(fx, fy, k, "busy", provider="anthropic", sel=True, carry="question", bob=False)}</g>']
    L, R = 150, 418
    s.append(callout(fx - 72, 132, L, 96, 'mark slot · left ear', 'provider identity', side='left'))
    s.append(callout(fx - 23, 190, L, 168, 'eyes · expression', 'one per state (see States)', side='left'))
    s.append(callout(fx - 20, 254, L, 232, 'legs', 'stand · sit · mid-step', side='left'))
    s.append(callout(fx - 60, 290, L, 296, 'shadow + selection', 'ring 1.2px --svz-ink', side='left'))
    s.append(callout(fx + 70, 124, R, 70, 'state badge · right ear', 'glyph in the state color'))
    s.append(callout(fx + 103, 200, R, 150, 'carry point', 'token held while crawling'))
    s.append(callout(fx + 40, 232, R, 236, 'body', 'stroke = state color'))
    return svgbox(''.join(s), 560, 320, 'Agent anatomy: mark slot, eyes, legs, shadow, state badge, carry point, body')


def sizes():
    s = []
    items = [(40, 1.0, False, 'controller 1×', '16px body'), (130, 1.0, True, 'sub-agent', '× 0.62'),
             (220, 0.8, False, 'density 0.8×', '60+ agents'), (330, 2.0, False, 'zoom 2×', 'hover inspector')]
    for x, k, sub, t, sub_t in items:
        if sub:
            s.append(agent(x, 64, k * 0.62, 'busy', sub=True, bob=False))
        else:
            s.append(agent(x, 64, k, 'busy', provider='anthropic', bob=False))
        s.append(f'<text class="c-t c-mid" x="{x}" y="86">{t}</text><text class="c-s c-mid" x="{x}" y="100">{sub_t}</text>')
    s.append(f'<text class="c-s" x="420" y="40">sub-agents drop the mark slot;</text>'
             f'<text class="c-s" x="420" y="54">idle and busy sub-agents drop</text>'
             f'<text class="c-s" x="420" y="68">the badge (outline carries state).</text>')
    return svgbox(''.join(s), 560, 104, 'Agent sizes')


def clusters():
    spec = [('alone', [], 0, False, 'controller only'),
            ('one', [('idle', False)], 0, False, 'trails behind-left'),
            ('two', [('idle', False), ('busy', False)], 0, False, 'flanks left and right'),
            ('three', [('busy', False), ('stalled', False), ('busy', False)], 0, False, 'den-tower: one stalled'),
            ('capped', [('busy', False), ('busy', False), ('idle', False)], 5, False, 'reported 8, listed 3 → +5'),
            ('count unknown', [], 0, True, 'reported ?, dashed +?')]
    cells = []
    for name, subs, extra, unk, cap in spec:
        k = 1.8
        cx, cy = 118, 80
        s = ground_ellipse(cx - 14, cy - 6, 92, 20)
        s += cluster(cx, cy, subs, k, extra=extra, unk_extra=unk)
        s += agent(cx, cy, k, 'busy', provider='anthropic', bob=False)
        cells.append(cell(svgbox(f'<g class="nss">{s}</g>', 210, 92, f'cluster {name}'), name, [cap]))
    return f'<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px">{"".join(cells)}</div>'


def carrying():
    cells = []
    for kd in ('work', 'question', 'status'):
        k = 1.8
        s = (f'<path class="v-trail" d="M16 70 L110 70"></path>'
             f'<g class="nss">{agent(120, 70, k, "busy", provider="openai", carry=kd, bob=False)}</g>')
        cells.append(cell(svgbox(s, 210, 78, f'carrying {kd}'), f'carrying {kd.upper()}', ['token shape = kind']))
    return f'<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px">{"".join(cells)}</div>'


def states():
    cells = []
    for st, name, lines in STATES:
        k = 3.0
        s = ground_ellipse(119, 96, 48, 11)
        s += f'<g class="nss">{agent(119, 96, k, st, provider="unknown" if st == "unknown" else "anthropic", bob=st == "busy")}</g>'
        cells.append(cell(svgbox(s, 238, 106, f'agent {name}'), name, lines))
    return f'<div style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 20px 24px">{"".join(cells)}</div>'


def stale():
    spec = [('busy · live', 'busy', False, False, ['breathing loop']),
            ('busy · stale', 'busy', True, False, ['loop freezes into pose']),
            ('exhausted · live', 'exhausted', False, False, ['sits, battery glyph']),
            ('exhausted · stale', 'exhausted', True, False, ['attic-laptop, 6m old']),
            ('sub-agents · stale', 'idle', True, True, ['same pose at 0.62'])]
    cells = []
    for name, st, stl, sub, lines in spec:
        k = 2.4
        s = ground_ellipse(80, 84, 40, 9)
        if sub:
            s += f'<g class="nss">{agent(54, 82, k * 0.62, "busy", sub=True, stale=True)}{agent(108, 82, k * 0.62, "stalled", sub=True, stale=True)}</g>'
        else:
            s += f'<g class="nss">{agent(80, 84, k, st, provider="google", stale=stl)}</g>'
        cells.append(cell(svgbox(s, 160, 94, f'agent {name}'), name, lines))
    text = """<div style="display: flex; flex-direction: column; gap: 8px; grid-column: span 2; padding-left: 8px; border-left: 1px solid var(--svz-edge)">
<span class="lbl">Stale is about the data, not the agent.</span>
<span class="cap">When a machine misses heartbeats past <span style="color: var(--svz-ink)">staleAfterMs</span>, every agent on it freezes: motion stops mid-step, the body takes a hatched fill and a dashed outline, eyes go flat, the figure tips 7° and a clock tag sits at its feet.</span>
<span class="cap">The last known state badge stays visible, so "exhausted, but 6 minutes old" reads at a glance. Stale is not stalled: stalled is a live agent making no progress.</span>
</div>"""
    return f'<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 24px">{"".join(cells)}{text}</div>'


def build():
    right = code_chip('&lt;Agent\n  role="controller"\n  state="busy"\n  provider="anthropic"\n  markSet="logo"\n  subAgents={subs}\n  reportedSubAgents={8} /&gt;')
    body = f"""{sheet_head('Primitive 02', 'Agent', 'A small creature that lives on its machine. Two ears carry the data: the mark slot on the left says who it is, the state badge on the right says what it is doing. The body outline repeats the state color; pose and eyes repeat it again without color.', right)}
<div style="display: flex; gap: 24px">
{panel('Anatomy', anatomy() + sizes(), 'flex: none; width: 600px')}
{panel('Sub-agent cluster', clusters() + '<span class="eyebrow" style="margin-top: 4px">Carrying a message</span>' + carrying(), 'flex: 1')}
</div>
{panel('States', states(), note='never color alone: glyph + outline + pose')}
{panel('Stale pose', stale(), note='machine heartbeat older than staleAfterMs')}"""
    return sheet_page('Agent · anatomy', W, H, body)
