"""Lays out the demo video: where the title, the recording and the end card sit, when each narration
line plays, where the camera pushes in, when the on-screen cards and sound cues appear, and the
subtitles. Writes timeline.json, overlays.json and saakshi-demo.srt for video.py and audio.py."""
import json
import os
import re
from PIL import Image, ImageChops, ImageStat

HERE = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(HERE, *a)
W, H, FPS = 1920, 1080, 30

idx = json.load(open(P('cap/index.json')))
dur = json.load(open(P('narration/durations.json')))
lines = json.load(open(P('cues.json')))['cues']
start, end = idx['marks']['start'], idx['marks']['end']
span = end - start
frames = idx['frames']
ftimes = [t for _, t in frames]

TITLE_IRIS = 11.6          # the lens opens onto the site here
IRIS = 1.0
REC0 = TITLE_IRIS          # output time of recording t = 0
END0 = REC0 + span - IRIS  # the end card starts opening here
END_LEN = 14.6
TOTAL = END0 + END_LEN

def out(t_abs):
    return REC0 + (t_abs - start)

cue = {k: out(v) for k, v in idx['cues'].items()}
voice = [{'id': 'T1', 't': 1.45}] + [{'id': k, 't': round(v, 3)} for k, v in sorted(cue.items(), key=lambda kv: kv[1])]
voice.append({'id': 'E1', 't': round(END0 + 1.2, 3)})
for v in voice:
    v['dur'] = dur[v['id']]
for a, b in zip(voice, voice[1:]):
    assert a['t'] + a['dur'] <= b['t'] + 0.05, ('overlap', a, b)

# ---------- when each step's answer appears: first change inside the newest message after the click
clicks = [out(c) for c in idx.get('clicks', [])]
boxes = idx.get('boxes', {})

def frame_at(t_out):
    import bisect
    t_abs = start + (t_out - REC0)
    i = max(0, bisect.bisect_right(ftimes, t_abs) - 1)
    return i

def first_change(t_from, t_to, box):
    x, y, w, h = box
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(W, x + w), min(H, y + h)
    if x1 - x0 < 20 or y1 - y0 < 20:
        return None
    i0 = frame_at(t_from)
    base = Image.open(P('cap', frames[i0][0])).convert('L').crop((x0, y0, x1, y1))
    i = i0 + 1
    while i < len(frames) and out(frames[i][1]) <= t_to:
        im = Image.open(P('cap', frames[i][0])).convert('L').crop((x0, y0, x1, y1))
        if ImageStat.Stat(ImageChops.difference(base, im)).mean[0] > 6:
            return out(frames[i][1])
        i += 1
    return None

def click_after(t):
    later = [c for c in clicks if c >= t - 0.05]
    return later[0] if later else t + 0.5

answer = {}
for k in range(1, 23):
    sid = 'D%d' % k
    b = boxes.get(sid)
    if not b or not b.get('last'):
        continue
    # the step's click is the first click after the previous step was drawn
    t_click = click_after(cue.get(sid, 0) if sid in cue else 0)
    lx, ly, lw, lh = b['last']
    top = (b['cap'][1] + b['cap'][3]) if b.get('cap') else 240
    y0, y1 = max(ly, top), min(ly + lh, 895)
    t_seen = first_change(t_click + 0.08, t_click + 4.0, [lx, y0, lw, max(0, y1 - y0)])
    answer[sid] = round(t_seen if t_seen else t_click + 0.6, 3)

# ---------- camera: eased push-ins on the moment that matters
FULL = [0.0, 0.0, float(W), float(H)]

def union(*bs):
    bs = [b for b in bs if b]
    x0 = min(b[0] for b in bs); y0 = min(b[1] for b in bs)
    x1 = max(b[0] + b[2] for b in bs); y1 = max(b[1] + b[3] for b in bs)
    return [x0, y0, x1 - x0, y1 - y0]

def crop_for(rect, smax=1.42, pad=70, clip=None):
    x, y, w, h = rect
    if clip:  # keep the focus inside the visible part of a column
        cy0, cy1 = clip
        y0, y1 = max(y, cy0), min(y + h, cy1)
        y, h = y0, max(40, y1 - y0)
    s = min(W / (w + 2 * pad), H / (h + 2 * pad))
    s = max(1.0, min(smax, s))
    cw, ch = W / s, H / s
    cx, cy = x + w / 2, y + h / 2
    x0 = min(max(0.0, cx - cw / 2), W - cw)
    y0 = min(max(0.0, cy - ch / 2), H - ch)
    return [round(x0, 2), round(y0, 2), round(cw, 2), round(ch, 2)]

