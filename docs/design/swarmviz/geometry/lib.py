"""SwarmViz design-language generator: tokens, CSS and SVG primitives."""
import math, html, json

# ---------------------------------------------------------------- tokens
DARK = {
    'ground': '#0E1216', 'ground-2': '#151A20', 'ink': '#DCE2E9', 'ink-2': '#8E99A5',
    'edge': '#232B33', 'edge-2': '#38434E',
    'face-top': '#1B2129', 'face-left': '#161B21', 'face-right': '#11161B', 'road': '#141A20',
    'state-running': '#6BA8EE', 'state-success': '#5BC49B', 'state-warning': '#E3B55B', 'state-attention': '#F28A3A',
    'state-error': '#F45D5D', 'state-unknown': '#8B95A0',
    'msg-work': '#A99CF3', 'msg-question': '#E79CC6', 'msg-status': '#76C2D3',
}
LIGHT = {
    'ground': '#F4F5F2', 'ground-2': '#FBFBF9', 'ink': '#161A1F', 'ink-2': '#59626D',
    'edge': '#DCDFE0', 'edge-2': '#B3B9C0',
    'face-top': '#FDFDFB', 'face-left': '#ECEEEA', 'face-right': '#E0E3E0', 'road': '#EAECE8',
    'state-running': '#2B67B0', 'state-success': '#17785A', 'state-warning': '#946000', 'state-attention': '#B34D00',
    'state-error': '#C62828', 'state-unknown': '#646D78',
    'msg-work': '#6447C4', 'msg-question': '#A8336F', 'msg-status': '#1F6F82',
}
MOTION = [
    ('dur-xfade', '160ms', 'reduced-motion crossfade; the only motion it keeps'),
    ('dur-check', '160ms', 'ack check draws in'),
    ('dur-hold', '400ms', 'ack check holds before fading'),
    ('dur-fade', '320ms', 'token / chip fades out'),
    ('dur-hop', '200ms', 'agent steps off or back onto its box'),
    ('dur-leg', '640ms', 'one road leg at default length'),
    ('crawl-speed', '440px/s', 'legs scale with road length …'),
    ('dur-leg-min', '400ms', '… clamped to this floor'),
    ('dur-leg-max', '900ms', '… and this ceiling'),
    ('return-ratio', '0.67', 'walking home is faster than delivering'),
    ('dur-pause', '120ms', 'pass-through at the hub'),
    ('dur-drop', '180ms', 'token lands at the target agent’s feet'),
    ('dur-blip', '600ms', 'heartbeat ring, played once'),
    ('dur-chip', '700ms', 'task chip travels hub to agent'),
    ('dur-settle', '240ms', 'chip or token comes to rest'),
    ('dur-crack', '160ms', 'failed chip cracks'),
    ('dur-busy', '2400ms', 'busy loop period (the only loop)'),
    ('dur-drift', '90s', 'optional ambient drift of the ground grid'),
]
EASING = [
    ('ease-travel', 'cubic-bezier(.45,0,.25,1)', 'road legs, chip travel'),
    ('ease-settle', 'cubic-bezier(.22,.8,.3,1)', 'drops, arrivals, check'),
    ('ease-fade', 'cubic-bezier(.4,0,1,1)', 'exits and fades'),
    ('ease-breathe', 'cubic-bezier(.37,0,.63,1)', 'busy loop (sine in-out)'),
]
SIZES = [
    ('unit', '44px', 'iso unit: 44 across, 22 deep, 44 tall at 1x'),
    ('agent', '16px', 'controller body width'),
    ('subagent-scale', '0.62', 'sub-agent size relative to its parent'),
    ('mark', '11px', 'mark slot (ascii grows to 3ch)'),
    ('badge', '11px', 'state badge diameter'),
    ('token', '7px', 'message token'),
    ('chip-h', '15px', 'task chip height'),
    ('rule', '1px', 'every structural line'),
    ('radius', '2px', 'cards, chips, tags'),
    ('text-label', '11px', 'mono label'),
    ('text-meta', '10px', 'mono meta line'),
    ('pending-cap', '2', 'pending tokens at an agent’s feet before +N'),
    ('subagent-cap', '3', 'sub-agents drawn before +N'),
]
FONT_SANS = '"Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'
FONT_MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
FONT_LINK = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600'
             '&amp;family=Geist+Mono:wght@400;500;600&amp;display=swap">')


def theme_decl(t):
    return '; '.join(f'--svz-{k}: {v}' for k, v in t.items())


def static_decl():
    parts = [f'--svz-font-sans: {FONT_SANS}', f'--svz-font-mono: {FONT_MONO}']
    for k, v, _ in MOTION + EASING + SIZES:
        parts.append(f'--svz-{k}: {v}')
    return '; '.join(parts)


