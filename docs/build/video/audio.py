"""Builds the soundtrack: the narration at its cue times, an original music bed synthesised here
(soft pad, bass, plucked arpeggio, light pulse, reverb) that ducks under the voice, and quiet sound
cues for clicks, camera moves, agreements and conflicts. Writes mix.wav (48 kHz stereo)."""
import json
import os
import subprocess
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(HERE, *a)
SR = 48000
tl = json.load(open(P('timeline.json')))
T = tl['total']
N = int(np.ceil((T + 0.3) * SR))
rng = np.random.default_rng(29)
db = lambda x: 10 ** (x / 20)
hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)


def place(buf, x, t, gain=1.0):
    """add x (n,) or (n,2) into buf (N,2) at time t"""
    i = int(round(t * SR))
    if i >= len(buf):
        return
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    j = min(len(buf), i + len(x))
    buf[max(0, i):j] += gain * x[max(0, -i):j - i]


# ------------------------------------------------------------------ narration
def read_wav(path):
    w = wave.open(path)
    assert w.getsampwidth() == 2 and w.getnchannels() == 1
    x = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float64) / 32768.0
    sr = w.getframerate()
    if sr != SR:  # band-limited resample by zero-padding the spectrum
        n2 = int(round(len(x) * SR / sr))
        X = np.fft.rfft(x)
        Y = np.zeros(n2 // 2 + 1, dtype=complex)
        m = min(len(X), len(Y))
        Y[:m] = X[:m]
        x = np.fft.irfft(Y, n2) * (n2 / len(x))
    return x


voice = np.zeros((N, 2))
for v in tl['voice']:
    x = read_wav(P('narration', v['id'] + '.wav'))
    fade = int(0.01 * SR)
    x[:fade] *= np.linspace(0, 1, fade)
    x[-fade:] *= np.linspace(1, 0, fade)
    place(voice, x, v['t'], db(1.5))

# ------------------------------------------------------------------ music
BPM = 84.0
beat = 60.0 / BPM
seg = 8 * beat                       # one chord = two bars
CHORDS = [  # pad voicing (midi), bass, arp pool
    ([50, 57, 61, 64, 66], 38),      # D maj9
    ([47, 54, 57, 61, 62], 35),      # B min9
    ([43, 50, 54, 57, 59], 43),      # G maj9
    ([45, 52, 57, 59, 61], 45),      # A add9
]
L = int(round(4 * seg * SR))         # one pass of the progression, synthesised as a seamless loop
phase = T - seg                      # a D chord starts here, so the piece ends on home


def pad_loop():
    out = np.zeros((L, 2))
    tt = np.arange(int((seg + 2.2) * SR)) / SR
    att, rel = 1.4, 2.0
    env = np.minimum(1, tt / att) ** 1.5
    env *= np.where(tt > seg, np.clip(1 - (tt - seg) / rel, 0, 1), 1.0) ** 2
    for ci, (notes, _) in enumerate(CHORDS):
        start = int(round(ci * seg * SR))
        for m in notes:
            f0 = hz(m)
            sig = np.zeros((len(tt), 2))
            for side, cents in ((0, -6.0), (1, 6.0)):
                f = f0 * 2 ** (cents / 1200)
                vib = 1 + 0.0009 * np.sin(2 * np.pi * 0.21 * tt + rng.uniform(0, 6.28))
                ph = 2 * np.pi * np.cumsum(f * vib) / SR + rng.uniform(0, 6.28)
                bright = 0.55 + 0.45 * np.sin(2 * np.pi * 0.07 * tt + rng.uniform(0, 6.28))
                s = np.zeros(len(tt))
                for k in range(1, 7):
                    a = 1 / k ** 1.7
                    if k >= 3:
                        a *= bright
                    s += a * np.sin(k * ph + rng.uniform(0, 6.28))
                sig[:, side] += s
            sig *= env[:, None] / len(notes)
            first = min(len(tt), L - start)  # wrap the release tail round to the loop start
            out[start:start + first] += sig[:first]
            out[: len(tt) - first] += sig[first:]
    return out


def chord_at(t):
    return int(np.floor((t - phase) / seg)) % 4


def pluck(f, dur=1.1, tau=0.38):
    t = np.arange(int(dur * SR)) / SR
    e = np.minimum(1, t / 0.004) * np.exp(-t / tau)
    return e * (np.sin(2 * np.pi * f * t) + 0.38 * np.sin(4 * np.pi * f * t) * np.exp(-t / 0.15)
                + 0.12 * np.sin(6 * np.pi * f * t) * np.exp(-t / 0.08))


def kick():
    t = np.arange(int(0.45 * SR)) / SR
    f = 48 + 72 * np.exp(-t / 0.035)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.19) * np.minimum(1, t / 0.002)


