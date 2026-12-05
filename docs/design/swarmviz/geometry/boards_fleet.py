from lib import *
from fleet import *

MOTION_PROPS = {"motion": {"editor": "enum", "options": ["full", "reduced"], "default": "full", "section": "Motion"}}
MOTION_LOGIC = """class Component extends DCLogic {
  renderVals() {
    const m = this.props.motion ?? 'full';
    return { motionClass: m === 'reduced' ? 'svz-reduced' : 'svz-motion' };
  }
}"""


def logo_svg(size=18):
    iso = Iso(0, 0, 4.2)
    b = box(iso, 0, 0, 1, 1, 1.1, 'm-hub', lid=False)
    return (f'<svg width="{size}" height="{size}" viewBox="-10 -9 20 20" aria-hidden="true">{b}</svg>')


def mini_svg(inner, w=14, h=14, vb=None):
    vb = vb or f'{-w / 2} {-h / 2} {w} {h}'
    return f'<svg width="{w}" height="{h}" viewBox="{vb}" aria-hidden="true" style="flex: none">{inner}</svg>'


def state_pill(state, label=None):
    """html inline: badge glyph + word, in the state's color"""
    cls = {'busy': 'st-running', 'idle': '', 'approval': 'st-attention', 'blocked': 'st-attention', 'stalled': 'st-attention',
           'exhausted': 'st-warning', 'failed': 'st-error', 'paused': '', 'offline': '', 'unknown': 'st-unknown'}[state]
    g = f'<g class="s-{state}"><circle class="v-badge" r="5.4"></circle>{state_glyph(state)}</g>'
    return (f'<span class="mono {cls}" style="display: inline-flex; align-items: center; gap: 6px; font-size: 11px">'
            f'{mini_svg(g, 13, 13)}{label or state}</span>')


def header(title_right, w, compact=False):
    pad = '0 16px' if compact else '0 24px'
    h = 48 if compact else 52
    return f"""<header style="position: absolute; left: 0; top: 0; width: {w}px; height: {h}px; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: {pad}; border-bottom: 1px solid var(--svz-edge)">
<div style="display: flex; align-items: center; gap: 10px">{logo_svg()}<span style="font-size: 14px; font-weight: 600; letter-spacing: -.01em">SwarmViz</span><span style="font-size: 14px; color: var(--svz-ink-2)">/</span><span style="font-size: 14px">Fleet</span></div>
<div class="mono" style="display: flex; align-items: center; gap: {12 if compact else 20}px; font-size: 11px; color: var(--svz-ink-2)">{title_right}</div>
</header>"""


def card_inner(sheet=False):
    mark = f'<svg width="24" height="24" viewBox="-12 -12 24 24" aria-hidden="true" style="flex: none"><g transform="scale(2)">{mark_tile("anthropic", 0, 0)}</g></svg>'
    return f"""<div style="display: flex; align-items: center; gap: 10px">
{mark}
<div style="display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0">
<span class="lbl">den-tower / controller</span>
<span class="cap">3 sub-agents · 1 stalled</span>
</div>
{state_pill('busy')}
</div>
<div class="rule"></div>
<div class="kv">
<span class="k">provider</span><span class="v">Anthropic</span>
<span class="k">model</span><span class="v">claude-opus-5-5</span>
<span class="k">harness</span><span class="v">Claude Code</span>
<span class="k">effort</span><span class="v">high</span>
<span class="k">task</span><span class="v">PAN-101 · lease 12m left</span>
<span class="k">usage</span><span class="v">5h window · resets 16:40</span>
</div>
<div style="display: flex; align-items: center; gap: 10px; padding-left: 88px">
<div style="flex: 1; height: 4px; background: var(--svz-edge); position: relative"><div style="position: absolute; left: 0; top: 0; bottom: 0; width: 58%; background: var(--svz-ink-2)"></div></div>
<span class="mono" style="font-size: 11px; color: var(--svz-ink)">58%</span>
</div>"""