BASE_CSS = """
body { margin: 0 }
.svz { STATIC; font-family: var(--svz-font-sans); background: var(--svz-ground); color: var(--svz-ink); -webkit-font-smoothing: antialiased; }
.svz-dark { DARK; color-scheme: dark; }
.svz-light { LIGHT; color-scheme: light; }
.svz-dark, .svz-light { background: var(--svz-ground); color: var(--svz-ink); }
.svz *, .svz *::before, .svz *::after { box-sizing: border-box; }
.svz .mono { font-family: var(--svz-font-mono); }
.svz svg text { font-family: var(--svz-font-mono); }
.svz a { color: var(--svz-ink-2); } .svz a:hover { color: var(--svz-ink); }

/* ground */
.v-dots { fill: none; stroke: var(--svz-edge-2); stroke-width: 1.6; stroke-linecap: round; opacity: .7; }
.v-road { fill: none; stroke: var(--svz-ink-2); stroke-width: 1.2; stroke-dasharray: 6 5; opacity: .5; }
.v-road.r-quiet { stroke-dasharray: 1.2 5.5; stroke-linecap: round; opacity: .42; }
.v-trail { fill: none; stroke: var(--svz-ink-2); stroke-width: 1.4; stroke-linecap: round; stroke-dasharray: 0.1 6; }

/* machine */
.v-ft { fill: var(--svz-face-top); stroke: var(--svz-edge-2); stroke-width: 1; stroke-linejoin: round; }
.v-fl { fill: var(--svz-face-left); stroke: var(--svz-edge-2); stroke-width: 1; stroke-linejoin: round; }
.v-fr { fill: var(--svz-face-right); stroke: var(--svz-edge-2); stroke-width: 1; stroke-linejoin: round; }
.v-lid { fill: none; stroke: var(--svz-edge-2); stroke-width: 1; opacity: .55; }
.v-vent { fill: none; stroke: var(--svz-edge-2); stroke-width: 1; }
.m-online { --mc: var(--svz-state-success); }
.m-stale { --mc: var(--svz-state-warning); }
.m-offline { --mc: var(--svz-state-error); }
.m-unknown { --mc: var(--svz-state-unknown); }
.m-hub { --mc: var(--svz-ink-2); }
.m-stale .v-ft { fill: url(#svz-hatch); }
.m-offline .v-ft, .m-offline .v-fl, .m-offline .v-fr { fill: var(--svz-ground); stroke: var(--svz-ink-2); stroke-opacity: .55; }
.m-offline .v-lid, .m-offline .v-vent { opacity: .25; }
.m-unknown .v-ft, .m-unknown .v-fl, .m-unknown .v-fr { fill: none; stroke: var(--svz-state-unknown); stroke-dasharray: 3 3; }
.m-unknown .v-lid, .m-unknown .v-vent { display: none; }
.m-sim .v-fl, .m-sim .v-fr { fill: url(#svz-dots); }
.v-ledf { fill: var(--mc); }
.v-leds { fill: none; stroke: var(--mc); stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
.v-ledd { fill: none; stroke: var(--mc); stroke-width: 1.3; stroke-dasharray: 2 1.6; }
.v-ledt { font-size: 7px; font-weight: 600; fill: var(--mc); text-anchor: middle; }
.v-mast { fill: none; stroke: var(--svz-ink-2); stroke-width: 1; stroke-linecap: round; stroke-linejoin: round; }
.v-mast-b { opacity: .38; }
.v-mast-leg { stroke-width: 1.4; }
.v-dish { fill: var(--svz-face-top); stroke: var(--svz-ink-2); stroke-width: 1.1; }
.v-dish-in { fill: var(--svz-face-right); stroke: var(--svz-edge-2); stroke-width: 1; }
.v-beacon { fill: var(--svz-ink); }
.v-beacon-ring { fill: none; stroke: var(--svz-ink-2); stroke-width: 1; }
.v-blip { fill: none; stroke: var(--svz-state-success); stroke-width: 1.2; }
.v-name { font-size: 11px; font-weight: 500; fill: var(--svz-ink); text-anchor: middle; }
.v-name-s { font-size: 10px; font-weight: 500; fill: var(--svz-ink); }
.v-meta { font-size: 10px; fill: var(--svz-ink-2); }
.v-meta-s { font-size: 10px; fill: var(--mc); }
.v-simtag rect { fill: var(--svz-ground); stroke: var(--svz-ink-2); stroke-width: 1; stroke-dasharray: 2 2; }
.v-simtag text { font-size: 7.5px; letter-spacing: .12em; fill: var(--svz-ink-2); font-weight: 500; }

/* tokens, chips, badges */
.v-tk { stroke: var(--svz-ground); stroke-width: 1.2; stroke-linejoin: round; }
.k-work { fill: var(--svz-msg-work); }
.k-question { fill: var(--svz-msg-question); }
.k-status { fill: var(--svz-msg-status); }
.v-tkl { font-size: 5.5px; font-weight: 600; fill: var(--svz-ground); text-anchor: middle; }
.v-ack { fill: var(--svz-ground-2); stroke: var(--svz-state-success); stroke-width: 1.1; }
.v-ackg { fill: none; stroke: var(--svz-state-success); stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.v-plus rect { fill: var(--svz-ground-2); stroke: var(--svz-ink-2); stroke-width: 1; }
.v-plus text { font-size: 9px; font-weight: 500; fill: var(--svz-ink); text-anchor: middle; }
.v-plus.unk rect { stroke-dasharray: 2 1.5; stroke: var(--svz-state-unknown); }
.v-plus.unk text { fill: var(--svz-state-unknown); }
.c-lease { --cc: var(--svz-state-running); }
.c-done { --cc: var(--svz-state-success); }
.c-fail { --cc: var(--svz-state-error); }
.v-chip { fill: var(--svz-ground-2); stroke: var(--cc); stroke-width: 1; }
.c-done .v-chip { fill: color-mix(in oklab, var(--svz-state-success) 18%, var(--svz-ground-2)); }
.c-fail .v-chip { fill: color-mix(in oklab, var(--svz-state-error) 12%, var(--svz-ground-2)); }
.v-chipt { font-size: 9.5px; font-weight: 500; fill: var(--svz-ink); }
.v-chipg { fill: none; stroke: var(--cc); stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
.v-chipf { fill: var(--cc); }
.v-crack { fill: none; stroke: var(--cc); stroke-width: 1.2; stroke-linejoin: round; stroke-linecap: round; }
.v-lead { fill: none; stroke: var(--svz-ink-2); stroke-width: 1; stroke-dasharray: 1 2.5; opacity: .8; }

/* agent */
.s-idle { --sc: var(--svz-ink-2); }
.s-busy { --sc: var(--svz-state-running); }
.s-approval, .s-blocked, .s-stalled { --sc: var(--svz-state-attention); }
.s-exhausted { --sc: var(--svz-state-warning); }
.s-failed { --sc: var(--svz-state-error); }
.s-paused { --sc: var(--svz-ink-2); }
.s-offline { --sc: var(--svz-ink-2); }
.s-unknown { --sc: var(--svz-state-unknown); }
.v-shadow { fill: var(--svz-ink); opacity: .12; }
.v-ring { fill: none; stroke: var(--sc); stroke-width: 1; stroke-dasharray: 3 2.5; }
.v-sel { fill: none; stroke: var(--svz-ink); stroke-width: 1.2; }
.v-body { fill: var(--svz-ground-2); stroke: var(--sc); stroke-width: 1.35; }
.v-leg { fill: none; stroke: var(--svz-ink-2); stroke-width: 1.35; stroke-linecap: round; stroke-linejoin: round; }
.v-eye { fill: var(--svz-ink); }
.v-eyel { fill: none; stroke: var(--svz-ink); stroke-width: 1.2; stroke-linecap: round; stroke-linejoin: round; }
.v-badge { fill: var(--svz-ground-2); stroke: var(--sc); stroke-width: 1.15; }
.v-gf { fill: var(--sc); }
.v-gs { fill: none; stroke: var(--sc); stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
.v-gw { stroke-width: 1.9; }
.v-gt { font-size: 8px; font-weight: 600; fill: var(--sc); text-anchor: middle; }
.v-mk { fill: var(--svz-ground-2); stroke: var(--svz-ink-2); stroke-width: 1; }
.v-mk.unk { fill: none; stroke: var(--svz-state-unknown); stroke-dasharray: 2 1.5; }
.v-mkf { fill: var(--svz-ink); }
.v-mks { fill: none; stroke: var(--svz-ink); stroke-width: 1.15; stroke-linejoin: round; stroke-linecap: round; }
.v-mkt { font-size: 6.6px; font-weight: 600; fill: var(--svz-ink); text-anchor: middle; }
.v-mkm { font-family: var(--svz-font-sans) !important; font-size: 8.5px; font-weight: 600; fill: var(--svz-ink); text-anchor: middle; }
.v-mkq { font-size: 7.5px; font-weight: 600; fill: var(--svz-state-unknown); text-anchor: middle; }
.v-clock { fill: var(--svz-ground-2); stroke: var(--svz-ink-2); stroke-width: 1.1; }
.v-clockh { fill: none; stroke: var(--svz-ink-2); stroke-width: 1.1; stroke-linecap: round; }
/* failed stands out: red-tinted body, solid red badge, ground-colored cross */
.s-failed .v-body { fill: color-mix(in oklab, var(--svz-state-error) 16%, var(--svz-ground-2)); stroke-width: 1.6; }
.s-failed .v-badge { fill: var(--svz-state-error); }
.s-failed .v-gs { stroke: var(--svz-ground); stroke-width: 1.6; }
.s-unknown .v-body { fill: none; stroke-dasharray: 2.6 2; }
.s-unknown .v-badge { stroke-dasharray: 2 1.5; }
.s-offline .v-body { fill: var(--svz-ground); }
.s-offline .v-leg { opacity: .6; }
.a-stale .v-body { fill: url(#svz-hatch-a); stroke-dasharray: 4 2; }
.a-sub .v-body, .a-sub .v-leg { stroke-width: 1.9; }
.a-sub .v-badge { stroke-width: 1.6; }
.a-sub .v-gs { stroke-width: 1.8; }
.a-sub .v-shadow { opacity: .1; }

/* sheets */
.c-dot { fill: var(--svz-ink-2); }
.c-line { fill: none; stroke: var(--svz-ink-2); stroke-width: 1; opacity: .7; }
.c-t { font-size: 11px; font-weight: 500; fill: var(--svz-ink); }
.c-s { font-size: 10px; fill: var(--svz-ink-2); }
.c-end { text-anchor: end; }
.c-mid { text-anchor: middle; }
.v-groundline { fill: none; stroke: var(--svz-edge); stroke-width: 1; }

/* enlarged specimens keep thin rules */
.nss * { vector-effect: non-scaling-stroke; }
.nss .v-body, .nss .v-leg, .nss .v-badge, .nss .v-gs, .nss .v-mk, .nss .v-mks, .nss .v-sel, .nss .v-eyel, .nss .v-crack, .nss .v-ring, .nss .v-clock, .nss .v-clockh { stroke-width: 1.8px; }
.nss .v-gw { stroke-width: 3px; }
.nss .v-tk { stroke-width: 1.5px; }

/* mark-set switching (docs preview) */
.ms-logo .mk-ascii, .ms-logo .mk-mono, .ms-ascii .mk-logo, .ms-ascii .mk-mono, .ms-mono .mk-logo, .ms-mono .mk-ascii { display: none; }

/* motion */
@keyframes svz-bob { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-1.4px) } }
.svz-motion .v-bob { animation: svz-bob var(--svz-dur-busy) var(--svz-ease-breathe) infinite; }
.svz-reduced .v-bob { animation: none; }
@media (prefers-reduced-motion: reduce) { .svz .v-bob { animation: none; } }

/* html furniture */
.svz .tag { font-family: var(--svz-font-mono); font-size: 10px; letter-spacing: .08em; color: var(--svz-ink-2); border: 1px solid var(--svz-edge-2); border-radius: 2px; padding: 2px 6px; }
.svz .card { background: var(--svz-ground-2); border: 1px solid var(--svz-edge-2); border-radius: 2px; }
.svz .kv { display: grid; grid-template-columns: 76px minmax(0, 1fr); column-gap: 12px; row-gap: 7px; font-family: var(--svz-font-mono); font-size: 11px; }
.svz .kv .k { color: var(--svz-ink-2); }
.svz .kv .v { color: var(--svz-ink); }
.svz .eyebrow { font-family: var(--svz-font-mono); font-size: 11px; letter-spacing: .12em; color: var(--svz-ink-2); text-transform: uppercase; }
.svz .rule { border-top: 1px solid var(--svz-edge); }
.svz .cap { font-family: var(--svz-font-mono); font-size: 11px; color: var(--svz-ink-2); line-height: 1.5; }
.svz .lbl { font-family: var(--svz-font-mono); font-size: 12px; color: var(--svz-ink); font-weight: 500; }
.svz .panel { border: 1px solid var(--svz-edge); border-radius: 2px; }
.svz .unk { display: inline-flex; align-items: center; gap: 6px; color: var(--svz-state-unknown); }
.svz .unk b { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border: 1px dashed var(--svz-state-unknown); border-radius: 2px; font-weight: 600; font-size: 10px; }
.svz .st-running { color: var(--svz-state-running); } .svz .st-success { color: var(--svz-state-success); }
.svz .st-warning { color: var(--svz-state-warning); } .svz .st-attention { color: var(--svz-state-attention); } .svz .st-error { color: var(--svz-state-error); }
.svz .st-unknown { color: var(--svz-state-unknown); }
""".replace('STATIC', static_decl()).replace('DARK', theme_decl(DARK)).replace('LIGHT', theme_decl(LIGHT))


