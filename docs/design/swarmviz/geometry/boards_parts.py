from lib import *
from sheet import *
from boards_fleet import card_inner, state_pill, mini_svg

W, H = 1440, 1330


def tokens():
    cells = []
    for kd, shape in (('work', 'square'), ('question', 'diamond'), ('status', 'circle')):
        s = f'<g class="nss">{token(kd, 34, 32, 28, label=True)}</g>'
        s += f'<g>{token(kd, 92, 32, 7)}</g><text class="c-s" x="104" y="35">1×</text>'
        cells.append(cell(svgbox(s, 190, 64, f'{kd} token'), kd.upper(), [f'--svz-msg-{kd} · {shape}']))
    kinds = f'<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px">{"".join(cells)}</div>'
    # ack sequence: pending messages wait at the receiving controller's feet (no inbox)
    frames = []
    labels = [('pending', 'waits at the agent’s feet'), ('ack', 'check draws, 160ms'), ('hold', '400ms'), ('resolve', 'fade 320ms'), ('next', 'slides into place')]
    spec = [(['work', 'status'], None, None), (['work', 'status'], 0, None), (['work', 'status'], 0, None), (['work', 'status'], 0, 0), (['status'], None, None)]
    for i, ((t, sub), (toks, acked, faded)) in enumerate(zip(labels, spec)):
        x = 60 + i * 120
        iso = Iso(x, 84, 30)
        ms, (w, d, h) = machine(iso, 0, 0, 'box', 'online')
        cx, cy = iso.p(0.16, 0.16, h)
        fr = ms + agent(cx, cy, 1.25, 'busy', provider='anthropic', bob=False) + pending(cx, cy, 1.25, toks, acked=acked, faded=faded)
        frames.append(fr + f'<text class="c-t c-mid" x="{x}" y="132">{t}</text><text class="c-s c-mid" x="{x}" y="146">{sub}</text>')
        if i < 4:
            frames.append(f'<path class="c-line" d="M{x + 46} 72 h26"></path><path class="c-line" d="M{x + 68} 69 l4 3 l-4 3"></path>')
    ack = svgbox(''.join(frames), 612, 152, 'acknowledgement sequence')
    note = '<span class="cap">No inbox: an unacked message waits at the receiving controller’s feet. Two are drawn (--svz-pending-cap), the rest collapse into +N.</span>'
    return kinds + '<span class="eyebrow" style="margin-top: 6px">Pending and acknowledgement</span>' + ack + note


def chips():
    cells = []
    # in flight
    s = ('<path class="v-trail" d="M8 70 L50 52"></path>' + chip('PAN-101', 82, 40, 'lease', scale=1.5))
    cells.append(cell(svgbox(s, 141, 96, 'chip in flight'), 'in flight', ['hub → agent', '700ms ease-travel']))
    s = (chip('PAN-101', 70, 22, 'lease', scale=1.5) + '<path class="v-lead" d="M70 34 V46"></path>'
         + f'<g class="nss">{agent(70, 90, 1.5, "busy", provider="anthropic", bob=False)}</g>')
    cells.append(cell(svgbox(s, 141, 96, 'chip held'), 'held', ['rides above its agent', 'dotted 1px leader']))
    s = (chip('PAN-101', 70, 58, 'done', scale=1.5) + '<path class="v-groundline" d="M16 74 H124"></path>')
    cells.append(cell(svgbox(s, 141, 96, 'chip complete'), 'complete', ['success fill + check', 'settles 240ms']))
    s = (chip('PAN-101', 70, 58, 'fail', tilt=-4, scale=1.5) + '<path class="v-groundline" d="M16 74 H124"></path>')
    cells.append(cell(svgbox(s, 141, 96, 'chip failed'), 'failed', ['crack + cross, tilts 4°', 'error stroke']))
    return f'<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px">{"".join(cells)}</div>' + \
        '<span class="cap">Chip label is the task key, mono 9.5px, ink on ground-2. Width grows with the key; height fixed at --svz-chip-h (15px). The chip outline carries the lease state.</span>'


