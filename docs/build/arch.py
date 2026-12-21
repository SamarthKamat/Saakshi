# Draws the architecture diagram as one SVG inside an HTML page (rendered to PNG by shot.cjs):
#   python3 arch.py && node shot.cjs architecture.html ../architecture.png 1600 660 2
import re

INK, INK2, ACC, ACCINK, SOFT, PAPER, LINE = '#14201b', '#46544d', '#17795e', '#0d5944', '#d9eee5', '#f2f5f1', '#c9d3cd'
DARK, DARK2, DARKLINE, MINT, MINT2 = '#0f1914', '#17352b', '#2a5a48', '#7fe0bd', '#a8dcc8'
out = []

THEMES = {
    'light':  dict(fill='#ffffff', stroke=LINE, sw=1.5, title=INK, text=INK2, bbg=SOFT, bfg=ACCINK, dash=False),
    'strong': dict(fill='#ffffff', stroke=INK, sw=2, title=INK, text=INK2, bbg=SOFT, bfg=ACCINK, dash=False),
    'soft':   dict(fill=SOFT, stroke=ACC, sw=1.5, title=ACCINK, text='#2c4a3f', bbg='#ffffff', bfg=ACCINK, dash=False),
    'dark':   dict(fill=DARK, stroke=DARK, sw=0, title='#ffffff', text=MINT2, bbg=DARK2, bfg=MINT, dash=False),
    'dashed': dict(fill='#fbfcfb', stroke='#aab6af', sw=1.5, title=INK, text=INK2, bbg='#e9eeeb', bfg=INK2, dash=True),
}


def icon_inner(name):
    s = open(f'icons/{name}.svg').read()
    return re.search(r'<svg[^>]*>(.*)</svg>', s, re.S).group(1)


def ic(name, x, y, size, color):
    out.append(f'<svg x="{x:.1f}" y="{y:.1f}" width="{size:.1f}" height="{size:.1f}" viewBox="0 0 256 256" fill="{color}">{icon_inner(name)}</svg>')


def badge(name, cx, cy, r, bg, fg):
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{bg}"/>')
    ic(name, cx - r * 0.6, cy - r * 0.6, r * 1.2, fg)


def box(x, y, w, h, title, lines=(), icon=None, theme='light', tsize=19, lead=56):
    t = THEMES[theme]
    d = ' stroke-dasharray="7 6"' if t['dash'] else ''
    if theme != 'dark':  # soft lift under every card
        out.append(f'<rect x="{x}" y="{y + 3}" width="{w}" height="{h}" rx="12" fill="#14201b" opacity="0.06"/>')
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{t["fill"]}" stroke="{t["stroke"]}" stroke-width="{t["sw"]}"{d}/>')
    tx = x + 16
    if icon:
        badge(icon, x + 30, y + 28, 15, t['bbg'], t['bfg'])
        tx = x + 54
    out.append(f'<text x="{tx}" y="{y + 34}" font-size="{tsize}" font-weight="650" fill="{t["title"]}">{title}</text>')
    for i, l in enumerate(lines):
        out.append(f'<text x="{x + 16}" y="{y + lead + 8 + i * 21}" font-size="15" fill="{t["text"]}">{l}</text>')


def arrow(x1, y1, x2, y2, color=INK2, marker='ah', dash=False):
    d = ' stroke-dasharray="6 5"' if dash else ''
    out.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="2"{d} marker-end="url(#{marker})"/>')


def label(x, y, t, anchor='middle', size=13.5, color=INK2, weight=500):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" fill="{color}" font-weight="{weight}">{t}</text>')


# ---------- the phone ----------
out.append(f'<rect x="20" y="20" width="1130" height="590" rx="22" fill="{PAPER}" stroke="{INK}" stroke-width="2.5"/>')
out.append('<ellipse cx="760" cy="360" rx="360" ry="250" fill="url(#glow)"/>')
ic('DeviceMobile', 46, 40, 28, INK)
out.append(f'<text x="80" y="62" font-size="22" font-weight="700" fill="{INK}">Worker\u2019s phone</text>')
out.append(f'<text x="254" y="62" font-size="16" fill="{INK2}">a web app: no install, works through a weak network, decides everything on the device</text>')

# inputs
box(48, 100, 160, 100, 'Voice', ['hi-IN and en-IN', 'with confidence'], icon='Microphone')
box(48, 245, 160, 100, 'Camera', ['photos and', 'documents'], icon='Camera')
box(48, 470, 160, 80, 'Keypad', ['typed values'], icon='TextAa')
# readers
box(246, 100, 214, 120, 'Utterance parser', ['Hindi and English numbers', 'Devanagari, negation,', 'several fields at once'], icon='Translate', tsize=18)
box(246, 245, 214, 120, 'Photo checks', ['blur, glare, darkness', 'SHA-256 and dHash', 'geofence'], icon='MagnifyingGlass')
box(246, 390, 214, 100, 'On-device reader', ['barcode, QR, 7-segment', 'reads nothing if unsure'], icon='Barcode', tsize=18)
arrow(208, 150, 244, 150); arrow(208, 295, 244, 295); arrow(353, 365, 353, 388)