def safe_css(css):
    # the template engine reads {{ }} as holes; never let CSS contain them
    while '{{' in css or '}}' in css:
        css = css.replace('{{', '{ {').replace('}}', '} }')
    return css


DEFS = """<svg width="0" height="0" style="position: absolute; width: 0; height: 0; overflow: hidden" aria-hidden="true"><defs>
<pattern id="svz-hatch" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(-27)"><rect class="v-ft" x="-1" y="-1" width="7" height="7" style="stroke: none"></rect><path d="M0 0 V5" style="stroke: var(--svz-state-warning); stroke-width: 1; opacity: .55"></path></pattern>
<pattern id="svz-hatch-a" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(45)"><rect x="-1" y="-1" width="5" height="5" style="fill: var(--svz-ground-2)"></rect><path d="M0 0 V3" style="stroke: var(--svz-ink-2); stroke-width: .9; opacity: .7"></path></pattern>
<pattern id="svz-dots" patternUnits="userSpaceOnUse" width="4" height="4"><rect x="0" y="0" width="4" height="4" style="fill: var(--svz-face-left)"></rect><circle cx="2" cy="2" r=".7" style="fill: var(--svz-ink-2); opacity: .6"></circle></pattern>
</defs></svg>"""


def f(v):
    s = f'{v:.1f}'
    return s[:-2] if s.endswith('.0') else s