def marks():
    provs = ['anthropic', 'openai', 'deepseek', 'qwen', 'google', 'unknown']
    head = ['<span></span>'] + [f'<span class="cap" style="color: var(--svz-ink)">{ {"anthropic": "Anthropic · Claude", "unknown": "unknown / other"}.get(p, PROVIDERS[p]["name"])}</span>' for p in provs] + ['<span class="cap" style="color: var(--svz-ink)">on an agent</span>']
    rows = []
    descs = {'logo': ('logo', 'placeholder shapes, not the real logos; licensed artwork goes in through renderMark'),
             'ascii': ('ascii', '1–3 monospace characters; slot grows to fit'),
             'mono': ('monogram', 'one letter, Geist 600')}
    for sset in ('logo', 'ascii', 'mono'):
        name, desc = descs[sset]
        row = [f'<div style="display: flex; flex-direction: column; gap: 4px"><span class="lbl">{name}</span><span class="cap">{desc}</span></div>']
        for p in provs:
            big = mark_tile(p, 26, 26, sset, size=30)
            small = mark_tile(p, 74, 26, sset, size=11)
            row.append(svgbox(f'<g class="nss">{big}</g>{small}', 112, 52, f'{name} mark {p}'))
        ag = agent(42, 60, 2.0, 'busy', provider='anthropic', mset=sset, bob=False)
        ag2 = agent(112, 60, 2.0, 'idle', provider='unknown', mset=sset, bob=False)
        row.append(svgbox(f'<g class="nss">{ag}{ag2}</g>', 160, 64, f'{name} marks on agents'))
        rows.append(''.join(row))
    grid = (f'<div style="display: grid; grid-template-columns: 200px repeat(6, minmax(0, 1fr)) 170px; gap: 12px 20px; align-items: center">'
            f'{"".join(head)}{"".join(rows)}</div>')
    note = ('<span class="cap">Slot: 11 × 11 at 1× (ascii up to 17 × 11), 1.5px radius, 1px --svz-ink-2 rule, ink on ground-2. '
            'Providers outside the named set keep the triangle (Google) or fall back to the dashed “?” tile, never an empty tile. The slot never takes a state color.</span>')
    return grid + note


def card(inner, w=300):
    return f'<div class="card" style="width: {w}px; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 12px">{inner}</div>'


def unknown_card():
    mark = f'<svg width="24" height="24" viewBox="-12 -12 24 24" aria-hidden="true" style="flex: none"><g transform="scale(2)">{mark_tile("unknown", 0, 0)}</g></svg>'
    u = '<span class="unk"><b>?</b>unknown</span>'
    return f"""<div style="display: flex; align-items: center; gap: 10px">
{mark}
<div style="display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0">
<span class="lbl">porch-pi / controller</span>
<span class="cap">sub-agents <span class="unk"><b>?</b></span></span>
</div>
{state_pill('unknown')}
</div>
<div class="rule"></div>
<div class="kv">
<span class="k">provider</span><span class="v">{u}</span>
<span class="k">model</span><span class="v">{u}</span>
<span class="k">harness</span><span class="v">Codex CLI</span>
<span class="k">effort</span><span class="v">{u}</span>
<span class="k">task</span><span class="v">none leased</span>
<span class="k">usage</span><span class="v"><span class="unk"><b>?</b>no data</span></span>
</div>
<div style="display: flex; align-items: center; gap: 10px; padding-left: 88px">
<div style="flex: 1; height: 4px; border: 1px dashed var(--svz-state-unknown)"></div>
<span class="mono st-unknown" style="font-size: 11px">?</span>
</div>"""


def compact_card():
    mark = f'<svg width="13" height="13" viewBox="-6.5 -6.5 13 13" aria-hidden="true" style="flex: none">{mark_tile("openai", 0, 0)}</svg>'
    return f"""<div class="card" style="width: 220px; padding: 9px 11px; display: flex; flex-direction: column; gap: 6px">
<div style="display: flex; align-items: center; gap: 8px">{mark}<span class="lbl" style="font-size: 11px; flex: 1">studio-mac / ctrl</span></div>
<div style="display: flex; align-items: center; justify-content: space-between">{state_pill('busy')}<span class="mono" style="font-size: 11px; color: var(--svz-ink-2)">PAN-214</span></div>
<span class="cap">gpt-5 · Codex CLI · usage 31%</span>
</div>"""


def cards():
    c1 = card(card_inner())
    c2 = card(unknown_card())
    c3 = compact_card()
    col = lambda c, t, sub: f'<div style="display: flex; flex-direction: column; gap: 10px">{c}<span class="lbl">{t}</span><span class="cap" style="max-width: 320px">{sub}</span></div>'
    return (f'<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; align-items: start">'
            f'{col(c1, "selected", "Click or tap pins it. Label, provider, model, harness, effort, current task, usage window. On phones it becomes the bottom sheet.")}'
            f'{col(c2, "unknown values", "Unknown is drawn, not blanked: dashed box with “?”. An unknown usage bar is a dashed outline, never an empty (0%) bar.")}'
            f'{col(c3, "hover · compact", "At density, hover shows three lines; click opens the full card. Follows the pointer with a 12px offset, never covers the agent.")}'
            f'</div>')


def build():
    right = code_chip('&lt;Token kind="work" acked={false} /&gt;\n&lt;TaskChip task="PAN-101" state="leased" /&gt;\n&lt;Mark provider="anthropic" set="logo" /&gt;')
    body = f"""{sheet_head('Parts', 'Tokens, task chips, marks, card', 'The small things agents carry and wear. Message kinds are told apart by shape first (square, diamond, circle), then by color. Lease state rides on the chip outline. Identity marks sit in a fixed slot so any provider, known or not, gets the same footprint.', right)}
<div style="display: flex; gap: 24px">
{panel('Message tokens', tokens(), 'flex: 1')}
{panel('Task chips', chips(), 'flex: 1')}
</div>
{panel('Mark slot · three sets', marks(), note='placeholder shapes only; no real logos')}
{panel('Hover and selected card', cards())}"""
    return sheet_page('Tokens, task chips, marks, card', W, H, body)