def shaker():
    t = np.arange(int(0.09 * SR)) / SR
    n = np.diff(np.diff(rng.standard_normal(len(t) + 2)))
    return n * np.exp(-t / 0.022) * np.minimum(1, t / 0.004) * 0.25


# sections by output time: how much of each layer plays
rec0, end0 = tl['rec0'], tl['end0']
cue = {v['id']: v['t'] for v in tl['voice']}
t_stress, t_doss, t_res = cue['D0'] - 1.0, cue['X1'] - 1.5, cue['R1'] - 1.0


def layer_gain(t):
    """(arp, bass, drums)"""
    if t < rec0:                return (1.0, 0.7, 0.8)
    if t < t_stress:            return (0.8, 0.6, 0.45)
    if t < t_doss:              return (1.0, 1.0, 0.85)
    if t < t_res:               return (0.75, 0.8, 0.0)
    if t < end0:                return (1.0, 1.0, 0.9)
    return (1.0, 0.9, 0.7)


pad = pad_loop()
music = np.zeros((N, 2))
idx = (np.arange(N) - int(round(phase * SR))) % L  # tile the loop, aligned to `phase`
music += pad[idx] * db(-4)

arp = np.zeros((N, 2))
bass = np.zeros((N, 2))
drums = np.zeros((N, 2))
PAT_A = [0, 2, 4, 2, 5, 4, 2, 1]
PAT_B = [0, 3, 1, 4, 2, 5, 3, 6]
step = beat / 2
n_steps = int(T / step) + 2
k0 = int(np.floor((0 - phase) / step))
for k in range(k0, k0 + n_steps + 2):
    t = phase + k * step
    if t < -0.5 or t > T:
        continue
    ci = chord_at(t + 1e-6)
    notes = sorted(CHORDS[ci][0])
    pool = [m + 12 for m in notes] + [m + 24 for m in notes[:3]]
    pos = k % 16
    ga, gb, gd = layer_gain(max(0.0, t))
    pat = PAT_B if t_stress <= t < t_doss else PAT_A
    m = pool[pat[pos % 8] % len(pool)]
    vel = (1.0 if pos % 4 == 0 else 0.72) * rng.uniform(0.85, 1.0)
    if rng.random() > 0.1 or pos % 4 == 0:
        p = pluck(hz(m)) * vel * ga
        pan = 0.5 + 0.28 * (1 if pos % 2 else -1)
        place(arp, np.stack([p * (1 - pan) * 1.4, p * pan * 1.4], 1), t)
    if pos % 8 == 0:  # bass on each bar
        tb = np.arange(int(4 * beat * SR)) / SR
        fb = hz(CHORDS[ci][1])
        eb = np.minimum(1, tb / 0.03) * (0.55 + 0.45 * np.exp(-tb / 0.5)) * np.clip((4 * beat - tb) / 0.25, 0, 1)
        sb = (np.sin(2 * np.pi * fb * tb) + 0.22 * np.sin(4 * np.pi * fb * tb)) * eb * gb
        place(bass, sb, t)
    if gd > 0:
        if pos % 4 == 0:
            place(drums, kick() * gd * (1.0 if pos % 8 == 0 else 0.7), t)
        if pos % 2 == 1:
            s = shaker() * gd * (1.0 if pos % 4 == 3 else 0.6)
            place(drums, np.stack([s * 0.8, s * 1.1], 1), t)

# ping-pong echo on the arpeggio
d = int(round(0.75 * beat * SR))
echo = np.zeros_like(arp)
for n, g, side in ((1, 0.34, 1), (2, 0.2, 0), (3, 0.12, 1), (4, 0.07, 0)):
    echo[n * d:, side] += g * (arp[:-n * d, 0] + arp[:-n * d, 1]) * 0.5
arp = arp + echo


def reverb(x, secs=2.8, wet=0.3):
    n = int(secs * SR)
    t = np.arange(n) / SR
    out = np.empty_like(x)
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    for ch in range(2):
        ir = rng.standard_normal(n) * np.exp(-t / (secs / 6.5))
        ir[: int(0.018 * SR)] = 0
        ir /= np.sqrt(np.sum(ir ** 2))
        y = np.fft.irfft(np.fft.rfft(x[:, ch], size) * np.fft.rfft(ir, size), size)[: len(x)]
        out[:, ch] = x[:, ch] + wet * y
    return out


music = reverb(music + arp * db(-9), wet=0.42) + bass * db(-11) + drums * db(-17)

# level the bed against the voice: 9 dB under it between lines, 21 dB under it while it speaks
rms = lambda x: np.sqrt(np.mean(x ** 2) + 1e-12)
vmono = voice[:, 0]
v_rms = rms(vmono[np.abs(vmono) > db(-45)])
music *= v_rms * db(-9) / rms(music[int(1.5 * SR): int((T - 4) * SR)])