def pts(ps):
    return ' '.join(f'{f(x)},{f(y)}' for x, y in ps)


def esc(s):
    return html.escape(s, quote=True)


# ---------------------------------------------------------------- iso scene
class Iso:
    def __init__(s, ox, oy, S):
        s.ox, s.oy, s.S = ox, oy, S

    def p(s, x, y, z=0.0):
        return (s.ox + (x - y) * s.S, s.oy + (x + y) * s.S / 2 - z * s.S)

    def ell(s, x, y, z, r):
        cx, cy = s.p(x, y, z)
        rx = r * s.S * math.sqrt(2)
        return cx, cy, rx, rx / 2

    def dots(s, x0, y0, x1, y1, step=2, span=30):
        d = []
        for i in range(-span, span + 1):
            for j in range(-span, span + 1):
                sx, sy = s.p(i * step, j * step)
                if x0 + 6 < sx < x1 - 6 and y0 + 6 < sy < y1 - 6:
                    d.append(f'M{f(sx)} {f(sy)}h0')
        return f'<path class="v-dots" d="{"".join(d)}"></path>'


# ---------------------------------------------------------------- glyphs
def state_glyph(state):
    if state == 'busy':
        return '<circle r="2.3" class="v-gf"></circle>'
    if state == 'idle':
        return '<circle r="2.1" class="v-gs"></circle>'
    if state == 'approval':
        return '<path class="v-gs" d="M-1.9 3.1 V-3.2"></path><path class="v-gf" d="M-1.9 -3.2 L2.9 -1.8 L-1.9 -0.3 Z"></path>'
    if state == 'blocked':
        return '<path class="v-gs v-gw" d="M-2.9 0 H2.9"></path>'
    if state == 'stalled':
        return '<path class="v-gs" d="M-2.3 -3 H2.3 L-2.3 3 H2.3 Z"></path>'
    if state == 'failed':
        return '<path class="v-gs" d="M-2.2 -2.2 L2.2 2.2 M2.2 -2.2 L-2.2 2.2"></path>'
    if state == 'exhausted':
        return '<rect class="v-gs" x="-3.3" y="-1.9" width="5.6" height="3.8" rx=".6"></rect><rect class="v-gf" x="2.6" y="-.9" width="1.1" height="1.8"></rect>'
    if state == 'paused':
        return '<path class="v-gs" d="M-1.3 -2.5 V2.5 M1.3 -2.5 V2.5"></path>'
    if state == 'offline':
        return '<path class="v-gs" d="M-2 -1.8 A2.7 2.7 0 1 0 2 -1.8 M0 -3.3 V-.3"></path>'
    if state == 'unknown':
        return '<text class="v-gt" x="0" y="2.9">?</text>'
    return ''


def machine_glyph(state, cx, cy):
    """state LED/glyph for machine label line (r ~ 4)."""
    t = f'transform="translate({f(cx)} {f(cy)})"'
    if state == 'online':
        return f'<g {t}><circle r="3.2" class="v-ledf"></circle></g>'
    if state == 'stale':
        return f'<g {t}><circle r="3.8" class="v-leds"></circle><path class="v-leds" d="M0 -2 V0 L1.5 1"></path></g>'
    if state == 'offline':
        return f'<g {t}><path class="v-leds" d="M-2.2 -2 A3 3 0 1 0 2.2 -2 M0 -3.8 V-.4"></path></g>'
    if state == 'unknown':
        return f'<g {t}><circle r="3.8" class="v-ledd"></circle><text class="v-ledt" x="0" y="2.5">?</text></g>'
    if state == 'hub':
        return f'<g {t}><circle r="3.4" class="v-leds"></circle><circle r="1.2" class="v-ledf"></circle></g>'
    return ''


PROVIDERS = {
    'anthropic': dict(name='Anthropic', ascii='ant', mono='A'),
    'openai': dict(name='OpenAI', ascii='oai', mono='O'),
    'deepseek': dict(name='DeepSeek', ascii='dsk', mono='D'),
    'qwen': dict(name='Qwen', ascii='qwn', mono='Q'),
    'google': dict(name='Google', ascii='ggl', mono='G'),
    'unknown': dict(name='unknown', ascii='?', mono='?'),
}


def mark_logo_inner(provider):
    if provider == 'anthropic':
        return '<circle r="3.1" class="v-mks"></circle><circle r="1" class="v-mkf"></circle>'
    if provider == 'openai':
        return '<path class="v-mks" d="M-2.9 2.6 V.4 M0 2.6 V-2.6 M2.9 2.6 V-1"></path>'
    if provider == 'google':
        return '<path class="v-mks" d="M0 -3 L3.2 2.5 H-3.2 Z"></path>'
    if provider == 'deepseek':     # placeholder: half-disc
        return '<path class="v-mks" d="M-1.6 -3 A3 3 0 0 1 -1.6 3 Z"></path>'
    if provider == 'qwen':         # placeholder: 2 x 2 dots
        return ('<circle r="1.05" cx="-1.7" cy="-1.7" class="v-mkf"></circle><circle r="1.05" cx="1.7" cy="-1.7" class="v-mkf"></circle>'
                '<circle r="1.05" cx="-1.7" cy="1.7" class="v-mkf"></circle><circle r="1.05" cx="1.7" cy="1.7" class="v-mkf"></circle>')
    return '<text class="v-mkq" x="0" y="2.6">?</text>'


