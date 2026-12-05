import sys, os, json, datetime
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
PROJ = ROOT + '/project'
os.makedirs(PROJ, exist_ok=True)

BOARDS = [  # file, title, x, y, w, h, extra
    ('Main.dc.html', 'Fleet · dark · 1440', 0, 0, 1440, 900, {}),
    ('FleetLight.dc.html', 'Fleet · light · 1440', 1520, 0, 1440, 900, {}),
    ('FleetPhoneDark.dc.html', 'Fleet · dark · 390', 3040, 0, 390, 844, {}),
    ('FleetPhoneLight.dc.html', 'Fleet · light · 390', 3510, 0, 390, 844, {}),
    ('FleetDensity.dc.html', 'Fleet · density · 12 machines, 60 agents', 3980, 0, 1440, 900, {}),
    ('Machine.dc.html', 'Machine · anatomy', 0, 1320, 1440, 1180, {}),
    ('Agent.dc.html', 'Agent · anatomy', 1520, 1320, 1440, 1260, {}),
    ('Parts.dc.html', 'Tokens, task chips, marks, card', 3040, 1320, 1440, 1180, {}),
    ('Motion.dc.html', 'Motion storyboards 1–5', 0, 3000, 1440, 1640, {}),
    ('Docs.dc.html', 'Docs · Fleet (shadcn-style)', 1520, 3000, 1440, 2000, {'expand': 'fill', 'is_interactive': True}),
    ('Tokens.dc.html', 'Design tokens · --svz-*', 3040, 3000, 1440, 1420, {}),
]


def write_index():
    boards, order = {}, []
    for fn, title, x, y, w, h, extra in BOARDS:
        e = {'x': x, 'y': y, 'w': w, 'h': h, 'title': title}
        e.update(extra)
        boards[fn] = e
        order.append(fn)
    idx = {
        'v': 3,
        'createdOnFiles': {'v': 1, 'at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')},
        'title': 'SwarmViz — visual language',
        'launch': {'view': 'canvas'},
        'pages': [],
        'boards': boards,
        'order': order,
        'notes': {
            'rowA': {'x': 0, 'y': -300, 'text': 'Fleet stage — key frames', 'kind': 'title1', 'maxW': 5420},
            'rowB': {'x': 0, 'y': 1020, 'text': 'Primitives — anatomy', 'kind': 'title1', 'maxW': 4480},
            'rowC': {'x': 0, 'y': 2700, 'text': 'Motion, docs and tokens', 'kind': 'title1', 'maxW': 4480},
        },
        'designSystems': [],
    }
    open(PROJ + '/canvas.json', 'w').write(json.dumps(idx, indent=1, ensure_ascii=False))


def w(fn, html):
    open(PROJ + '/' + fn, 'w').write(html)
    print(fn, len(html))


which = sys.argv[1]
if which == 'index':
    write_index()
elif which == 'Main':
    from boards_fleet import fleet_desktop
    w('Main.dc.html', fleet_desktop('dark'))
elif which == 'FleetLight':
    from boards_fleet import fleet_desktop
    w('FleetLight.dc.html', fleet_desktop('light'))
elif which == 'FleetPhoneDark':
    from boards_fleet import fleet_phone
    w('FleetPhoneDark.dc.html', fleet_phone('dark'))
elif which == 'FleetPhoneLight':
    from boards_fleet import fleet_phone
    w('FleetPhoneLight.dc.html', fleet_phone('light'))
elif which == 'FleetDensity':
    from boards_fleet import fleet_density
    html, stats = fleet_density('dark')
    print(stats)
    w('FleetDensity.dc.html', html)
else:
    mod = __import__('boards_' + which.lower())
    w(which + '.dc.html', mod.build())
