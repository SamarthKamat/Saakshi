"""Composites the demo video: the animated title, a lens-shaped reveal onto the recorded walkthrough,
eased camera push-ins, the stress and chapter cards, a progress bar, and the end card; pipes raw
frames to ffmpeg and muxes the soundtrack and subtitles.
usage: python3 video.py            -> "06 Saakshi - Demo video.mp4"
       python3 video.py --stills   -> stills.jpg, a contact sheet of key moments"""
import bisect
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(HERE, *a)
tl = json.load(open(P('timeline.json')))
idx = json.load(open(P('cap/index.json')))
W, H, FPS = tl['w'], tl['h'], tl['fps']
REC0, END0, IRIS, TOTAL = tl['rec0'], tl['end0'], tl['iris'], tl['total']
T_IRIS = tl['title_iris']
START = tl['start_abs']
frames = idx['frames']
ftimes = [t for _, t in frames]
TITLE = sorted(os.listdir(P('tframes')))
ENDF = sorted(os.listdir(P('eframes')))
FULL = (0.0, 0.0, float(W), float(H))
JADE = (47, 163, 127)
OUT = P('..', '..', '06 Saakshi - Demo video.mp4')


def ease(k):  # ease in-out cubic
    k = min(1.0, max(0.0, k))
    return 4 * k ** 3 if k < 0.5 else 1 - (-2 * k + 2) ** 3 / 2


def ease_out(k):
    k = min(1.0, max(0.0, k))
    return 1 - (1 - k) ** 3


_cache = {}


def load(path):
    if path not in _cache:
        if len(_cache) > 6:
            _cache.pop(next(iter(_cache)))
        _cache[path] = Image.open(path).convert('RGB')
    return _cache[path]


def rec_image(t):
    ta = START + (t - REC0)
    i = bisect.bisect_left(ftimes, ta)
    if i >= len(frames):
        i = len(frames) - 1
    elif i > 0 and ta - ftimes[i - 1] < ftimes[i] - ta:
        i -= 1
    return load(P('cap', frames[i][0]))


def card_image(names, folder, t):
    i = min(len(names) - 1, max(0, int(round(t * FPS))))
    return load(P(folder, names[i]))


def camera(t):
    for z in tl['zooms']:
        if z['a'] <= t < z['d']:
            if t < z['b']:
                k = ease((t - z['a']) / (z['b'] - z['a']))
                return tuple(f + (b - f) * k for f, b in zip(FULL, z['box']))
            if t < z['c']:
                return tuple(z['box'])
            k = ease((t - z['c']) / (z['d'] - z['c']))
            return tuple(b + (f - b) * k for f, b in zip(FULL, z['box']))
    return FULL


def framed(im, box):
    if box == FULL:
        return im
    x, y, w, h = box
    return im.resize((W, H), Image.BICUBIC, box=(x, y, x + w, y + h))


# a soft-edged lens opening, with a jade rim
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def iris(under, over, k, cx, cy):
    r = ease(k) * (np.hypot(max(cx, W - cx), max(cy, H - cy)) + 40)
    d = np.sqrt((XX - cx) ** 2 + (YY - cy) ** 2)
    a = np.clip((r - d) / 2.5 + 0.5, 0, 1)[..., None]
    u = np.asarray(under, dtype=np.float32)
    o = np.asarray(over, dtype=np.float32)
    out = o * a + u * (1 - a)
    rim = (np.clip(1 - np.abs(d - r) / 5.0, 0, 1) * (1 - k) ** 0.6)[..., None]
    out = out * (1 - rim) + np.array(JADE, np.float32) * rim
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


# on-screen cards: their PNGs carry a shadow margin (34 left, 34 top, 54 bottom)
CARDS = []
for c in tl['cards']:
    im = Image.open(P('ov', c['id'] + '.png')).convert('RGBA')
    CARDS.append((c, im.convert('RGB'), im.getchannel('A')))


def draw_cards(frame, t):
    for c, rgb, alpha in CARDS:
        if not (c['in'] <= t < c['out'] + 0.4):
            continue
        k_in = ease_out((t - c['in']) / 0.5)
        k_out = 1 - ease((t - c['out']) / 0.4) if t > c['out'] else 1.0
        op = k_in * k_out
        if op <= 0.01:
            continue
        dx = int(round(-34 * (1 - k_in) - 14 * (1 - k_out)))
        card_h = rgb.height - 34 - 54
        x, y = 52 - 34 + dx, H - 52 - card_h - 34
        a = alpha if op >= 0.999 else alpha.point(lambda v, o=op: int(v * o))
        frame.paste(rgb, (x, y), a)