def mark_tile(provider, cx, cy, sset='logo', size=11):
    """mark slot centred at cx, cy. sset: logo|ascii|mono|all"""
    unk = provider == 'unknown'
    cls = 'v-mk unk' if unk else 'v-mk'
    h = size

    def one(kind):
        k0 = h / 11
        if kind == 'logo':
            w = h
            inner = mark_logo_inner(provider)
        elif kind == 'ascii':
            txt = PROVIDERS[provider]['ascii']
            w = max(h, (4.5 + len(txt) * 4.1) * k0)
            inner = (f'<text class="v-mkq" x="0" y="2.6">?</text>' if unk else
                     f'<text class="v-mkt" x="0" y="2.3">{txt}</text>')
        else:
            w = h
            inner = (f'<text class="v-mkq" x="0" y="2.6">?</text>' if unk else
                     f'<text class="v-mkm" x="0" y="3">{PROVIDERS[provider]["mono"]}</text>')
        k = h / 11
        return (f'<g class="mk-{kind}" transform="translate({f(cx)} {f(cy)})">'
                f'<rect class="{cls}" x="{f(-w / 2)}" y="{f(-h / 2)}" width="{f(w)}" height="{f(h)}" rx="1.5"></rect>'
                f'<g transform="scale({f(k) if k != 1 else 1})">{inner}</g></g>')
    if sset == 'all':
        return one('logo') + one('ascii') + one('mono')
    return one(sset)


def token(kind, cx, cy, s=7, label=False):
    if kind == 'work':
        shp = f'<rect class="v-tk k-work" x="{f(cx - s / 2)}" y="{f(cy - s / 2)}" width="{f(s)}" height="{f(s)}" rx="1"></rect>'
    elif kind == 'question':
        r = s * 0.66
        shp = f'<path class="v-tk k-question" d="M{f(cx)} {f(cy - r)} L{f(cx + r)} {f(cy)} L{f(cx)} {f(cy + r)} L{f(cx - r)} {f(cy)} Z"></path>'
    else:
        shp = f'<circle class="v-tk k-status" cx="{f(cx)}" cy="{f(cy)}" r="{f(s * 0.55)}"></circle>'
    if label:
        k = s / 7
        shp += f'<text class="v-tkl" x="{f(cx)}" y="{f(cy + 2 * k)}" style="font-size: {f(5.5 * k)}px">{kind[0].upper()}</text>'
    return shp


def ack_check(cx, cy, r=4):
    return (f'<circle class="v-ack" cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}"></circle>'
            f'<path class="v-ackg" d="M{f(cx - r * .45)} {f(cy)} L{f(cx - r * .1)} {f(cy + r * .38)} L{f(cx + r * .5)} {f(cy - r * .38)}"></path>')


def plus_badge(cx, cy, text, unk=False):
    w = 8 + len(text) * 5.6
    return (f'<g class="v-plus{" unk" if unk else ""}"><rect x="{f(cx - w / 2)}" y="{f(cy - 6.5)}" width="{f(w)}" height="13" rx="2"></rect>'
            f'<text x="{f(cx)}" y="{f(cy + 3.2)}">{text}</text></g>')


def chip(label, cx, cy, state='lease', tilt=0, scale=1):
    w = 22 + len(label) * 5.75
    h = 15
    x0, y0 = -w / 2, -h / 2
    gx = x0 + 8
    if state == 'lease':
        g = f'<circle class="v-chipf" cx="{f(gx)}" cy="0" r="2.4"></circle>'
    elif state == 'done':
        g = f'<path class="v-chipg" d="M{f(gx - 2.6)} 0 L{f(gx - .6)} 2.2 L{f(gx + 2.8)} -2.2"></path>'
    else:
        g = f'<path class="v-chipg" d="M{f(gx - 2.2)} -2.2 L{f(gx + 2.2)} 2.2 M{f(gx + 2.2)} -2.2 L{f(gx - 2.2)} 2.2"></path>'
    crack = ''
    if state == 'fail':
        cxk = x0 + w * 0.68
        crack = f'<path class="v-crack" d="M{f(cxk)} {f(y0)} L{f(cxk - 2.5)} -2 L{f(cxk + 1.5)} 1 L{f(cxk - 1)} {f(-y0)}"></path>'
    tr = f'translate({f(cx)} {f(cy)})'
    if tilt:
        tr += f' rotate({tilt})'
    if scale != 1:
        tr += f' scale({scale})'
    return (f'<g class="c-{state}" transform="{tr}"><rect class="v-chip" x="{f(x0)}" y="{f(y0)}" width="{f(w)}" height="{h}" rx="2"></rect>'
            f'{g}<text class="v-chipt" x="{f(gx + 6)}" y="3.4">{label}</text>{crack}</g>')


def chip_w(label):
    return 22 + len(label) * 5.75


