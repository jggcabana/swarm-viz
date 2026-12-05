from lib import *

THEME_PROPS = {"theme": {"editor": "enum", "options": ["dark", "light"], "default": "dark", "section": "Theme"}}
THEME_LOGIC = """class Component extends DCLogic {
  renderVals() {
    const t = this.props.theme ?? 'dark';
    return { themeClass: t === 'light' ? 'svz-light' : 'svz-dark' };
  }
}"""


def sheet_root(W, H):
    return (f'<div class="svz {{{{themeClass}}}} svz-motion" style="position: relative; width: {W}px; height: {H}px; '
            f'padding: 48px 56px; display: flex; flex-direction: column; gap: 24px; overflow: hidden">')


def sheet_page(title, W, H, body):
    return page(title, sheet_root(W, H), body, W, H, dict(THEME_PROPS), THEME_LOGIC)


def sheet_head(eyebrow, title, desc, right=''):
    return f"""<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 48px">
<div style="display: flex; flex-direction: column; gap: 10px; max-width: 760px">
<span class="eyebrow">{eyebrow}</span>
<h1 style="margin: 0; font-size: 40px; line-height: 1.05; font-weight: 600; letter-spacing: -.02em">{title}</h1>
<p style="margin: 0; font-size: 15px; line-height: 1.55; color: var(--svz-ink-2); text-wrap: pretty">{desc}</p>
</div>
{right}
</div>"""


def code_chip(text):
    return (f'<div class="mono" style="font-size: 12px; line-height: 1.6; color: var(--svz-ink-2); border: 1px solid var(--svz-edge); '
            f'border-radius: 2px; padding: 10px 14px; white-space: pre">{text}</div>')


def panel(title, inner, style='', note=''):
    n = f'<span class="cap">{note}</span>' if note else ''
    return (f'<section class="panel" style="padding: 18px 20px 20px; display: flex; flex-direction: column; gap: 14px; min-width: 0; {style}">'
            f'<div style="display: flex; justify-content: space-between; align-items: baseline; gap: 16px"><span class="eyebrow">{title}</span>{n}</div>{inner}</section>')


def cell(svg, name, lines, w=None):
    ww = f'width: {w}px; ' if w else ''
    ls = ''.join(f'<span class="cap">{l}</span>' for l in lines)
    return (f'<div style="{ww}display: flex; flex-direction: column; gap: 4px; min-width: 0">{svg}'
            f'<span class="lbl" style="margin-top: 6px">{name}</span>{ls}</div>')


def svgbox(inner, w, h, label='', vb=None):
    vb = vb or f'0 0 {w} {h}'
    a = f'role="img" aria-label="{esc(label)}"' if label else 'aria-hidden="true"'
    return f'<svg width="{w}" height="{h}" viewBox="{vb}" {a} style="display: block; overflow: visible">{inner}</svg>'


def callout(tx, ty, lx, ly, title, sub='', side='right', elbow=None):
    """dot at target, leader to label at (lx, ly)."""
    ex = elbow if elbow is not None else (lx - 10 if side == 'right' else lx + 10)
    d = f'M{f(tx)} {f(ty)} L{f(ex)} {f(ly)} L{f(lx - 4 if side == "right" else lx + 4)} {f(ly)}'
    anchor = '' if side == 'right' else ' c-end'
    s = [f'<circle class="c-dot" cx="{f(tx)}" cy="{f(ty)}" r="2.2"></circle>',
         f'<path class="c-line" d="{d}"></path>',
         f'<text class="c-t{anchor}" x="{f(lx)}" y="{f(ly + 4)}">{title}</text>']
    if sub:
        s.append(f'<text class="c-s{anchor}" x="{f(lx)}" y="{f(ly + 18)}">{sub}</text>')
    return ''.join(s)


def ground_ellipse(cx, cy, rx=34, ry=11):
    return f'<ellipse class="v-groundline" cx="{f(cx)}" cy="{f(cy)}" rx="{rx}" ry="{ry}"></ellipse>'