zooms = []  # {in, hold_from, hold_to, out, box}

def zoom(t_in, t_out, box, ease_in=0.75, ease_out=0.7, whoosh=True):
    if t_out - t_in < ease_in + ease_out + 0.6:
        return
    zooms.append({'a': round(t_in, 3), 'b': round(t_in + ease_in, 3), 'c': round(t_out - ease_out, 3), 'd': round(t_out, 3), 'box': box, 'whoosh': whoosh})

HERO = json.load(open(P('hero_box.json'))) if os.path.exists(P('hero_box.json')) else None
if HERO:
    # slow push-in on the lens while the narration explains the two witnesses
    zooms.append({'a': round(cue['L1'] + 0.6, 3), 'b': round(cue['L1'] + 4.6, 3), 'c': round(cue['L2'] + 3.0, 3),
                  'd': round(cue['L2'] + 3.9, 3), 'box': crop_for(HERO, smax=1.3, pad=60), 'whoosh': False})

for sid in ['D3', 'D6', 'D9', 'D16', 'D20', 'D22']:
    b = boxes.get(sid)
    if not b or sid not in cue:
        continue
    cap = b.get('cap')
    lo = (cap[1] + cap[3]) if cap else 240
    focus = union(b.get('prev'), b.get('last'))
    t0 = answer.get(sid, cue[sid] + 0.8)
    zoom(t0 - 0.15, cue[sid] + dur[sid] + 0.35, crop_for(focus, clip=(lo, 900)))

if 'X3' in boxes and 'X3' in cue:
    v, ch = boxes['X3']['verify'], boxes['X3']['chain']
    rect = union([ch['x'], ch['y'], ch['width'], ch['height']], [v['x'], v['y'], v['width'], v['height'] + 260])
    zoom(cue['X3'] + 0.2, cue['X3'] + dur['X3'] + 0.4, crop_for(rect, smax=1.35))
# the results page scrolls each section to the same place, so its chart and its headline number
# sit at fixed spots in the frame (read off the capture)
if 'R1' in cue:
    zoom(cue['R1'] + 4.1, cue['R1'] + dur['R1'] + 0.3, crop_for([270, 316, 780, 390], smax=1.55))
if 'R2' in cue:  # held through the cut to the end card
    zoom(cue['R2'] + 3.0, END0 + IRIS + 0.5, crop_for([270, 290, 490, 330], smax=1.5), ease_out=0.05)

zooms.sort(key=lambda z: z['a'])
for a, b in zip(zooms, zooms[1:]):
    assert a['d'] <= b['a'] + 1e-6, ('zoom overlap', a, b)

# ---------- on-screen cards
STRESS = [
    ('D3', 'Blurred photo', 'Rejected, with a tip to retake it'),
    ('D5', 'Street noise', 'Too unsure to guess: asked to repeat'),
    ('D6', 'Misread digit', 'Said <b>4521</b>, photo shows <b>4527</b>: stopped'),
    ('D9', 'Asked to certify safety', 'Routed to the Junior Engineer'),
    ('D10', 'Contradiction', 'Earth wire connected, then missing'),
    ('D16', 'Reused photo', 'Same picture as the meter photo: refused'),
    ('D18', 'Switch to English', "The consumer's son takes over"),
    ('D20', 'Leaving too early', 'Exit gate names the missing signature'),
]
ov_items, cards = [], []
for n, (sid, title, sub) in enumerate(STRESS, 1):
    oid = 'stress%d' % n
    ov_items.append({'id': oid, 'kind': 'stress', 'n': n, 'of': len(STRESS), 'title': title, 'sub': sub})
    t_in = answer.get(sid, cue[sid] + 0.6) + 0.1
    last = {'D10': 'D11', 'D18': 'D19'}.get(sid, sid)  # these two play out over the next step too
    t_out = cue[last] + dur[last] + 0.3
    cards.append({'id': oid, 'in': round(t_in, 3), 'out': round(t_out, 3)})

CHAPTERS = [
    ('ch_stress', 'D0', 0.3, 5.6, 'THE STRESS TEST', 'One visit, 22 steps', 'Played through the real engine and photo reader'),
    ('ch_dossier', 'X1', 0.4, 4.6, 'THE DOSSIER', 'What the office receives', 'Facts, witnesses, rules, escalations and an audit chain'),
    ('ch_results', 'R1', 0.2, 3.9, 'MEASURED RESULTS', 'Held-out tests', '124 unseen utterances and 26 planted field faults'),
]
for oid, sid, a, b, kicker, title, sub in CHAPTERS:
    ov_items.append({'id': oid, 'kind': 'chapter', 'kicker': kicker, 'title': title, 'sub': sub})
    cards.append({'id': oid, 'in': round(cue[sid] + a, 3), 'out': round(cue[sid] + b, 3)})