# ---------------------------------------------------------------- agent
def agent(sx, sy, k=1.0, state='idle', sub=False, stale=False, provider='anthropic', mset='logo',
          carry=None, facing=1, ring=False, sel=False, bob=None, extra_cls=''):
    """Creature with feet at (sx, sy). Returns svg string."""
    if bob is None:
        bob = state == 'busy' and not stale
    cls = f'v-a s-{state}' + (' a-sub' if sub else '') + (' a-stale' if stale else '') + (f' {extra_cls}' if extra_cls else '')
    sit = state in ('idle', 'exhausted', 'offline') and not stale
    dy = 2 if sit else 0
    out = [f'<g transform="translate({f(sx)} {f(sy)}) scale({f(k)})"><g class="{cls}">']
    if sel:
        out.append('<ellipse class="v-sel" cx="0" cy="0" rx="13" ry="4.6"></ellipse>')
    elif ring or state == 'stalled':
        out.append('<ellipse class="v-ring" cx="0" cy="0" rx="12" ry="4.2"></ellipse>')
    out.append('<ellipse class="v-shadow" cx="0" cy="0" rx="8.5" ry="2.8"></ellipse>')
    body = []
    # legs
    if stale or state == 'stalled':
        body.append('<path class="v-leg" d="M-3.4 -4 L-5.6 0 M3.4 -4 L4.6 -1.2"></path>')
    elif sit:
        body.append('<path class="v-leg" d="M-6 -1.2 H-2.6 M2.6 -1.2 H6"></path>')
    else:
        body.append('<path class="v-leg" d="M-3.4 -4 V0 M3.4 -4 V0"></path>')
    by = -18 + dy
    body.append(f'<rect class="v-body" x="-8" y="{by}" width="16" height="14" rx="4.5"></rect>')
    # eyes: one expression per state (stale overrides everything: flat, frozen)
    ex = 0.9 * facing
    ey = by + 4.4
    lx, rx_ = -3.8 + ex, 3.8 + ex          # eye centres
    cy_ = ey + 1.7
    pill = lambda x, y, h=3.4: f'<rect class="v-eye" x="{f(x - .9)}" y="{f(y - h / 2)}" width="1.8" height="{f(h)}" rx=".9"></rect>'
    if state == 'unknown':
        pass
    elif stale or state == 'offline':
        body.append(f'<path class="v-eyel" d="M{f(lx - 1.3)} {f(cy_)} h2.6 M{f(rx_ - 1.3)} {f(cy_)} h2.6"></path>')
    elif state == 'failed':          # [X X]
        d = 1.35
        body.append(f'<path class="v-eyel" d="M{f(lx - d)} {f(cy_ - d)} L{f(lx + d)} {f(cy_ + d)} M{f(lx + d)} {f(cy_ - d)} L{f(lx - d)} {f(cy_ + d)} '
                    f'M{f(rx_ - d)} {f(cy_ - d)} L{f(rx_ + d)} {f(cy_ + d)} M{f(rx_ + d)} {f(cy_ - d)} L{f(rx_ - d)} {f(cy_ + d)}"></path>')
    elif state == 'blocked':         # angry: brows slant down to the centre, eyes narrowed
        body.append(f'<path class="v-eyel" d="M{f(lx - 2)} {f(cy_ - 3.6)} L{f(lx + 1.5)} {f(cy_ - 2.2)} M{f(rx_ + 2)} {f(cy_ - 3.6)} L{f(rx_ - 1.5)} {f(cy_ - 2.2)}"></path>')
        body.append(pill(lx, cy_ + .5, 2.2) + pill(rx_, cy_ + .5, 2.2))
    elif state == 'approval':        # hopeful: brows raised, eyes looking up
        body.append(f'<path class="v-eyel" d="M{f(lx - 1.6)} {f(cy_ - 3.4)} Q{f(lx)} {f(cy_ - 4.8)} {f(lx + 1.6)} {f(cy_ - 3.4)} '
                    f'M{f(rx_ - 1.6)} {f(cy_ - 3.4)} Q{f(rx_)} {f(cy_ - 4.8)} {f(rx_ + 1.6)} {f(cy_ - 3.4)}"></path>')
        body.append(pill(lx, cy_ - .8) + pill(rx_, cy_ - .8))
    elif state == 'stalled':         # stuck: wide round stare
        body.append(f'<circle class="v-eye" cx="{f(lx)}" cy="{f(cy_)}" r="1.45"></circle><circle class="v-eye" cx="{f(rx_)}" cy="{f(cy_)}" r="1.45"></circle>')
    elif state == 'exhausted':       # spent: closed, drooping
        body.append(f'<path class="v-eyel" d="M{f(lx - 1.5)} {f(cy_ - .4)} Q{f(lx)} {f(cy_ + 1.3)} {f(lx + 1.5)} {f(cy_ - .4)} '
                    f'M{f(rx_ - 1.5)} {f(cy_ - .4)} Q{f(rx_)} {f(cy_ + 1.3)} {f(rx_ + 1.5)} {f(cy_ - .4)}"></path>')
    elif state == 'paused':          # resting: half-lidded
        body.append(pill(lx, cy_ + .6, 1.6) + pill(rx_, cy_ + .6, 1.6))
    else:                            # idle, busy: open
        body.append(pill(lx, cy_) + pill(rx_, cy_))
    if state == 'failed':
        body.append(f'<path class="v-crack" style="--cc: var(--svz-state-error)" d="M-1 {by} L1.2 {by + 4.5} L-1.2 {by + 7.5} L1 {by + 14}"></path>')
    # carried token
    if carry:
        body.append(token(carry, 12.5 * facing, by + 7, 7.5))
    # ears: mark tile (left) + state badge (right)
    if not sub:
        body.append(mark_tile(provider, -6.6, by - 3.6, mset))
    show_badge = not (sub and state in ('idle', 'busy'))
    if show_badge:
        body.append(f'<g transform="translate(7.2 {f(by - 3.2)})"><circle class="v-badge" r="5.6"></circle>{state_glyph(state)}</g>')
    inner = ''.join(body)
    if stale:
        inner = f'<g transform="rotate(-7)">{inner}</g>'
    elif state == 'failed':
        inner = f'<g transform="rotate(9)">{inner}</g>'
    if bob:
        inner = f'<g class="v-bob">{inner}</g>'
    out.append(inner)
    if stale:
        out.append('<g transform="translate(-12.5 -5)"><circle class="v-clock" r="4.6"></circle><path class="v-clockh" d="M0 -2.5 V0 L1.8 1.1"></path></g>')
    out.append('</g></g>')
    return ''.join(out)


# ---------------------------------------------------------------- machine
def box(iso, x, y, w, d, h, cls='', lid=True, vents=0, z0=0.0):
    P = iso.p
    top = [P(x - w, y - d, h), P(x + w, y - d, h), P(x + w, y + d, h), P(x - w, y + d, h)]
    left = [P(x - w, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, h), P(x - w, y + d, h)]
    right = [P(x + w, y - d, z0), P(x + w, y + d, z0), P(x + w, y + d, h), P(x + w, y - d, h)]
    s = [f'<g class="{cls}">',
         f'<polygon class="v-fl" points="{pts(left)}"></polygon>',
         f'<polygon class="v-fr" points="{pts(right)}"></polygon>',
         f'<polygon class="v-ft" points="{pts(top)}"></polygon>']
    if lid and h > 0.25:
        lz = h - min(0.14, h * 0.25)
        a, b, c = P(x - w, y + d, lz), P(x + w, y + d, lz), P(x + w, y - d, lz)
        s.append(f'<path class="v-lid" d="M{f(a[0])} {f(a[1])} L{f(b[0])} {f(b[1])} L{f(c[0])} {f(c[1])}"></path>')
    for i in range(vents):
        zz = h * 0.3 + i * 0.12
        a, b = P(x + w, y - d * 0.55, zz), P(x + w, y + d * 0.1, zz)
        s.append(f'<path class="v-vent" d="M{f(a[0])} {f(a[1])} L{f(b[0])} {f(b[1])}"></path>')
    s.append('</g>')
    return ''.join(s)


