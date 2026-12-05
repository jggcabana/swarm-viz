from lib import *
from sheet import *

W, H = 1440, 1480


def lum(h):
    h = h.lstrip('#')
    r, g, b = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    fn = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * fn(r) + 0.7152 * fn(g) + 0.0722 * fn(b)


def cr(a, b):
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


GROUPS = [
    ('Structure', ['ground', 'ground-2', 'ink', 'ink-2', 'edge', 'edge-2', 'face-top', 'face-left', 'face-right', 'road']),
    ('State', ['state-running', 'state-success', 'state-warning', 'state-attention', 'state-error', 'state-unknown']),
    ('Message kind', ['msg-work', 'msg-question', 'msg-status']),
]
TEXTY = {'ink': 4.5, 'ink-2': 4.5}
ROLES = {'ground': 'stage background', 'ground-2': 'cards, bodies, tiles', 'ink': 'primary text', 'ink-2': 'secondary text, glyph rules',
         'edge': 'thin rules', 'edge-2': 'box edges, borders', 'face-top': 'machine top', 'face-left': 'machine left face',
         'face-right': 'machine right face', 'road': 'road surface'}


def swatches(theme, t):
    groups = []
    g0 = t['ground']
    for gname, keys in GROUPS:
        rows = []
        for k in keys:
            v = t[k]
            if k in ('ink', 'ink-2') or k.startswith('state') or k.startswith('msg'):
                ratio = cr(v, g0)
                need = 4.5
                ok = 'AA text' if ratio >= 4.5 else ('3:1 mark' if ratio >= 3 else 'fails')
                r = f'{ratio:.1f}:1 · {ok}'
            elif k == 'ground':
                r = 'reference'
            else:
                r = ROLES.get(k, '')
            rows.append(f'<div style="display: flex; align-items: center; gap: 10px; min-width: 0; height: 30px">'
                        f'<span style="width: 24px; height: 24px; flex: none; background: {v}; border: 1px solid var(--svz-edge-2); border-radius: 2px"></span>'
                        f'<div style="display: flex; flex-direction: column; min-width: 0"><span class="mono" style="font-size: 12px; color: var(--svz-ink)">--svz-{k}</span>'
                        f'<span class="mono" style="font-size: 10.5px; color: var(--svz-ink-2)">{v} · {r}</span></div></div>')
        groups.append(f'<div style="display: flex; flex-direction: column; gap: 8px"><span class="eyebrow" style="font-size: 10px">{gname}</span>'
                      f'<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 16px">{"".join(rows)}</div></div>')
    return (f'<section class="svz-{theme} panel" style="padding: 18px 20px 20px; display: flex; flex-direction: column; gap: 18px; flex: 1; min-width: 0">'
            f'<div style="display: flex; justify-content: space-between; align-items: baseline"><span class="eyebrow">{theme} theme</span>'
            f'<span class="cap">ratios vs --svz-ground</span></div>{"".join(groups)}</section>')


def code_base():
    L = ['<span class="c">/* tokens.css · SwarmViz */</span>', '.svz, [data-svz] {',
         f'  --svz-font-sans: {FONT_SANS};', f'  --svz-font-mono: {FONT_MONO};', '']
    L.append('  <span class="c">/* durations */</span>')
    for k, v, use in MOTION:
        L.append(f'  --svz-{k}: {v}; <span class="c">/* {use} */</span>')
    L.append('')
    L.append('  <span class="c">/* easing */</span>')
    for k, v, use in EASING:
        L.append(f'  --svz-{k}: {v}; <span class="c">/* {use} */</span>')
    L.append('')
    L.append('  <span class="c">/* sizes */</span>')
    for k, v, use in SIZES:
        L.append(f'  --svz-{k}: {v}; <span class="c">/* {use} */</span>')
    L.append('}')
    L.append('')
    L.append('@media (prefers-reduced-motion: reduce) {')
    L.append('  .svz { --svz-dur-busy: 0ms; --svz-dur-drift: 0ms; }')
    L.append('  <span class="c">/* events use --svz-dur-xfade only */</span>')
    L.append('}')
    return '\n'.join(L)


def code_theme(theme, t):
    sel = f'.svz-{theme}, [data-svz-theme="{theme}"]'
    L = [f'{sel} {{']
    for gname, keys in GROUPS:
        L.append(f'  <span class="c">/* {gname.lower()} */</span>')
        for k in keys:
            v = t[k]
            sw = f'<span style="display: inline-block; width: 9px; height: 9px; background: {v}; border: 1px solid var(--svz-edge-2); margin-right: 6px; vertical-align: 0"></span>'
            L.append(f'  --svz-{k}: {sw}{v};')
        L.append('')
    L[-1] = '}'
    return '\n'.join(L)


def build():
    css = """
.tk-code { margin: 0; padding: 16px 18px; font: 12px/1.65 var(--svz-font-mono); color: var(--svz-ink); background: var(--svz-ground-2); border: 1px solid var(--svz-edge); border-radius: 2px; white-space: pre-wrap; overflow-wrap: anywhere; }
.tk-code .c { color: var(--svz-ink-2); }
"""
    right = code_chip('&lt;div class="svz svz-dark"&gt; … &lt;/div&gt;\n&lt;div data-svz data-svz-theme="light"&gt; … &lt;/div&gt;')
    body = f"""{sheet_head('Tokens', '--svz-* custom properties', 'One file, two themes. Structure is neutral; color is spent only on state and on message kind. Every state color and message color clears 4.5:1 against the ground in both themes, so the same token can draw a mark or label it.', right)}
<div style="display: flex; gap: 24px">
{swatches('dark', DARK)}
{swatches('light', LIGHT)}
</div>
{panel('tokens.css', f'<div style="display: grid; grid-template-columns: 1.5fr 1fr 1fr; gap: 16px; align-items: start"><pre class="tk-code"><code>{code_base()}</code></pre><pre class="tk-code"><code>{code_theme("dark", DARK)}</code></pre><pre class="tk-code"><code>{code_theme("light", LIGHT)}</code></pre></div>', note='copy as is; override any token per container')}"""
    return page('Design tokens · --svz-*', sheet_root(W, H), body, W, H, dict(THEME_PROPS), THEME_LOGIC, extra_css=css)