# event log: the dark core, with its hash chain drawn in
box(498, 100, 150, 450, 'Event log', ['append-only,', 'saved after', 'every event'], icon='Stack', theme='dark')
chain = [('#8', 'e032ffa1'), ('#9', 'f749a47d'), ('#10', 'ebe800a1')]
for i, (n, h) in enumerate(chain):
    y = 236 + i * 58
    out.append(f'<rect x="512" y="{y}" width="122" height="40" rx="8" fill="{DARK2}" stroke="{DARKLINE}"/>')
    out.append(f'<text x="522" y="{y + 16}" font-size="11.5" font-weight="600" fill="#ffffff">event {n}</text>')
    out.append(f'<text x="522" y="{y + 32}" font-family="IBM Plex Mono" font-size="12" fill="{MINT}">{h}\u2026</text>')
    if i:
        out.append(f'<line x1="573" y1="{y - 18}" x2="573" y2="{y}" stroke="{MINT}" stroke-width="2"/>')
        ic('Link', 565, y - 17, 16, MINT)
out.append(f'<text x="514" y="428" font-size="12.5" fill="{MINT2}">each hash covers the</text>')
out.append(f'<text x="514" y="445" font-size="12.5" fill="{MINT2}">one before it</text>')
for i, l in enumerate(['utterances, photos,', 'keys, reviews, exit']):
    out.append(f'<text x="514" y="{492 + i * 21}" font-size="14" fill="#ffffff" opacity="0.88">{l}</text>')
arrow(460, 160, 496, 160); arrow(460, 440, 496, 440); arrow(208, 510, 496, 510)

# task pack + engine (the other half of the core)
box(686, 100, 230, 96, 'Task pack (JSON)', ['steps, fields, rules,', 'who may conclude what'], icon='Package', theme='soft', lead=52)
out.append(f'<rect x="686" y="228" width="230" height="322" rx="12" fill="{DARK}"/>')
badge('Code', 716, 256, 15, DARK2, MINT)
out.append(f'<text x="740" y="262" font-size="19" font-weight="650" fill="#ffffff">Engine</text>')
out.append(f'<text x="702" y="288" font-size="14.5" fill="{MINT2}">deterministic replay</text>')
for i, (t, icn) in enumerate([('Claims and agreement', 'Scales'), ('Rules and calculations', 'Calculator'), ('Observation Guard', 'ShieldCheck'), ('Exit gate', 'SignOut')]):
    y = 302 + i * 60
    out.append(f'<rect x="700" y="{y}" width="202" height="48" rx="9" fill="{DARK2}" stroke="{DARKLINE}"/>')
    ic(icn, 711, y + 14, 19, MINT)
    out.append(f'<text x="739" y="{y + 30}" font-size="15" font-weight="550" fill="#ffffff">{t}</text>')
arrow(801, 196, 801, 226, color=ACC, marker='ahj'); arrow(648, 325, 684, 325, color=ACC, marker='ahj')

# outputs, all fed by the engine
box(954, 228, 176, 100, 'Copilot', ['Hindi or English,', 'spoken and written'], icon='ChatCircleDots')
box(954, 340, 176, 100, 'Dossier', ['JSON, HTML, PDF;', 'every field with proof'], icon='FileText')
box(954, 452, 176, 98, 'Saved visits', ['stay in the browser,', 'resume after a break'], icon='ArrowsClockwise')
arrow(916, 278, 952, 278, color=ACC, marker='ahj'); arrow(916, 390, 952, 390, color=ACC, marker='ahj'); arrow(916, 501, 952, 501, color=ACC, marker='ahj')

# off the phone
box(1190, 100, 390, 120, 'Optional cloud, in production', ['Indian-language speech-to-text; a vision', 'read for photos the phone could not read'], icon='Cloud', theme='dashed')
box(1190, 300, 390, 130, 'Reviewer desk', ['review queue, conflicts first; escalations', 'to the Junior Engineer, vigilance, billing,', 'structural engineer'], icon='UserGear', theme='soft')
box(1190, 445, 390, 130, 'Server: fingerprints only', ['hash-chain checkpoints and photo hashes;', 'verify recomputes the chain and compares;', 'no words, photos or locations'], icon='Fingerprint', theme='strong')
arrow(1130, 390, 1188, 390)
arrow(1130, 510, 1188, 510)

# key
ky = 640
out.append(f'<rect x="20" y="{ky - 12}" width="16" height="16" rx="4" fill="{DARK}"/>')
label(44, ky + 1, 'the deterministic core: every decision is made here, on the phone', anchor='start', size=14.5)
out.append(f'<rect x="512" y="{ky - 12}" width="16" height="16" rx="4" fill="{SOFT}" stroke="{ACC}" stroke-width="1.5"/>')
label(536, ky + 1, 'set by people: the task pack and the review', anchor='start', size=14.5)
out.append(f'<rect x="842" y="{ky - 12}" width="16" height="16" rx="4" fill="#fbfcfb" stroke="#aab6af" stroke-width="1.5" stroke-dasharray="4 3"/>')
label(866, ky + 1, 'optional, priced in the cost model; everything else runs in the prototype today', anchor='start', size=14.5)

svg = '\n'.join(out)
html = f'''<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="fonts.css">
<style>html,body{{margin:0;background:#fff}} svg{{display:block;font-family:Outfit,'Noto Sans Devanagari',sans-serif}}</style></head>
<body><svg id="d" xmlns="http://www.w3.org/2000/svg" width="1600" height="660" viewBox="0 0 1600 660">
<defs>
<marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{INK2}"/></marker>
<marker id="ahj" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{ACC}"/></marker>
<radialGradient id="glow"><stop offset="0" stop-color="#17795e" stop-opacity="0.16"/><stop offset="1" stop-color="#17795e" stop-opacity="0"/></radialGradient>
</defs>
{svg}</svg></body></html>'''
open('architecture.html', 'w').write(html)