def legend(compact=False):
    def it(svg, label):
        return f'<span style="display: inline-flex; align-items: center; gap: 6px">{svg}{label}</span>'
    tk = lambda kd: mini_svg(token(kd, 0, 0, 8), 12, 12)
    sg = lambda st: mini_svg(f'<g class="s-{st}"><circle class="v-badge" r="5.4"></circle>{state_glyph(st)}</g>', 13, 13)
    stale = mini_svg('<circle class="v-clock" r="5"></circle><path class="v-clockh" d="M0 -2.7 V0 L2 1.2"></path>', 13, 13)
    gap = 14
    return f"""<div class="mono" style="position: absolute; left: 24px; bottom: 20px; display: flex; align-items: center; gap: 28px; font-size: 11px; color: var(--svz-ink-2)">
<div style="display: flex; align-items: center; gap: {gap}px"><span class="eyebrow" style="font-size: 10px">Messages</span>{it(tk('work'), 'work')}{it(tk('question'), 'question')}{it(tk('status'), 'status')}</div>
<div style="display: flex; align-items: center; gap: {gap}px"><span class="eyebrow" style="font-size: 10px">Agents</span>{it(sg('busy'), 'busy')}{it(sg('stalled'), 'stalled')}{it(sg('exhausted'), 'exhausted')}{it(stale, 'stale data')}</div>
</div>"""


def fleet_desktop(theme):
    W, H, HH = 1440, 900, 52
    iso = Iso(720, 440, 48)
    body, A = sample_fleet(iso, SAMPLE_DESKTOP, k=1.0, dot_box=(0, 0, W, H - HH))
    # card + leader
    cx, cy = A['den_ctrl']
    card_left, card_top, card_w = 1112, 104, 300
    card_bottom_svg = card_top - HH + 150
    lead = (f'<path class="v-lead" d="M{f(cx + 13)} {f(cy - 14)} L{f(cx + 40)} {f(cy - 14)} L{f(cx + 40)} {f(card_bottom_svg)}"></path>')
    right = ('<span>3 machines</span><span>8 agents</span><span>1 pending</span>'
             '<span style="display: inline-flex; align-items: center; gap: 6px"><span style="width: 6px; height: 6px; border-radius: 50%; background: var(--svz-state-success)"></span>updated 2s ago</span>'
             '<span class="tag">SAMPLE DATA</span>')
    html_ = f"""{header(right, W)}
<svg width="{W}" height="{H - HH}" viewBox="0 0 {W} {H - HH}" style="position: absolute; left: 0; top: {HH}px" role="img" aria-label="Fleet: commander hub with three machines. den-tower online, controller busy with three sub-agents, one stalled, one pending work message. shelf-mini online, controller carrying a question to the hub, two idle sub-agents. attic-laptop stale, controller exhausted.">
{body}
{lead}
</svg>
<div class="card" style="position: absolute; left: {card_left}px; top: {card_top}px; width: {card_w}px; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 12px">
{card_inner()}
</div>
{legend()}"""
    root = f'<div class="svz svz-{theme} {{{{motionClass}}}}" style="position: relative; width: {W}px; height: {H}px; overflow: hidden">'
    return page(f'Fleet · {theme} · 1440', root, html_, W, H, dict(MOTION_PROPS), MOTION_LOGIC)