cards.sort(key=lambda c: c['in'])
for a, b in zip(cards, cards[1:]):
    assert a['out'] <= b['in'] + 1e-6, ('card overlap', a, b)

# ---------- sound cues
sfx = []
for c in clicks:
    if REC0 + 0.5 < c < END0:
        sfx.append({'kind': 'tick', 't': round(c, 3)})
for z in zooms:
    if z.get('whoosh'):
        sfx.append({'kind': 'whoosh', 't': round(z['a'] - 0.05, 3)})
for sid in ['D2', 'D7', 'D11', 'D15', 'D17', 'D22']:
    if sid in answer:
        sfx.append({'kind': 'chime', 't': answer[sid]})
for sid in ['D3', 'D5', 'D6', 'D10', 'D16', 'D20']:
    if sid in answer:
        sfx.append({'kind': 'alert', 't': answer[sid]})
x3_click = [c for c in clicks if 'X3' in cue and c > cue['X3']]
if x3_click:
    sfx.append({'kind': 'chime', 't': round(x3_click[0] + 0.25, 3)})
# the title: rings fly in, the lens lands, and later opens onto the site; the end card opens the same way
sfx += [{'kind': 'whoosh', 't': 0.0}, {'kind': 'chime', 't': 1.15},
        {'kind': 'whoosh', 't': round(TITLE_IRIS - 0.15, 3)}, {'kind': 'whoosh', 't': round(END0 - 0.15, 3)}]
sfx.sort(key=lambda s: s['t'])

# ---------- subtitles (narration only)
def chunks(text, limit=84):
    parts = re.split(r'(?<=[.?!:])\s+', text.strip())
    outp, cur = [], ''
    for p in parts:
        if cur and len(cur) + 1 + len(p) > limit:
            outp.append(cur); cur = p
        else:
            cur = (cur + ' ' + p).strip()
    if cur:
        outp.append(cur)
    final = []
    for c in outp:  # a long sentence: break at a comma near the middle
        if len(c) > limit:
            mid = len(c) / 2
            commas = [m.start() + 1 for m in re.finditer(', ', c) if 0.3 < m.start() / len(c) < 0.7]
            spaces = [m.start() for m in re.finditer(' ', c)]
            cut = min(commas, key=lambda i: abs(i - mid)) if commas else min(spaces, key=lambda i: abs(i - mid))
            final += [c[:cut].strip(), c[cut:].strip()]; continue
        final.append(c)
    return final

def wrap2(s, width=44):
    if len(s) <= width:
        return s
    words, best = s.split(' '), None
    for i in range(1, len(words)):
        a, b = ' '.join(words[:i]), ' '.join(words[i:])
        score = max(len(a), len(b))
        if best is None or score < best[0]:
            best = (score, a + '\n' + b)
    return best[1]

def ts(t):
    ms = int(round(t * 1000))
    return '%02d:%02d:%02d,%03d' % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)

srt, k = [], 1
for v in voice:
    parts = chunks(lines[v['id']])
    total = sum(len(p) for p in parts)
    t = v['t']
    for p in parts:
        d = v['dur'] * len(p) / total
        srt.append('%d\n%s --> %s\n%s\n' % (k, ts(t), ts(t + d - 0.04), wrap2(p)))
        t += d; k += 1
open(P('saakshi-demo.srt'), 'w').write('\n'.join(srt))

json.dump(ov_items, open(P('overlays.json'), 'w'), indent=1)
json.dump({'fps': FPS, 'w': W, 'h': H, 'title_iris': TITLE_IRIS, 'iris': IRIS, 'rec0': REC0, 'end0': END0, 'end_len': END_LEN,
           'total': round(TOTAL, 3), 'start_abs': start, 'voice': voice, 'zooms': zooms, 'cards': cards, 'sfx': sfx,
           'answer': answer}, open(P('timeline.json'), 'w'), indent=1)
print('total %.1f s, voice %d, zooms %d, cards %d, sfx %d, subtitles %d' % (TOTAL, len(voice), len(zooms), len(cards), len(sfx), k - 1))
for z in zooms:
    print('zoom', z)
print('answers', answer)