# progress through the walkthrough, with notches where the chapters start
P0, P1 = T_IRIS + IRIS, END0
NOTCH = [v['t'] for v in tl['voice'] if v['id'] in ('D0', 'X1', 'R1')]


def draw_progress(frame, t):
    if not (P0 - 0.4 < t < P1 + 0.4):
        return
    vis = min(ease((t - (P0 - 0.4)) / 0.4), 1 - ease((t - P1) / 0.4)) if t > P1 else ease((t - (P0 - 0.4)) / 0.4)
    if vis <= 0:
        return
    k = min(1, max(0, (t - P0) / (P1 - P0)))
    bar = Image.new('RGB', (W, 6), (20, 32, 27))
    d = ImageDraw.Draw(bar)
    d.rectangle([0, 0, int(W * k), 6], fill=JADE)
    for n in NOTCH:
        x = int(W * (n - P0) / (P1 - P0))
        d.rectangle([x - 2, 0, x + 1, 6], fill=(242, 245, 241))
    mask = Image.new('L', (W, 6), int(205 * vis))
    frame.paste(bar, (0, H - 6), mask)


def render(t):
    if t < T_IRIS:
        frame = card_image(TITLE, 'tframes', t).copy()
    elif t < T_IRIS + IRIS:
        under = card_image(TITLE, 'tframes', t)
        over = framed(rec_image(t), camera(t))
        frame = iris(under, over, (t - T_IRIS) / IRIS, 260, 225)
    elif t < END0:
        frame = framed(rec_image(t), camera(t)).copy()
    elif t < END0 + IRIS:
        under = framed(rec_image(min(t, REC0 + (ftimes[-1] - START))), camera(t))
        over = card_image(ENDF, 'eframes', t - END0)
        frame = iris(under, over, (t - END0) / IRIS, 187, 157)
    else:
        frame = card_image(ENDF, 'eframes', t - END0).copy()
    if T_IRIS <= t < END0 + IRIS:
        draw_cards(frame, t)
        draw_progress(frame, t)
    if t > TOTAL - 0.7:  # close on black
        k = ease((t - (TOTAL - 0.7)) / 0.7)
        frame = Image.blend(frame, Image.new('RGB', (W, H)), k)
    return frame


if __name__ == '__main__':
    if '--stills' in sys.argv:
        ts = [float(x) for x in sys.argv[sys.argv.index('--stills') + 1:]] or \
            [3.0, 12.1, 20.0, 40.0, 60.5, 80.0, 99.0, 128.0, 148.0, 159.0, 168.0, 188.5, 203.0, 213.0, 214.3, 222.0]
        thumbs = [render(t).resize((640, 360), Image.LANCZOS) for t in ts]
        cols = 4
        sheet = Image.new('RGB', (640 * cols, 360 * ((len(thumbs) + cols - 1) // cols)), (255, 255, 255))
        for i, th in enumerate(thumbs):
            ImageDraw.Draw(th).text((8, 6), '%.1f s' % ts[i], fill=(255, 0, 0))
            sheet.paste(th, (640 * (i % cols), 360 * (i // cols)))
        sheet.save('/tmp/claude-0/s/797443007365/scratchpad/stills.jpg', quality=88)
        print('stills', len(ts))
        sys.exit()

    n = int(round(TOTAL * FPS))
    cmd = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y',
           '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '%dx%d' % (W, H), '-r', str(FPS), '-i', '-',
           '-i', P('mix.wav'), '-i', P('saakshi-demo.srt'),
           '-map', '0:v', '-map', '1:a', '-map', '2:s',
           '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
           '-c:a', 'aac', '-b:a', '192k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng',
           '-metadata', 'title=Saakshi: every field fact needs a witness', '-movflags', '+faststart', '-t', '%.3f' % TOTAL, OUT]
    ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(n):
        ff.stdin.write(render(i / FPS).tobytes())
        if i % 300 == 0:
            print('frame', i, '/', n, flush=True)
    ff.stdin.close()
    ff.wait()
    print('done', OUT, ff.returncode)