def fleet_phone(theme):
    W, H, HH = 390, 844, 48
    SH = 40          # status strip
    stage_h = 420
    iso = Iso(195, 222, 24)
    body, A = sample_fleet(iso, SAMPLE_PHONE, k=0.82, dot_box=(0, 0, W, stage_h), walker_t=0.36, hub_meta='hub')
    right = '<span class="tag">SAMPLE</span>'
    dot = lambda c: f'<span style="width: 6px; height: 6px; border-radius: 50%; background: var(--svz-state-{c}); flex: none"></span>'
    clock = mini_svg('<circle class="v-clock" r="5"></circle><path class="v-clockh" d="M0 -2.7 V0 L2 1.2"></path>', 13, 13)
    strip = f"""<div class="mono" style="position: absolute; left: 0; top: {HH}px; width: {W}px; height: {SH}px; display: flex; align-items: center; gap: 16px; padding: 0 16px; font-size: 11px; color: var(--svz-ink-2); border-bottom: 1px solid var(--svz-edge)">
<span style="display: inline-flex; align-items: center; gap: 6px">{dot('success')}2 online</span>
<span class="st-warning" style="display: inline-flex; align-items: center; gap: 6px">{clock}1 stale</span>
<span style="display: inline-flex; align-items: center; gap: 6px">{mini_svg(token('work', 0, 0, 8), 12, 12)}1 pending</span>
<span style="margin-left: auto">8 agents</span>
</div>"""
    sheet_top = HH + SH + stage_h
    sheet = f"""<div style="position: absolute; left: 0; top: {sheet_top}px; width: {W}px; height: {H - sheet_top}px; background: var(--svz-ground-2); border-top: 1px solid var(--svz-edge-2); padding: 10px 16px 24px; display: flex; flex-direction: column; gap: 12px">
<div style="align-self: center; width: 36px; height: 3px; background: var(--svz-edge-2); border-radius: 2px"></div>
{card_inner(sheet=True)}
<div style="display: flex; gap: 8px; margin-top: auto">
<button type="button" class="mono" style="flex: 1; height: 44px; background: transparent; color: var(--svz-ink); border: 1px solid var(--svz-edge-2); border-radius: 2px; font-size: 12px">Open task</button>
<button type="button" class="mono" style="flex: 1; height: 44px; background: transparent; color: var(--svz-ink); border: 1px solid var(--svz-edge-2); border-radius: 2px; font-size: 12px">Sub-agents (3)</button>
</div>
</div>"""
    html_ = f"""{header(right, W, compact=True)}
{strip}
<svg width="{W}" height="{stage_h}" viewBox="0 0 {W} {stage_h}" style="position: absolute; left: 0; top: {HH + SH}px" role="img" aria-label="Fleet at phone width: commander hub with den-tower, shelf-mini and attic-laptop.">
{body}
</svg>
{sheet}"""
    root = f'<div class="svz svz-{theme} {{{{motionClass}}}}" style="position: relative; width: {W}px; height: {H}px; overflow: hidden">'
    return page(f'Fleet · {theme} · 390', root, html_, W, H, dict(MOTION_PROPS), MOTION_LOGIC)


def fleet_density(theme='dark'):
    W, H, HH = 1440, 900, 52
    iso = Iso(720, 436, 30)
    body, stats, pos = density_fleet(iso, dot_box=(0, 0, W, H - HH))
    right = (f'<span>12 machines</span><span>{stats["agents"]} agents</span><span>{stats["sim"]} simulated</span><span>{stats["pending"]} pending</span>'
             '<span style="display: inline-flex; align-items: center; gap: 6px"><span style="width: 6px; height: 6px; border-radius: 50%; background: var(--svz-state-success)"></span>updated 1s ago</span>'
             '<span class="tag">SAMPLE DATA</span>')
    html_ = f"""{header(right, W)}
<svg width="{W}" height="{H - HH}" viewBox="0 0 {W} {H - HH}" style="position: absolute; left: 0; top: {HH}px" role="img" aria-label="Fleet at scale: commander hub with twelve machines and sixty agents.">
{body}
</svg>
{legend()}"""
    root = f'<div class="svz svz-{theme} {{{{motionClass}}}}" style="position: relative; width: {W}px; height: {H}px; overflow: hidden">'
    return page('Fleet · density · 12 machines', root, html_, W, H, dict(MOTION_PROPS), MOTION_LOGIC), stats