FORMS = {  # half-width, half-depth, height (iso units)
    'box': (0.72, 0.72, 0.95),
    'tower': (0.6, 0.6, 1.75),
    'mini': (0.62, 0.62, 0.55),
    'slab': (0.86, 0.66, 0.3),
}


def machine(iso, x, y, form='box', state='online', sim=False, scale=1.0):
    w, d, h = FORMS[form]
    w, d, h = w * scale, d * scale, h * scale
    cls = f'm-{state}' + (' m-sim' if sim else '')
    out = [box(iso, x, y, w, d, h, cls, vents=3 if form == 'tower' else 0)]
    # LED on the left face near the front corner
    lx, ly = iso.p(x + w - 0.24 * scale, y + d, h * 0.62 if form != 'slab' else h * 0.5)
    if state == 'online':
        out.append(f'<g class="{cls}"><circle class="v-ledf" cx="{f(lx)}" cy="{f(ly)}" r="2.3"></circle></g>')
    elif state == 'stale':
        out.append(f'<g class="{cls}"><circle class="v-leds" cx="{f(lx)}" cy="{f(ly)}" r="2.3"></circle></g>')
    if sim:
        bx, by = iso.p(x - w, y + d, 0)
        out.append(f'<g class="v-simtag" transform="translate({f(bx - 4)} {f(by - 6)})"><rect x="-50" y="-6" width="50" height="12" rx="1"></rect>'
                   f'<text x="-46" y="2.6">SIMULATED</text></g>')
    return ''.join(out), (w, d, h)


def dish(cx, cy, r, normal_deg, cls=''):
    """parabolic dish seen in iso: rim ellipse whose minor axis follows the dish normal (screen degrees)."""
    rot = normal_deg + 90
    nx, ny = math.cos(math.radians(normal_deg)), math.sin(math.radians(normal_deg))
    fx, fy = cx + nx * r * 0.85, cy + ny * r * 0.85
    return (f'<g class="{cls}">'
            f'<g transform="translate({f(cx)} {f(cy)}) rotate({f(rot)})">'
            f'<ellipse class="v-dish" cx="0" cy="0" rx="{f(r)}" ry="{f(r * 0.42)}"></ellipse>'
            f'<ellipse class="v-dish-in" cx="0" cy="{f(r * 0.06)}" rx="{f(r * 0.62)}" ry="{f(r * 0.22)}"></ellipse></g>'
            f'<path class="v-mast" d="M{f(cx)} {f(cy)} L{f(fx)} {f(fy)}"></path>'
            f'<circle class="v-beacon" cx="{f(fx)}" cy="{f(fy)}" r="{f(max(1.2, r * 0.09))}"></circle></g>')


def hub(iso, x=0, y=0, scale=1.0):
    """Commander: stepped plinth, lattice radio mast, dishes, beacon."""
    k = scale
    w1, h1 = 1.1 * k, 0.32 * k
    w2, h2 = 0.78 * k, 0.56 * k
    s = [box(iso, x, y, w1, w1, h1, 'm-hub', lid=False), box(iso, x, y, w2, w2, h2, 'm-hub', lid=False, z0=h1)]
    P = iso.p
    # big dish on the plinth, front-left, looking up to the sky
    dx, dy = x - 0.42 * k, y + 0.3 * k
    b0 = P(dx, dy, h2)
    dc = P(dx, dy, h2 + 0.34 * k)
    s.append(f'<path class="v-mast" d="M{f(b0[0])} {f(b0[1])} L{f(dc[0])} {f(dc[1])}"></path>')
    big_dish = dish(dc[0], dc[1], 0.5 * k * iso.S, -128)
    # lattice mast
    z0, z1 = h2, h2 + 2.2 * k
    hb, ht = 0.3 * k, 0.07 * k
    n = 5
    lv = [(z0 + (z1 - z0) * i / n, hb + (ht - hb) * i / n) for i in range(n + 1)]
    corners = lambda hh: [(x - hh, y - hh), (x + hh, y - hh), (x + hh, y + hh), (x - hh, y + hh)]
    back, front = [], []
    for (za, ha), (zb, hb_) in zip(lv[:-1], lv[1:]):
        ca, cb = corners(ha), corners(hb_)
        for i in range(4):
            j = (i + 1) % 4
            # face i->j; faces 1->2 (x=+) and 2->3 (y=+) face the viewer
            tgt = front if i in (1, 2) else back
            A1, A2, B1, B2 = P(*ca[i], za), P(*ca[j], za), P(*cb[i], zb), P(*cb[j], zb)
            tgt.append(f'M{f(A1[0])} {f(A1[1])} L{f(B2[0])} {f(B2[1])} M{f(A2[0])} {f(A2[1])} L{f(B1[0])} {f(B1[1])}')
    rings, legs = [], []
    for zz, hh in lv:
        c = [P(cx_, cy_, zz) for cx_, cy_ in corners(hh)]
        rings.append('M' + ' L'.join(f'{f(px)} {f(py)}' for px, py in c) + ' Z')
    for i in range(4):
        a_, b_ = P(*corners(hb)[i], z0), P(*corners(ht)[i], z1)
        legs.append(f'M{f(a_[0])} {f(a_[1])} L{f(b_[0])} {f(b_[1])}')
    s.append(f'<path class="v-mast v-mast-b" d="{" ".join(back)}"></path>')
    s.append(f'<path class="v-mast" d="{" ".join(rings)}"></path>')
    s.append(f'<path class="v-mast v-mast-leg" d="{" ".join(legs)}"></path>')
    s.append(f'<path class="v-mast" d="{" ".join(front)}"></path>')
    # small dish on the mast, looking right
    md = P(x + 0.12 * k, y + 0.05 * k, z0 + (z1 - z0) * 0.62)
    s.append(dish(md[0] + 0.12 * iso.S * k, md[1], 0.24 * k * iso.S, -15))
    # mast tip + beacon
    t0, t1 = P(x, y, z1), P(x, y, z1 + 0.3 * k)
    s.append(f'<path class="v-mast" d="M{f(t0[0])} {f(t0[1])} L{f(t1[0])} {f(t1[1])}"></path>')
    rr = max(2.2, 0.075 * k * iso.S)
    s.append(f'<circle class="v-beacon-ring" cx="{f(t1[0])}" cy="{f(t1[1])}" r="{f(rr * 2.1)}"></circle>'
             f'<circle class="v-beacon" cx="{f(t1[0])}" cy="{f(t1[1])}" r="{f(rr)}"></circle>')
    s.append(big_dish)
    return ''.join(s), (w1, w1, z1 + 0.3 * k)