# fade in, and fade out over the last seconds on the home chord
fi = int(0.7 * SR)
music[:fi] *= np.linspace(0, 1, fi)[:, None] ** 2
fo = int(3.4 * SR)
music[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5

# ------------------------------------------------------------------ duck the music under the voice
blk = int(0.01 * SR)
nb = N // blk
v = np.abs(voice[: nb * blk, 0]).reshape(nb, blk).max(1)
active = v > db(-40)
reach = 18  # keep ducked through short pauses (180 ms)
act = np.convolve(active.astype(float), np.ones(2 * reach + 1), 'same') > 0
g = np.empty(nb)
cur = 1.0
lo = db(-12)
for i in range(nb):
    target = lo if act[i] else 1.0
    k = 0.25 if target < cur else 0.03  # fast down (40 ms), slow up (330 ms)
    cur += (target - cur) * k
    g[i] = cur
gain = np.interp(np.arange(N), np.arange(nb) * blk + blk / 2, g)
music *= gain[:, None]

# ------------------------------------------------------------------ sound cues
fx = np.zeros((N, 2))


def tick():
    t = np.arange(int(0.05 * SR)) / SR
    n = np.diff(rng.standard_normal(len(t) + 1)) * np.exp(-t / 0.0015)
    return 0.5 * n + np.sin(2 * np.pi * 2300 * t) * np.exp(-t / 0.012)


def whoosh(dur=0.8):
    n = int(dur * SR)
    t = np.arange(n) / SR
    w = rng.standard_normal(n)
    shape = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    cut = 300 + 3200 * shape
    a = 1 - np.exp(-2 * np.pi * cut / SR)
    y = np.empty(n)
    s = 0.0
    for i in range(n):
        s += a[i] * (w[i] - s)
        y[i] = s
    y *= shape / (np.max(np.abs(y)) + 1e-9)
    pan = np.clip(t / dur, 0, 1)
    return np.stack([y * (1 - 0.6 * pan), y * (0.4 + 0.6 * pan)], 1)


def bell(f, dur=2.2, tau=0.9):
    t = np.arange(int(dur * SR)) / SR
    out = np.zeros(len(t))
    for r, a, tr in ((1, 1, 1), (2.0, 0.32, 0.6), (3.01, 0.12, 0.4), (4.2, 0.05, 0.25)):
        out += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (tau * tr))
    return out * np.minimum(1, t / 0.003)


def chime():
    out = np.zeros((int(2.4 * SR), 2))
    b1, b2 = bell(hz(81)), bell(hz(88))  # A5 then E6
    out[: len(b1), 0] += b1 * 0.9; out[: len(b1), 1] += b1 * 0.6
    o = int(0.1 * SR)
    out[o: o + len(b2), 0] += b2 * 0.55; out[o: o + len(b2), 1] += b2 * 0.85
    return out


def alert():
    def tone(f, dur=0.5):
        t = np.arange(int(dur * SR)) / SR
        s = np.sin(2 * np.pi * f * t) + np.sin(6 * np.pi * f * t) / 9 + np.sin(10 * np.pi * f * t) / 25
        return s * np.minimum(1, t / 0.008) * np.exp(-t / 0.2)
    a, b = tone(hz(65)), tone(hz(62))  # F4 then D4
    out = np.zeros(int(0.8 * SR))
    out[: len(a)] += a
    o = int(0.17 * SR)
    out[o: o + len(b)] += b
    return out


LEVEL = {'tick': -31, 'whoosh': -27, 'chime': -25, 'alert': -24}
for e in tl['sfx']:
    x = {'tick': tick, 'whoosh': whoosh, 'chime': chime, 'alert': alert}[e['kind']]()
    place(fx, x, e['t'], db(LEVEL[e['kind']]))
fx = reverb(fx, secs=1.6, wet=0.22)

mix = voice + music + fx
peak = np.max(np.abs(mix))
mix *= min(1.0, 0.89 / peak)
pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2')
w = wave.open(P('mix_raw.wav'), 'wb')
w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes(pcm.tobytes())
w.close()

# loudness: two passes to -16 LUFS, true peak under -1.5 dBTP
meas = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', P('mix_raw.wav'), '-af',
                       'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
                      capture_output=True, text=True).stderr
j = json.loads(meas[meas.rindex('{'): meas.rindex('}') + 1])
af = ('loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:'
      'measured_thresh={input_thresh}:offset={target_offset}:linear=true').format(**j)
subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', P('mix_raw.wav'), '-af', af, '-ar', str(SR),
                P('mix.wav')], check=True)
print('mix', round(len(mix) / SR, 2), 's; measured', j['input_i'], 'LUFS ->', '-16')