def road_geom(x0, y0, x1, y1, r0, r1):
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    e0 = r0 / max(abs(ux), abs(uy))
    e1 = r1 / max(abs(ux), abs(uy))
    a = (x0 + ux * e0, y0 + uy * e0)
    b = (x1 - ux * (e1 + 0.06), y1 - uy * (e1 + 0.06))
    return a, b, (ux, uy)


def road(iso, x0, y0, x1, y1, r0, r1, rw=None, quiet=False):
    """a road is a single dashed line on the ground. It starts and ends 0.05 u inside each
    footprint so the box covers the joint: no gap on any heading."""
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    m = max(abs(ux), abs(uy))
    s0 = max(0.0, r0 / m - 0.05) if r0 else 0.0
    s1 = max(0.0, r1 / m - 0.05) if r1 else 0.0
    A = iso.p(x0 + ux * s0, y0 + uy * s0)
    B = iso.p(x1 - ux * s1, y1 - uy * s1)
    return f'<path class="v-road{" r-quiet" if quiet else ""}" d="M{f(A[0])} {f(A[1])} L{f(B[0])} {f(B[1])}"></path>'


PEND = [(-4, 6.5), (5, 6.5)]   # pending-token slots, px from the controller's feet at k=1


def pending(cx, cy, k, tokens, cap=2, acked=None, unk=False, faded=None):
    """pending (unacked) messages wait at the receiving controller's feet; no inbox."""
    s = []
    for i, kd in enumerate(list(tokens)[:cap]):
        x, y = cx + PEND[i][0] * k, cy + PEND[i][1] * k
        t = token(kd, x, y, 7 * k)
        if acked == i:
            t += ack_check(x + 5 * k, y - 4 * k, 3.4 * k)
        if faded == i:
            t = f'<g style="opacity: .3">{t}</g>'
        s.append(t)
    extra = len(tokens) - cap
    if extra > 0:
        s.append(plus_badge(cx + 11 * k + 10, cy + 6.5 * k, f'+{extra}'))
    if unk:
        s.append(plus_badge(cx + 2 * k, cy + 6.5 * k, '+?', unk=True))
    return ''.join(s)


def tray_pos(x0, y0, x1, y1, r0, r1, rw=0.3):
    """inbox tray beside the road end at machine (x1,y1); returns world (tx,ty)."""
    a, b, (ux, uy) = road_geom(x0, y0, x1, y1, r0, r1)
    px, py = -uy, ux
    if px + py < 0:
        px, py = -px, -py
    return (b[0] + px * (rw + 0.36) - ux * 0.1, b[1] + py * (rw + 0.36) - uy * 0.1)


def tray(iso, tx, ty, tokens=(), cap=3, scale=1.0, acked=None, unk=False, tscale=None):
    w, d, h = 0.3 * scale, 0.22 * scale, 0.1 * scale
    P = iso.p
    left = [P(tx - w, ty + d, 0), P(tx + w, ty + d, 0), P(tx + w, ty + d, h), P(tx - w, ty + d, h)]
    right = [P(tx + w, ty - d, 0), P(tx + w, ty + d, 0), P(tx + w, ty + d, h), P(tx + w, ty - d, h)]
    top = [P(tx - w, ty - d, h), P(tx + w, ty - d, h), P(tx + w, ty + d, h), P(tx - w, ty + d, h)]
    inn = [P(tx - w * .62, ty - d * .5, h), P(tx + w * .62, ty - d * .5, h), P(tx + w * .62, ty + d * .5, h), P(tx - w * .62, ty + d * .5, h)]
    s = [f'<polygon class="v-tray" points="{pts(left)}"></polygon><polygon class="v-tray" points="{pts(right)}"></polygon>',
         f'<polygon class="v-tray" points="{pts(top)}"></polygon><polygon class="v-tray-in" points="{pts(inn)}"></polygon>']
    cx, cy = P(tx, ty, h)
    ts = scale if tscale is None else tscale
    shown = list(tokens)[:cap]
    for i, kd in enumerate(shown):
        ty_ = cy - 3 * ts - i * 6.2 * ts
        s.append(token(kd, cx, ty_, 7 * ts))
        if acked is not None and i == acked:
            s.append(ack_check(cx + 7 * ts, ty_ - 3 * ts, 3.6 * ts))
    extra = len(tokens) - cap
    if extra > 0:
        s.append(plus_badge(cx + 8 * ts + 12, cy - 3 * ts - (len(shown) - 1) * 6.2 * ts, f'+{extra}'))
    if unk:
        s.append(plus_badge(cx + 8 * ts + 12, cy - 4 * ts, '+?', unk=True))
    return ''.join(s), (cx, cy)


# ---------------------------------------------------------------- html page
def page(title, root_open, body, w, h, props=None, logic=None, extra_css=''):
    props = props or {}
    props['$preview'] = {'width': w, 'height': h}
    pj = json.dumps(props, ensure_ascii=False).replace('&', '&amp;').replace("'", '&#39;')
    css = safe_css(BASE_CSS + extra_css)
    logic = logic or "class Component extends DCLogic {\n  renderVals() {\n    return {};\n  }\n}"
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{esc(title)}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT_LINK}
<style>
{css}
</style>
</helmet>
{root_open}
{DEFS}
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{pj}'>
{logic}
</script>
</body>
</html>
"""
